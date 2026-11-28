-- Nexo – dane lokalne (TYLKO do rozwoju). Nie uruchamiać na produkcji.

-- Klucz szyfrowania atrybutów wrażliwych. Na produkcji ustaw własny, długi, losowy sekret:
--   select vault.create_secret('<losowe 64 znaki>', 'nexo_attr_key');
select vault.create_secret('dev-only-nexo-attr-key-change-me-0123456789abcdef', 'nexo_attr_key');
select vault.create_secret('http://kong:8000', 'project_url');
select vault.create_secret('dev-cron-secret', 'cron_secret');

-- Lista terminów moderacji (zapisywana po normalizacji). Rozszerzaj ostrożnie – trafienie od razu zawiesza konto.
insert into public.moderation_terms (term)
select distinct public.nexo_normalize_text(t) from unnest(array[
  'kurw', 'skurw', 'chuj', 'huj', 'jeban', 'pierdol', 'spierdalaj', 'wypierdalaj', 'suko', 'suka', 'szmat', 'dziwk',
  'cwel', 'ciota', 'lesbo', 'zabije cie', 'zabije ciebie', 'zgwalc', 'wiem gdzie mieszkasz',
  'zdechnij', 'zabij sie', 'jestes nikim'
]) as t
on conflict do nothing;

-- Konta demo (logowanie kodem e-mail: kod znajdziesz w Mailpit/Inbucket, http://127.0.0.1:54324).
create or replace function pg_temp.nexo_seed_user(
  p_id uuid, p_email text, p_name text, p_birthdate date, p_gender text, p_seeking text[], p_answers smallint[], p_tags text[]
) returns void language plpgsql as $$
declare k text := public.nexo_attr_key();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, '', now(),
          '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email), 'email', now(), now(), now());

  update public.profiles set display_name = p_name, bio = 'Konto demo Nexo.', city = (array['Warszawa','Kraków','Wrocław','Gdańsk'])[1 + abs(hashtext(p_email)) % 4], status = 'active', onboarding_step = 'done' where id = p_id;
  insert into public.profile_private (user_id, birthdate, min_age, max_age) values (p_id, p_birthdate, 18, 60);
  insert into public.consents (user_id, kind, version) values
    (p_id, 'terms', 'szkic-2026-11'), (p_id, 'privacy', 'szkic-2026-11'),
    (p_id, 'special_category', 'szkic-2026-11'), (p_id, 'age_declaration', 'szkic-2026-11');
  insert into public.sensitive_attributes (user_id, gender_enc, seeking_enc)
  values (p_id, extensions.pgp_sym_encrypt(p_gender, k), extensions.pgp_sym_encrypt(array_to_string(p_seeking, ','), k));
  insert into public.quiz_responses (user_id, answers, tags) values (p_id, p_answers, p_tags);
  insert into public.preference_models (user_id, target, weights, liked_tags, confidence, samples)
  values (p_id, (select array_agg(a / 4.0)::real[] from unnest(p_answers) a), array_fill(1::real, array[10]), p_tags, 0.4, 15);
end $$;

select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000001', 'ala@nexo.test', 'Ala', '1996-05-12', 'kobieta', array['mezczyzna']::text[], array[1, 1, 2, 0, 4, 3, 1, 1, 1, 2]::smallint[], array['książki', 'teatr', 'kawa', 'góry']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000002', 'ola@nexo.test', 'Ola', '1993-09-03', 'kobieta', array['kobieta']::text[], array[0, 1, 1, 0, 3, 3, 1, 0, 0, 0]::smallint[], array['koty', 'książki', 'seriale', 'kawa']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000003', 'maja@nexo.test', 'Maja', '1999-01-20', 'kobieta', array['kobieta', 'mezczyzna']::text[], array[3, 3, 4, 3, 1, 1, 3, 3, 3, 3]::smallint[], array['taniec', 'podróże', 'kino', 'muzyka na żywo']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000004', 'kuba@nexo.test', 'Kuba', '1994-11-30', 'mezczyzna', array['kobieta']::text[], array[1, 2, 2, 1, 3, 4, 1, 1, 1, 1]::smallint[], array['książki', 'góry', 'kawa', 'fotografia']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000005', 'piotr@nexo.test', 'Piotr', '1990-02-14', 'mezczyzna', array['mezczyzna']::text[], array[2, 1, 3, 4, 2, 3, 1, 2, 1, 3]::smallint[], array['gry planszowe', 'technologia', 'kino', 'koty']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000006', 'tomek@nexo.test', 'Tomek', '1992-07-07', 'mezczyzna', array['mezczyzna']::text[], array[1, 1, 2, 3, 2, 3, 2, 2, 1, 2]::smallint[], array['gry wideo', 'kino', 'gotowanie', 'koty']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000007', 'alex@nexo.test', 'Alex', '1997-03-15', 'niebinarna', array['kobieta', 'niebinarna']::text[], array[2, 2, 3, 3, 2, 2, 2, 2, 2, 2]::smallint[], array['sztuka', 'fotografia', 'kawa', 'rower']::text[]);
select pg_temp.nexo_seed_user('00000000-0000-4000-8000-000000000008', 'ewa@nexo.test', 'Ewa', '1995-08-22', 'kobieta', array['kobieta', 'niebinarna']::text[], array[1, 1, 2, 2, 3, 3, 2, 1, 1, 1]::smallint[], array['sztuka', 'joga', 'kawa', 'książki']::text[]);
