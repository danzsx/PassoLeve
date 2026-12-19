create table public.pl_records (
 owner uuid references auth.users on delete cascade,
 rid text not null check (length(rid) between 1 and 256),
 body jsonb not null,
 stamp timestamptz not null,
 primary key(owner,rid),
 check (body ?& array['id','kind','stamp'] and body->>'id'=rid
 and body->>'kind' in ('exam','subject','topic','session','mistake','attempt','slot','pref'))
);
alter table public.pl_records enable row level security;
create policy own_records on public.pl_records for select to authenticated using (owner=auth.uid());
revoke all on public.pl_records from anon, authenticated;
grant select on public.pl_records to authenticated;

-- Only this operation may merge a batch. Bind its owner to the verified token.
create function public.pl_merge(batch jsonb, expected_owner uuid)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid := auth.uid();
begin
 if who is null or who is distinct from expected_owner or jsonb_typeof(batch)<>'array'
 or jsonb_array_length(batch)>80 then raise exception 'Invalid batch'; end if;
 insert into public.pl_records(owner,rid,body,stamp)
 select who,v->>'id',v,(v->>'stamp')::timestamptz from jsonb_array_elements(batch) v
 on conflict(owner,rid) do update set body=excluded.body,stamp=excluded.stamp
 where (excluded.stamp,excluded.body)>(pl_records.stamp,pl_records.body);
end $$;
revoke all on function public.pl_merge(jsonb,uuid) from public,anon;
grant execute on function public.pl_merge(jsonb,uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('caderno','caderno',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy personal_photos on storage.objects for all to authenticated
using (bucket_id='caderno' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='caderno' and (storage.foldername(name))[1]=auth.uid()::text);

create table public.pl_reminders (
 owner uuid primary key references auth.users on delete cascade,
 earliest date, zone text not null, morning time not null, evening time not null,
 enabled boolean not null default false, revision timestamptz not null
);
create table public.pl_devices (
 owner uuid references auth.users on delete cascade, device uuid not null,
 subscription jsonb not null, mobile boolean not null, active_at timestamptz,
 registered_at timestamptz not null default now(), primary key(owner,device)
);
alter table public.pl_reminders enable row level security;
alter table public.pl_devices enable row level security;
create policy own_schedule on public.pl_reminders to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy own_devices on public.pl_devices to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
revoke all on public.pl_reminders,public.pl_devices from anon,authenticated;
grant select,insert,update on public.pl_reminders to authenticated;
grant select,insert,update,delete on public.pl_devices to authenticated;
grant select,delete on public.pl_devices to service_role;

create function public.pl_validate_schedule() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.revision<old.revision then return old; end if;
 if not exists (select 1 from pg_timezone_names where name=new.zone) then raise exception 'Invalid zone'; end if;
 return new;
end $$;
create trigger check_schedule before insert or update on public.pl_reminders
 for each row execute function public.pl_validate_schedule();

create table public.pl_delivery (
 account uuid references auth.users on delete cascade, local_day date, notice text,
 primary key(account,local_day,notice)
);
alter table public.pl_delivery enable row level security;
revoke all on public.pl_delivery from anon,authenticated;
create function public.pl_claim_alerts()
returns table(account uuid,device uuid,subscription jsonb,notice text,local_day date,weekly bigint,pending boolean)
language sql security definer set search_path='' as $$
 with candidates as materialized (
 select r.owner as account,d.device,d.subscription,n.notice,z.t::date as local_day,
 coalesce(r.earliest<=z.t::date,false) as pending,r.zone
 from public.pl_reminders r
 cross join lateral (select now() at time zone r.zone as t) z
 cross join lateral (values ('morning',r.morning),('evening',r.evening)) n(notice,due)
 cross join lateral (
 select s.device,s.subscription from public.pl_devices s
 where s.owner=r.owner and (s.mobile or s.active_at between now()-interval '2 minutes' and now()+interval '2 minutes')
 order by s.mobile,s.active_at desc nulls last,s.registered_at desc,s.device limit 1
 ) d
 where r.enabled and (n.notice='morning' or r.earliest<=z.t::date)
 and z.t>=z.t::date+n.due and z.t<z.t::date+n.due+interval '10 minutes'
 and not exists(select 1 from public.pl_delivery p where p.account=r.owner and p.local_day=z.t::date and p.notice=n.notice)
 limit 100
 ), claimed as (
 insert into public.pl_delivery select c.account,c.local_day,c.notice from candidates c
 on conflict do nothing returning *
 )
 select c.account,c.device,c.subscription,c.notice,c.local_day,
 case when c.notice='morning' and extract(isodow from c.local_day)=7 then
 (select count(*) from public.pl_records p where p.owner=c.account and p.body->>'kind'='session'
 and p.body->>'removed' is distinct from 'true' and p.body->>'skipped' is distinct from 'true'
 and p.body->>'start'>=to_char(((c.local_day-7)::timestamp at time zone c.zone) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS')
 and p.body->>'start'<to_char((c.local_day::timestamp at time zone c.zone) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS'))
 end,c.pending from candidates c join claimed using(account,local_day,notice)
$$;
revoke all on function public.pl_claim_alerts() from public,anon,authenticated;
grant execute on function public.pl_claim_alerts() to service_role;

-- Per-account hourly quota for optional parsing.
create table public.pl_ai_usage (
 owner uuid primary key references auth.users on delete cascade, window_start timestamptz not null, calls int not null
);
alter table public.pl_ai_usage enable row level security;
revoke all on public.pl_ai_usage from anon, authenticated;
create function public.pl_ai_quota() returns boolean language plpgsql security definer set search_path='' as $$
declare uses integer;
begin
 insert into public.pl_ai_usage values(auth.uid(),date_trunc('hour',now()),1)
 on conflict(owner) do update set window_start=excluded.window_start,
 calls=case when pl_ai_usage.window_start=excluded.window_start then pl_ai_usage.calls+1 else 1 end
 returning calls into uses;
 return uses<=10;
end $$;
revoke all on function public.pl_ai_quota() from public,anon;
grant execute on function public.pl_ai_quota() to authenticated;
