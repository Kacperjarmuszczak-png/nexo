-- Zgłoszenia problemów / pomysłów oraz zapisy do naboru testerów + panel moderatora.
-- Zapis przez funkcje (security definer) z limitami; odczyt i zmiany tylko dla moderatorów.

create table public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('blad', 'pomysl', 'pytanie', 'konto', 'inne')),
  message text not null check (char_length(btrim(message)) between 3 and 2000),
  contact_email text check (contact_email is null or (char_length(contact_email) <= 200 and contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  platform text check (char_length(platform) <= 40),
  app_version text check (char_length(app_version) <= 40),
  status text not null default 'nowe' check (status in ('nowe', 'w_toku', 'zamkniete')),
  admin_notes text check (char_length(admin_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feedback_created on public.feedback (created_at desc);

create table public.tester_signups (
  id bigint generated always as identity primary key,
  email text not null check (char_length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (char_length(name) <= 60),
  platform text not null check (platform in ('ios', 'android', 'web')),
  device text check (char_length(device) <= 80),
  city text check (char_length(city) <= 60),
  motivation text check (char_length(motivation) <= 1000),
  status text not null default 'nowy' check (status in ('nowy', 'zaproszony', 'aktywny', 'odrzucony')),
  admin_notes text check (char_length(admin_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index tester_signups_email on public.tester_signups (lower(email));

alter table public.feedback enable row level security;
alter table public.tester_signups enable row level security;
create policy feedback_select_moderator on public.feedback for select to authenticated using (public.is_moderator());
create policy testers_select_moderator on public.tester_signups for select to authenticated using (public.is_moderator());
revoke insert, update, delete on public.feedback, public.tester_signups from anon, authenticated;
revoke select on public.feedback, public.tester_signups from anon;

-- Zgłoszenie problemu / pomysłu. Działa też bez logowania (np. ktoś nie może się zalogować).
create or replace function public.submit_feedback(p_kind text, p_message text, p_contact text, p_platform text, p_app_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is not null then
    if (select count(*) from public.feedback where user_id = uid and created_at > now() - interval '24 hours') >= 10 then
      raise exception 'NEXO_FEEDBACK_LIMIT';
    end if;
  elsif (select count(*) from public.feedback where user_id is null and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'NEXO_FEEDBACK_LIMIT';
  end if;
  if char_length(btrim(coalesce(p_message, ''))) < 3 then
    raise exception 'NEXO_FEEDBACK_EMPTY';
  end if;
  insert into public.feedback (user_id, kind, message, contact_email, platform, app_version)
  values (uid, p_kind, btrim(p_message), nullif(lower(btrim(p_contact)), ''), nullif(p_platform, ''), nullif(p_app_version, ''));
end $$;

-- Zapis do naboru testerów. Ponowny zapis tym samym e-mailem nic nie zmienia i nie zdradza, że adres już jest.
create or replace function public.signup_tester(p_email text, p_name text, p_platform text, p_device text, p_city text, p_motivation text, p_consent boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(p_consent, false) then
    raise exception 'NEXO_CONSENT_REQUIRED';
  end if;
  if coalesce(p_email, '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'NEXO_INVALID_EMAIL';
  end if;
  if (select count(*) from public.tester_signups where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'NEXO_SIGNUP_LIMIT';
  end if;
  insert into public.tester_signups (email, name, platform, device, city, motivation)
  values (lower(btrim(p_email)), nullif(btrim(p_name), ''), p_platform, nullif(btrim(p_device), ''), nullif(btrim(p_city), ''), nullif(btrim(p_motivation), ''))
  on conflict (lower(email)) do nothing;
end $$;

create or replace function public.require_moderator() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator() then
    raise exception 'NEXO_NOT_MODERATOR';
  end if;
end $$;

-- Panel: kolejka moderacji ze szczegółami zgłoszenia i imionami osób.
create or replace function public.admin_moderation_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_moderator();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'source', q.source, 'status', q.status, 'created_at', q.created_at, 'reviewed_at', q.reviewed_at, 'notes', q.notes,
      'user_id', q.user_id, 'user_name', p.display_name, 'user_status', p.status,
      'reason', r.reason, 'details', r.details, 'reporter_name', rp.display_name,
      'matched_terms', q.matched_terms, 'message', m.body
    ) order by (q.status = 'open') desc, q.created_at desc)
    from (select * from public.moderation_queue order by created_at desc limit 300) q
    left join public.profiles p on p.id = q.user_id
    left join public.reports r on r.id = q.report_id
    left join public.profiles rp on rp.id = r.reporter_id
    left join public.messages m on m.id = q.message_id
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_set_feedback_status(p_id bigint, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_moderator();
  update public.feedback set status = p_status, admin_notes = nullif(btrim(p_notes), ''), updated_at = now() where id = p_id;
  if not found then
    raise exception 'NEXO_NOT_FOUND';
  end if;
end $$;

create or replace function public.admin_set_tester_status(p_id bigint, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_moderator();
  update public.tester_signups set status = p_status, admin_notes = nullif(btrim(p_notes), ''), updated_at = now() where id = p_id;
  if not found then
    raise exception 'NEXO_NOT_FOUND';
  end if;
end $$;

revoke all on function public.submit_feedback(text, text, text, text, text) from public;
revoke all on function public.signup_tester(text, text, text, text, text, text, boolean) from public;
revoke all on function public.require_moderator() from public, anon, authenticated;
revoke all on function public.admin_moderation_list() from public, anon;
revoke all on function public.admin_set_feedback_status(bigint, text, text) from public, anon;
revoke all on function public.admin_set_tester_status(bigint, text, text) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text, text) to anon, authenticated;
grant execute on function public.signup_tester(text, text, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.admin_moderation_list() to authenticated;
grant execute on function public.admin_set_feedback_status(bigint, text, text) to authenticated;
grant execute on function public.admin_set_tester_status(bigint, text, text) to authenticated;
-- Aplikacja sprawdza, czy pokazać wejście do panelu.
grant execute on function public.is_moderator() to authenticated;
