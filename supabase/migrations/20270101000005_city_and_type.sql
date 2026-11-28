-- Nexo – opcjonalne miasto (wpisywane ręcznie, bez lokalizacji GPS) i dane do opisu „Twojego typu”.

alter table public.profiles add column city text check (char_length(city) <= 40);
grant update (city) on public.profiles to authenticated;

create or replace view public.profile_cards as
select p.id, p.display_name, public.age_of(pp.birthdate) as age, p.bio, p.photo_path, p.city
from public.profiles p
join public.profile_private pp on pp.user_id = p.id
where public.can_view_profile(p.id);
revoke all on public.profile_cards from anon;
grant select on public.profile_cards to authenticated;

drop function public.save_profile(text, text, text, text[], smallint, smallint);
create function public.save_profile(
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
  if p_min_age < 18 or p_max_age < p_min_age then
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
revoke execute on function public.save_profile(text, text, text, text[], smallint, smallint, text) from anon;

create or replace function public.get_my_profile() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  k text;
  result jsonb;
begin
  select jsonb_build_object(
    'id', p.id,
    'display_name', p.display_name,
    'bio', p.bio,
    'city', p.city,
    'photo_path', p.photo_path,
    'status', p.status,
    'onboarding_step', p.onboarding_step,
    'birthdate', pp.birthdate,
    'min_age', pp.min_age,
    'max_age', pp.max_age,
    'answers', q.answers,
    'tags', q.tags,
    'target', pm.target,
    'liked_tags', coalesce(pm.liked_tags, '{}'),
    'confidence', coalesce(pm.confidence, 0),
    'samples', coalesce(pm.samples, 0),
    'training_count', (select count(*) from public.training_swipes t where t.user_id = p.id)
  ) into result
  from public.profiles p
  left join public.profile_private pp on pp.user_id = p.id
  left join public.quiz_responses q on q.user_id = p.id
  left join public.preference_models pm on pm.user_id = p.id
  where p.id = uid;

  if exists (select 1 from public.sensitive_attributes where user_id = uid) then
    k := public.nexo_attr_key();
    select result || jsonb_build_object(
      'gender', extensions.pgp_sym_decrypt(s.gender_enc, k),
      'seeking', string_to_array(extensions.pgp_sym_decrypt(s.seeking_enc, k), ',')
    ) into result
    from public.sensitive_attributes s where s.user_id = uid;
  end if;
  return result;
end $$;
