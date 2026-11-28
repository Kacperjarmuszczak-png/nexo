-- Nexo – funkcje, wyzwalacze i RPC.
-- Wszystkie funkcje security definer mają pusty search_path i pełne nazwy obiektów.

-------------------------------------------------------------------------------
-- Pomocnicze
-------------------------------------------------------------------------------

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Nowe konto w auth → pusty profil w trakcie rejestracji.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.nexo_attr_key() returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'nexo_attr_key' limit 1;
  if k is null then
    raise exception 'NEXO_MISSING_KEY: brak sekretu nexo_attr_key w Vault';
  end if;
  return k;
end $$;
revoke all on function public.nexo_attr_key() from public, anon, authenticated;

create or replace function public.has_consent(p_user uuid, p_kind public.consent_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consents c
    where c.user_id = p_user and c.kind = p_kind and c.withdrawn_at is null
  );
$$;

create or replace function public.age_of(p_birthdate date) returns integer
language sql stable set search_path = '' as $$
  select extract(year from age((now() at time zone 'Europe/Warsaw')::date, p_birthdate))::integer;
$$;

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators m where m.user_id = auth.uid());
$$;

create or replace function public.is_match_member(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m
    where m.id = p_match and auth.uid() in (m.user_a, m.user_b)
  );
$$;

