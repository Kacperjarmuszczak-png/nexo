-- Nexo – nowe propozycje raz dziennie (08:00 UTC ≈ 9:00/10:00 w Polsce).
-- Wymaga sekretów w Vault: project_url (np. http://kong:8000 lokalnie lub https://<ref>.supabase.co)
-- oraz cron_secret (ten sam co zmienna CRON_SECRET Edge Function daily-suggestions).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'nexo-daily-suggestions',
  '0 8 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/daily-suggestions',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
