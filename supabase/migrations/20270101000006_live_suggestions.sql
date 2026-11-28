-- Nexo – propozycje na bieżąco (zamiast raz dziennie) i karencja nowych kont.
-- Karencję (1 godzina od założenia konta) liczy algorytm (_shared/matching/compatibility.ts) z kolumny created_at.

drop function public.matching_pool();
create function public.matching_pool() returns table (
  id uuid,
  status public.profile_status,
  created_at timestamptz,
  gender text,
  seeking text[],
  age integer,
  min_age smallint,
  max_age smallint,
  answers smallint[],
  tags text[],
  target real[],
  weights real[],
  liked_tags text[],
  confidence real,
  samples integer
)
language plpgsql stable security definer set search_path = '' as $$
declare k text := public.nexo_attr_key();
begin
  return query
  select p.id, p.status, p.created_at,
    extensions.pgp_sym_decrypt(s.gender_enc, k),
    string_to_array(extensions.pgp_sym_decrypt(s.seeking_enc, k), ','),
    public.age_of(pp.birthdate), pp.min_age, pp.max_age,
    q.answers, q.tags, pm.target, pm.weights, pm.liked_tags, pm.confidence, pm.samples
  from public.profiles p
  join public.profile_private pp on pp.user_id = p.id
  join public.sensitive_attributes s on s.user_id = p.id
  join public.quiz_responses q on q.user_id = p.id
  join public.preference_models pm on pm.user_id = p.id
  where p.status = 'active'
    and public.has_consent(p.id, 'special_category')
    and public.age_of(pp.birthdate) >= 18;
end $$;
revoke all on function public.matching_pool() from public, anon, authenticated;
grant execute on function public.matching_pool() to service_role;

-- Powiadomienie o nowych propozycjach najwyżej raz na kilka godzin (zapisuje Edge Function).
alter table public.profile_private add column last_suggestion_push_at timestamptz;

-- Zamiast jednej porcji rano: wyszukiwanie w tle co 5 minut.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'nexo-daily-suggestions') then
      perform cron.unschedule('nexo-daily-suggestions');
    end if;
    perform cron.schedule(
      'nexo-suggestions',
      '*/5 * * * *',
      $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/suggestions',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
        ),
        body := '{}'::jsonb
      );
      $job$
    );
  end if;
end $$;
