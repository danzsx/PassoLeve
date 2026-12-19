-- Ative pg_cron e pg_net. Cadastre pl_url e pl_cron_secret no Vault.
select cron.schedule('passo-leve-avisos','*/5 * * * *',$job$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='pl_url')||'/functions/v1/avisos',
   headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
     (select decrypted_secret from vault.decrypted_secrets where name='pl_cron_secret')),
   body := '{}'::jsonb,
   timeout_milliseconds := 60000
 );
$job$);