create or replace function public.is_blocked_between(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

-- Profil (i zdjęcie) można zobaczyć tylko, gdy algorytm go pokazał albo istnieje para – i nikt nikogo nie zablokował.
create or replace function public.can_view_profile(p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_other = auth.uid()
    or (
      not public.is_blocked_between(auth.uid(), p_other)
      and (
        exists (select 1 from public.suggestions s where s.user_id = auth.uid() and s.candidate_id = p_other)
        or exists (
          select 1 from public.matches m
          where (m.user_a = auth.uid() and m.user_b = p_other) or (m.user_b = auth.uid() and m.user_a = p_other)
        )
      )
    );
$$;

-- Kroki rejestracji tylko do przodu.
create or replace function public.advance_step(p_user uuid, p_step public.onboarding_step) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set onboarding_step = p_step
  where id = p_user and onboarding_step < p_step;
$$;
revoke all on function public.advance_step(uuid, public.onboarding_step) from public, anon, authenticated;

create or replace function public.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'NEXO_AUTH_REQUIRED';
  end if;
  return auth.uid();
end $$;

-------------------------------------------------------------------------------
-- Rejestracja: wiek, zgody, profil, quiz
-------------------------------------------------------------------------------

-- Wiek 18+ (oświadczenie + data urodzenia) i zgody. Bez jawnej zgody na dane szczególnej kategorii
-- (art. 9 ust. 2 lit. a RODO) nie zbieramy płci ani preferencji, więc korzystanie z Nexo nie jest możliwe.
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
  if not coalesce(p_age_declaration, false) or not coalesce(p_special_category, false) then
    raise exception 'NEXO_CONSENT_REQUIRED';
  end if;

  insert into public.profile_private (user_id, birthdate)
  values (uid, p_birthdate)
  on conflict (user_id) do update set birthdate = excluded.birthdate;

  -- Nowe wersje zgód zastępują poprzednie (historia zostaje).
  update public.consents set withdrawn_at = now()
  where user_id = uid and withdrawn_at is null and kind in ('terms', 'privacy', 'special_category', 'age_declaration');
  insert into public.consents (user_id, kind, version) values
    (uid, 'terms', p_terms_version),
    (uid, 'privacy', p_privacy_version),
    (uid, 'special_category', p_privacy_version),
    (uid, 'age_declaration', p_terms_version);

  perform public.advance_step(uid, 'profile');
end $$;

create or replace function public.save_profile(
  p_display_name text,
  p_bio text,
  p_gender text,
  p_seeking text[],
  p_min_age smallint,
  p_max_age smallint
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

  update public.profiles set display_name = btrim(p_display_name), bio = nullif(btrim(p_bio), '') where id = uid;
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

  perform public.advance_step(uid, 'quiz');
end $$;

create or replace function public.save_quiz(p_answers smallint[], p_tags text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  insert into public.quiz_responses (user_id, answers, tags)
  values (uid, p_answers, coalesce(p_tags, '{}'))
  on conflict (user_id) do update set answers = excluded.answers, tags = excluded.tags, updated_at = now();
  perform public.advance_step(uid, 'how');
end $$;

create or replace function public.mark_how_it_works_seen() returns void
language sql security definer set search_path = '' as $$
  select public.advance_step(public.require_user(), 'training');
$$;

-- Aktywuje konto, gdy wszystkie warunki są spełnione.
create or replace function public.complete_onboarding() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  if not exists (select 1 from public.profile_private p where p.user_id = uid and public.age_of(p.birthdate) >= 18) then
    raise exception 'NEXO_AGE_REQUIRED';
  end if;
  if not public.has_consent(uid, 'special_category') or not public.has_consent(uid, 'terms') then
    raise exception 'NEXO_CONSENT_REQUIRED';
  end if;
  if not exists (select 1 from public.sensitive_attributes s where s.user_id = uid) then
    raise exception 'NEXO_PROFILE_REQUIRED';
  end if;
  if not exists (select 1 from public.quiz_responses q where q.user_id = uid) then
    raise exception 'NEXO_QUIZ_REQUIRED';
  end if;
  if (select count(*) from public.training_swipes t where t.user_id = uid) < 15
     or not exists (select 1 from public.preference_models m where m.user_id = uid) then
    raise exception 'NEXO_TRAINING_REQUIRED';
  end if;
  update public.profiles set status = 'active', onboarding_step = 'done'
  where id = uid and status in ('onboarding', 'paused');
end $$;

-- Pełne dane własnego profilu (z odszyfrowaną płcią i preferencjami – tylko dla właściciela).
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
    'photo_path', p.photo_path,
    'status', p.status,
    'onboarding_step', p.onboarding_step,
    'birthdate', pp.birthdate,
    'min_age', pp.min_age,
    'max_age', pp.max_age,
    'answers', q.answers,
    'tags', q.tags,
    'confidence', coalesce(pm.confidence, 0),
    'samples', coalesce(pm.samples, 0)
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

-------------------------------------------------------------------------------
-- Pula dopasowań (tylko service_role – używają jej Edge Functions)
-------------------------------------------------------------------------------

create or replace function public.matching_pool() returns table (
  id uuid,
  status public.profile_status,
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
  select p.id, p.status,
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

-- Kogo NIE pokazywać: osoby już ocenione, osoby, które mnie odrzuciły, blokady, zgłoszenia, istniejące pary.
create or replace function public.excluded_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select target_id from public.decisions where actor_id = p_user
  union select actor_id from public.decisions where target_id = p_user and decision = 'reject'
  union select blocked_id from public.blocks where blocker_id = p_user
  union select blocker_id from public.blocks where blocked_id = p_user
  union select reported_id from public.reports where reporter_id = p_user
  union select reporter_id from public.reports where reported_id = p_user and reporter_id is not null
  union select case when user_a = p_user then user_b else user_a end from public.matches where p_user in (user_a, user_b);
$$;
revoke all on function public.excluded_ids(uuid) from public, anon, authenticated;
grant execute on function public.excluded_ids(uuid) to service_role;

-------------------------------------------------------------------------------
-- Decyzje i pary („Iskra”)
-------------------------------------------------------------------------------

-- Zwraca id pary, jeśli decyzja domknęła obopólne zatwierdzenie. Odrzucenie nigdy nie jest widoczne dla drugiej osoby.
create or replace function public.record_decision(p_target uuid, p_decision public.decision_kind) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  sug public.suggestions;
  mid uuid;
begin
  if not exists (select 1 from public.profiles where id = uid and status = 'active') then
    raise exception 'NEXO_ACCOUNT_NOT_ACTIVE';
  end if;
  select * into sug from public.suggestions where user_id = uid and candidate_id = p_target;
  if not found then
    raise exception 'NEXO_NOT_SUGGESTED';
  end if;

  insert into public.decisions (actor_id, target_id, decision, source)
  values (uid, p_target, p_decision, sug.kind)
  on conflict (actor_id, target_id) do nothing;

  update public.suggestions
  set status = case when p_decision = 'approve' then 'approved'::public.suggestion_status else 'rejected'::public.suggestion_status end
  where id = sug.id;

  if p_decision = 'approve' and exists (
    select 1 from public.decisions d
    where d.actor_id = p_target and d.target_id = uid and d.decision = 'approve'
  ) and not public.is_blocked_between(uid, p_target) then
    insert into public.matches (user_a, user_b)
    values (least(uid, p_target), greatest(uid, p_target))
    on conflict (user_a, user_b) do nothing
    returning id into mid;
  end if;
  return mid;
end $$;

-- Zasady rozmowy ustalane przez każdą osobę z pary. Czat rusza, gdy obie je ustalą.
create or replace function public.set_match_rules(p_match uuid, p_tempo public.tempo, p_photos boolean, p_video boolean) returns public.match_status
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  st public.match_status;
begin
  if not public.is_match_member(p_match) then
    raise exception 'NEXO_NOT_MEMBER';
  end if;
  insert into public.match_rules (match_id, user_id, tempo, photos, video)
  values (p_match, uid, p_tempo, p_photos, p_video)
  on conflict (match_id, user_id) do update
    set tempo = excluded.tempo, photos = excluded.photos, video = excluded.video, updated_at = now();

  update public.matches set status = 'active'
  where id = p_match and status = 'rules_pending'
    and (select count(*) from public.match_rules r where r.match_id = p_match) = 2;
  select status into st from public.matches where id = p_match;
  return st;
end $$;

-- Obowiązujące zasady = zasady bardziej ostrożnej osoby.
create or replace view public.effective_match_rules with (security_invoker = true) as
select
  r.match_id,
  min(r.tempo) as tempo,
  bool_and(r.photos) as photos,
  bool_and(r.video) as video,
  count(*) as rules_set
from public.match_rules r
group by r.match_id;

-- Lista Iskier zalogowanej osoby.
create or replace function public.get_sparks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.created_at desc), '[]'::jsonb)
  from (
    select
      m.id as match_id,
      m.status,
      m.created_at,
      m.found_request_by,
      other.id as other_id,
      other.display_name as other_name,
      other.photo_path as other_photo_path,
      exists (select 1 from public.match_rules r where r.match_id = m.id and r.user_id = auth.uid()) as my_rules_set,
      (select jsonb_build_object('tempo', e.tempo, 'photos', e.photos, 'video', e.video)
         from public.effective_match_rules e where e.match_id = m.id and e.rules_set = 2) as rules,
      (select s.score from public.suggestions s where s.user_id = auth.uid() and s.candidate_id = other.id) as score
    from public.matches m
    join public.profiles other on other.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
    where auth.uid() in (m.user_a, m.user_b) and m.status <> 'closed'
  ) x;
$$;

-- Wizytówka osoby (bez daty urodzenia – tylko wiek). Widoczna wyłącznie, gdy can_view_profile().
create or replace view public.profile_cards as
select p.id, p.display_name, public.age_of(pp.birthdate) as age, p.bio, p.photo_path
from public.profiles p
join public.profile_private pp on pp.user_id = p.id
where public.can_view_profile(p.id);

-------------------------------------------------------------------------------
-- Czat: zasady i moderacja
-------------------------------------------------------------------------------

-- Ta sama normalizacja co w _shared/matching/moderation.ts (normalizeText + joinSpacedLetters).
create or replace function public.nexo_normalize_text(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  s text;
begin
  s := lower(translate(coalesce(p, ''), 'ĄĆĘŁŃÓŚŹŻąćęłńóśźż013457@$', 'acelnoszzacelnoszzoieastas'));
  s := regexp_replace(s, '[^a-z[:space:]]', '', 'g');
  s := regexp_replace(s, '(.)\1+', '\1', 'g');
  s := btrim(regexp_replace(s, '[[:space:]]+', ' ', 'g'));
  return s;
end $$;

create or replace function public.nexo_join_spaced_letters(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  tok text;
  run text := '';
  out_tokens text[] := '{}';
begin
  foreach tok in array string_to_array(coalesce(p, ''), ' ') loop
    if char_length(tok) = 1 then
      run := run || tok;
    else
      if run <> '' then out_tokens := out_tokens || run; end if;
      run := '';
      if tok <> '' then out_tokens := out_tokens || tok; end if;
    end if;
  end loop;
  if run <> '' then out_tokens := out_tokens || run; end if;
  return array_to_string(out_tokens, ' ');
end $$;

create or replace function public.nexo_detect_abuse(p text) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.term order by t.term), '{}')
  from public.moderation_terms t
  where (' ' || public.nexo_join_spaced_letters(public.nexo_normalize_text(p))) like '% ' || t.term || '%';
$$;

create or replace function public.messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  rules record;
  sent_today integer;
  lim integer;
begin
  select * into m from public.matches where id = new.match_id;
  if not found or new.sender_id not in (m.user_a, m.user_b) then
    raise exception 'NEXO_NOT_MEMBER';
  end if;
  if m.status <> 'active' then
    raise exception 'NEXO_RULES_PENDING';
  end if;
  if not exists (select 1 from public.profiles where id = new.sender_id and status = 'active') then
    raise exception 'NEXO_ACCOUNT_NOT_ACTIVE';
  end if;
  if public.is_blocked_between(m.user_a, m.user_b) then
    raise exception 'NEXO_BLOCKED';
  end if;

  select * into rules from public.effective_match_rules where match_id = new.match_id;
  lim := case rules.tempo when 'powoli' then 15 when 'swobodnie' then 60 else null end; -- jak MESSAGE_LIMITS w rules.ts
  if lim is not null then
    select count(*) into sent_today from public.messages
    where match_id = new.match_id and sender_id = new.sender_id
      and created_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
    if sent_today >= lim then
      raise exception 'NEXO_TEMPO_LIMIT';
    end if;
  end if;

  new.hidden := cardinality(public.nexo_detect_abuse(new.body)) > 0;
  new.created_at := now();
  return new;
end $$;

create trigger messages_guard before insert on public.messages
  for each row execute function public.messages_guard();

-- Zero tolerancji: wykryte nadużycie od razu zawiesza konto do czasu weryfikacji przez moderatora.
create or replace function public.messages_moderate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.hidden then
    update public.profiles set status = 'suspended' where id = new.sender_id and status <> 'banned';
    insert into public.moderation_queue (user_id, source, message_id, matched_terms)
    values (new.sender_id, 'auto', new.id, public.nexo_detect_abuse(new.body));
  end if;
  return null;
end $$;

create trigger messages_moderate after insert on public.messages
  for each row execute function public.messages_moderate();

-------------------------------------------------------------------------------
-- Zgłoszenia, blokady, moderacja
-------------------------------------------------------------------------------

create or replace function public.report_user(p_reported uuid, p_match uuid, p_reason text, p_details text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  rid bigint;
begin
  if p_reported = uid then
    raise exception 'NEXO_INVALID_REPORT';
  end if;
  -- Zgłosić można tylko osobę, którą Nexo komuś pokazało, albo osobę z pary.
  if not exists (
    select 1 from public.suggestions s
    where (s.user_id = uid and s.candidate_id = p_reported) or (s.user_id = p_reported and s.candidate_id = uid)
  ) and not exists (
    select 1 from public.matches m where (m.user_a, m.user_b) = (least(uid, p_reported), greatest(uid, p_reported))
  ) then
    raise exception 'NEXO_INVALID_REPORT';
  end if;
  -- Ochrona przed nadużywaniem zgłoszeń.
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '24 hours') >= 5
     or coalesce((select false_reports from public.profile_private where user_id = uid), 0) >= 3 then
    raise exception 'NEXO_REPORT_LIMIT';
  end if;

  insert into public.reports (reporter_id, reported_id, match_id, reason, details)
  values (uid, p_reported, p_match, p_reason, nullif(btrim(p_details), ''))
  returning id into rid;

  update public.profiles set status = 'suspended' where id = p_reported and status <> 'banned';
  insert into public.moderation_queue (user_id, source, report_id) values (p_reported, 'report', rid);
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_reported) on conflict do nothing;
  update public.matches set status = 'closed'
  where (user_a, user_b) = (least(uid, p_reported), greatest(uid, p_reported));
end $$;

create or replace function public.block_user(p_blocked uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  if p_blocked = uid then
    raise exception 'NEXO_INVALID_BLOCK';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_blocked) on conflict do nothing;
  update public.matches set status = 'closed'
  where (user_a, user_b) = (least(uid, p_blocked), greatest(uid, p_blocked));
end $$;

-- Decyzja moderatora. 'cleared' przywraca konto (jeśli nie ma innych otwartych spraw), 'banned' blokuje na stałe.
create or replace function public.moderation_resolve(p_queue_id bigint, p_decision public.moderation_status, p_notes text, p_flag_reporter boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  item public.moderation_queue;
begin
  if not public.is_moderator() then
    raise exception 'NEXO_NOT_MODERATOR';
  end if;
  if p_decision = 'open' then
    raise exception 'NEXO_INVALID_DECISION';
  end if;
  update public.moderation_queue
  set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), notes = p_notes
  where id = p_queue_id and status = 'open'
  returning * into item;
  if not found then
    raise exception 'NEXO_QUEUE_ITEM_NOT_OPEN';
  end if;

  if p_decision = 'banned' then
    update public.profiles set status = 'banned' where id = item.user_id;
  elsif not exists (select 1 from public.moderation_queue where user_id = item.user_id and status = 'open') then
    update public.profiles set status = 'active' where id = item.user_id and status = 'suspended';
  end if;

  if p_decision = 'cleared' and p_flag_reporter and item.report_id is not null then
    update public.profile_private set false_reports = false_reports + 1
    where user_id = (select reporter_id from public.reports where id = item.report_id);
  end if;
end $$;

-------------------------------------------------------------------------------
-- Zgody i „znaleźliśmy się”
-------------------------------------------------------------------------------

-- Wycofanie zgody art. 9 usuwa zaszyfrowane dane wrażliwe i wstrzymuje konto.
create or replace function public.withdraw_consent(p_kind public.consent_kind) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  update public.consents set withdrawn_at = now() where user_id = uid and kind = p_kind and withdrawn_at is null;
  if p_kind = 'special_category' then
    delete from public.sensitive_attributes where user_id = uid;
    update public.profiles set status = 'paused', onboarding_step = 'profile' where id = uid and status in ('active', 'onboarding');
  elsif p_kind in ('terms', 'privacy') then
    update public.profiles set status = 'paused' where id = uid and status = 'active';
  elsif p_kind = 'push' then
    delete from public.push_tokens where user_id = uid;
  end if;
end $$;

create or replace function public.give_consent(p_kind public.consent_kind, p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  if p_kind not in ('push') then
    raise exception 'NEXO_USE_ONBOARDING'; -- zgody główne odnawia się w procesie rejestracji
  end if;
  if not public.has_consent(uid, p_kind) then
    insert into public.consents (user_id, kind, version) values (uid, p_kind, p_version);
  end if;
end $$;

create or replace function public.get_my_consents() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'version', version, 'granted_at', granted_at) order by granted_at), '[]'::jsonb)
  from public.consents where user_id = auth.uid() and withdrawn_at is null;
$$;

-- Krok 1: jedna osoba z pary proponuje wspólne usunięcie kont. Krok 2 (potwierdzenie i usunięcie) robi Edge Function found-each-other.
create or replace function public.request_found_each_other(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_user();
begin
  if not public.is_match_member(p_match) then
    raise exception 'NEXO_NOT_MEMBER';
  end if;
  update public.matches set found_request_by = uid
  where id = p_match and status = 'active' and found_request_by is null;
end $$;

create or replace function public.cancel_found_each_other(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_match_member(p_match) then
    raise exception 'NEXO_NOT_MEMBER';
  end if;
  update public.matches set found_request_by = null where id = p_match;
end $$;

-------------------------------------------------------------------------------
-- Uprawnienia do RPC
-------------------------------------------------------------------------------
revoke execute on all functions in schema public from anon;
