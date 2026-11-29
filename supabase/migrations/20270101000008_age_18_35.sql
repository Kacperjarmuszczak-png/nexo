-- Nexo jest dla osób w wieku 18–35 lat: rejestracja powyżej 35 lat jest odrzucana,
-- a przedział szukanego wieku mieści się w 18–35.

update public.profile_private set max_age = least(max_age, 35), min_age = least(min_age, 35);
alter table public.profile_private alter column max_age set default 35;
alter table public.profile_private add constraint profile_private_max_age_35 check (max_age <= 35);

create or replace function public.submit_age_and_consents(
  p_birthdate date,
  p_terms_version text,
  p_privacy_version text,
  p_special_category boolean,
  p_age_declaration boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  if p_birthdate is null or p_birthdate > (now() at time zone 'Europe/Warsaw')::date then
    raise exception 'NEXO_INVALID_BIRTHDATE';
  end if;
  if public.age_of(p_birthdate) < 18 then
    raise exception 'NEXO_UNDERAGE';
  end if;
  if public.age_of(p_birthdate) > 35 then
    raise exception 'NEXO_TOO_OLD';
  end if;
  if not coalesce(p_age_declaration, false) or not coalesce(p_special_category, false) then
    raise exception 'NEXO_CONSENT_REQUIRED';
  end if;

  insert into public.profile_private (user_id, birthdate)
  values (uid, p_birthdate)
  on conflict (user_id) do update set birthdate = excluded.birthdate;

  update public.consents set withdrawn_at = now()
  where user_id = uid and withdrawn_at is null and kind in ('terms', 'privacy', 'special_category', 'age_declaration');
  insert into public.consents (user_id, kind, version) values
    (uid, 'terms', p_terms_version),
    (uid, 'privacy', p_privacy_version),
    (uid, 'special_category', p_privacy_version),
    (uid, 'age_declaration', p_terms_version);

  perform public.advance_step(uid, 'profile');
end $$;

-- Przedział szukanego wieku: 18–35 (czytelny błąd zamiast naruszenia ograniczenia tabeli).
create or replace function public.save_profile(
  p_display_name text,
  p_bio text,
  p_gender text,
  p_seeking text[],
  p_min_age smallint,
  p_max_age smallint,
  p_city text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  allowed text[] := array['kobieta', 'mezczyzna', 'niebinarna', 'inna'];
  k text;
begin
  if not public.has_consent(uid, 'special_category') then
    raise exception 'NEXO_CONSENT_REQUIRED';
  end if;
  if p_gender is null or not (p_gender = any (allowed)) then
    raise exception 'NEXO_INVALID_GENDER';
  end if;
  if p_seeking is null or cardinality(p_seeking) = 0 or not (p_seeking <@ allowed) then
    raise exception 'NEXO_INVALID_SEEKING';
  end if;
  if p_min_age < 18 or p_max_age > 35 or p_max_age < p_min_age then
    raise exception 'NEXO_INVALID_AGE_RANGE';
  end if;

  update public.profiles
  set display_name = btrim(p_display_name), bio = nullif(btrim(p_bio), ''), city = nullif(btrim(p_city), '')
  where id = uid;
  update public.profile_private set min_age = p_min_age, max_age = p_max_age where user_id = uid;
  if not found then
    raise exception 'NEXO_AGE_REQUIRED';
  end if;

  k := public.nexo_attr_key();
  insert into public.sensitive_attributes (user_id, gender_enc, seeking_enc)
  values (
    uid,
    extensions.pgp_sym_encrypt(p_gender, k),
    extensions.pgp_sym_encrypt(array_to_string(array(select distinct unnest(p_seeking) order by 1), ','), k)
  )
  on conflict (user_id) do update
    set gender_enc = excluded.gender_enc, seeking_enc = excluded.seeking_enc, updated_at = now();

  -- Ponowne podanie danych po wycofaniu zgody wznawia rejestrację od quizu.
  update public.profiles set status = 'onboarding' where id = uid and status = 'paused';
  perform public.advance_step(uid, 'quiz');
end $$;
