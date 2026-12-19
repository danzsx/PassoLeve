import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
test("SQL de sincronização, privacidade e escolha de aparelho", async () => {
  const pg = new PGlite();
  try {
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await pg.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema auth; create schema storage;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(name text,bucket_id text);
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 grant usage on schema auth to authenticated;
 `);
    await pg.exec(
      readFileSync("supabase/migrations/202612190001_passo_leve.sql", "utf8"),
    );
    await pg.exec(`set role authenticated; set app.uid='${a}'`);
    const send = (who: string, stamp: string) =>
      pg.query("select pl_merge($1::jsonb,$2::uuid)", [
        JSON.stringify([{ id: "one", kind: "topic", stamp }]),
        who,
      ]);
    await send(a, "2026-01-03T00:00:00.000Z");
    await send(a, "2026-01-01T00:00:00.000Z");
    await assert.rejects(send(b, "2026-01-01T00:00:00.000Z"));
    const query = "select * from pl_records";
    assert.equal(
      (await pg.query<any>(query)).rows[0].body.stamp,
      "2026-01-03T00:00:00.000Z",
    );
    await pg.exec(`set app.uid='${b}'`);
    assert.equal((await pg.query(query)).rows.length, 0);
    await assert.rejects(pg.query("select * from pl_claim_alerts()"));
    await pg.exec(`set app.uid='${a}'; set time zone 'UTC';
 insert into pl_devices(owner,device,subscription,mobile,active_at) values ('${a}','${b}','{}',true,null),('${a}','${a}','{}',false,now());
 insert into pl_reminders values('${a}',null,'UTC',now()::time,now()::time,true,now());
 reset role; set role service_role;`);
    const claims = async () =>
      (await pg.query<any>("select * from pl_claim_alerts()")).rows.map((r) => [
        r.device,
        r.notice,
      ]);
    assert.deepEqual(await claims(), [[a, "morning"]]);
    assert.deepEqual(await claims(), []);
    await pg.exec(
      "reset role; update pl_devices set active_at=null;update pl_reminders set earliest=current_date;set role service_role;",
    );
    assert.deepEqual(await claims(), [[b, "evening"]]);
    assert.deepEqual(await claims(), []);
  } finally {
    await pg.close();
  }
});
