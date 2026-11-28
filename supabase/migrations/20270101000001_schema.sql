-- Nexo – schemat bazy (MVP)
-- Zasada: minimalizacja danych. Płeć i to, kogo ktoś szuka (dane mogące ujawnić orientację,
-- RODO art. 9) trzymamy wyłącznie zaszyfrowane w sensitive_attributes.

create extension if not exists pgcrypto with schema extensions;

create type public.profile_status as enum ('onboarding', 'active', 'paused', 'suspended', 'banned');
create type public.onboarding_step as enum ('age', 'profile', 'quiz', 'how', 'training', 'done');
create type public.decision_kind as enum ('approve', 'reject');
create type public.suggestion_kind as enum ('daily', 'discover');
create type public.suggestion_status as enum ('pending', 'approved', 'rejected', 'expired');
create type public.match_status as enum ('rules_pending', 'active', 'closed');
-- Kolejność ma znaczenie: min() wybiera wolniejsze tempo.
create type public.tempo as enum ('powoli', 'swobodnie', 'szybko');
create type public.consent_kind as enum ('terms', 'privacy', 'special_category', 'age_declaration', 'push');
create type public.moderation_status as enum ('open', 'cleared', 'banned');

-- Widoczne dla osób, którym Nexo pokazało profil (przez widok profile_cards).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  bio text check (char_length(bio) <= 300),
  photo_path text,
  status public.profile_status not null default 'onboarding',
  onboarding_step public.onboarding_step not null default 'age',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Tylko dla właściciela.
create table public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birthdate date not null,
  min_age smallint not null default 18 check (min_age >= 18),
  max_age smallint not null default 99 check (max_age <= 120),
  age_verification_method text not null default 'self_declaration',
  age_verified_at timestamptz,
  false_reports smallint not null default 0,
  check (min_age <= max_age)
);

-- Zaszyfrowane pgp_sym_encrypt kluczem z Supabase Vault (nexo_attr_key). Brak polityk RLS = brak dostępu
-- z API; odczyt/zapis wyłącznie przez funkcje security definer.
create table public.sensitive_attributes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  gender_enc bytea not null,
  seeking_enc bytea not null,
  updated_at timestamptz not null default now()
);

create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.consent_kind not null,
  version text not null,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index consents_user_kind on public.consents (user_id, kind) where withdrawn_at is null;

create table public.quiz_responses (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  answers smallint[] not null check (array_length(answers, 1) = 10 and 0 <= all (answers) and 4 >= all (answers)),
  tags text[] not null default '{}' check (cardinality(tags) <= 6),
  updated_at timestamptz not null default now()
);

-- Przesunięcia na FIKCYJNYCH profilach treningowych (dane profili są w kodzie: _shared/matching/training.ts).
create table public.training_swipes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  profile_id text not null check (profile_id ~ '^t-[kmn][0-9]{2}$'),
  liked boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, profile_id)
);

create table public.preference_models (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  target real[] not null,
  weights real[] not null,
  liked_tags text[] not null default '{}',
  confidence real not null default 0 check (confidence between 0 and 1),
  samples integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Każda osoba pokazana komuś przez algorytm (raz dziennie: 'daily', na żądanie: 'discover').
create table public.suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  candidate_id uuid not null references public.profiles (id) on delete cascade,
  kind public.suggestion_kind not null,
  score smallint not null check (score between 0 and 100),
  breakdown jsonb not null default '{}',
  shared_tags text[] not null default '{}',
  batch_date date not null default current_date,
  status public.suggestion_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (user_id, candidate_id),
  check (user_id <> candidate_id)
);
create index suggestions_pending on public.suggestions (user_id, kind) where status = 'pending';

create table public.decisions (
  actor_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  decision public.decision_kind not null,
  source public.suggestion_kind not null,
  created_at timestamptz not null default now(),
  primary key (actor_id, target_id)
);
create index decisions_target on public.decisions (target_id, decision);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  status public.match_status not null default 'rules_pending',
  found_request_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index matches_user_b on public.matches (user_b);

create table public.match_rules (
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tempo public.tempo not null,
  photos boolean not null,
  video boolean not null,
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table public.messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_match on public.messages (match_id, created_at);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid references public.matches (id) on delete set null,
  reason text not null check (reason in ('obrazliwe_tresci', 'nekanie', 'grozby', 'tresci_seksualne_bez_zgody', 'falszywy_profil', 'osoba_niepelnoletnia', 'inne')),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now()
);

-- Terminy zapisane po normalizacji (public.nexo_normalize_text).
create table public.moderation_terms (
  term text primary key check (term ~ '^[a-z ]+$')
);

create table public.moderation_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('report', 'auto')),
  report_id bigint references public.reports (id) on delete set null,
  message_id bigint references public.messages (id) on delete set null,
  matched_terms text[],
  status public.moderation_status not null default 'open',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);
create index moderation_queue_open on public.moderation_queue (created_at) where status = 'open';

create table public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.push_tokens (
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null,
  platform text,
  created_at timestamptz not null default now(),
  primary key (user_id, token)
);

-- Statystyka usunięć bez danych osobowych.
create table public.deletion_log (
  id bigint generated always as identity primary key,
  reason text not null check (reason in ('self', 'found_each_other')),
  deleted_at timestamptz not null default now()
);
