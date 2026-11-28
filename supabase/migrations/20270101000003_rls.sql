-- Nexo – Row Level Security. Każda tabela ma RLS; zapis wrażliwych danych tylko przez RPC.

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.sensitive_attributes enable row level security;
alter table public.consents enable row level security;
alter table public.quiz_responses enable row level security;
alter table public.training_swipes enable row level security;
alter table public.preference_models enable row level security;
alter table public.suggestions enable row level security;
alter table public.decisions enable row level security;
alter table public.matches enable row level security;
alter table public.match_rules enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_terms enable row level security;
alter table public.moderation_queue enable row level security;
alter table public.moderators enable row level security;
alter table public.push_tokens enable row level security;
alter table public.deletion_log enable row level security;

-- Anonimowi nie widzą niczego.
revoke all on all tables in schema public from anon;

-- profiles: własny wiersz; cudze tylko przez widok profile_cards. Status i krok rejestracji zmieniają wyłącznie funkcje.
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from authenticated;
grant update (display_name, bio, photo_path) on public.profiles to authenticated;

create policy private_select_own on public.profile_private for select to authenticated using (user_id = auth.uid());
create policy private_update_own on public.profile_private for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.profile_private from authenticated;
grant update (min_age, max_age) on public.profile_private to authenticated;

-- sensitive_attributes: brak polityk = brak dostępu z API.
revoke all on public.sensitive_attributes from authenticated;

create policy consents_select_own on public.consents for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.consents from authenticated;

create policy quiz_select_own on public.quiz_responses for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.quiz_responses from authenticated;

create policy swipes_select_own on public.training_swipes for select to authenticated using (user_id = auth.uid());
create policy swipes_insert_own on public.training_swipes for insert to authenticated with check (user_id = auth.uid());
create policy swipes_update_own on public.training_swipes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke delete on public.training_swipes from authenticated;

create policy models_select_own on public.preference_models for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.preference_models from authenticated;

create policy suggestions_select_own on public.suggestions for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.suggestions from authenticated;

create policy decisions_select_own on public.decisions for select to authenticated using (actor_id = auth.uid());
revoke insert, update, delete on public.decisions from authenticated;

create policy matches_select_member on public.matches for select to authenticated using (auth.uid() in (user_a, user_b));
revoke insert, update, delete on public.matches from authenticated;

create policy rules_select_member on public.match_rules for select to authenticated using (public.is_match_member(match_id));
revoke insert, update, delete on public.match_rules from authenticated;

-- Ukryte (oflagowane) wiadomości widzi tylko moderator.
create policy messages_select_member on public.messages for select to authenticated
  using ((public.is_match_member(match_id) and not hidden) or public.is_moderator());
create policy messages_insert_member on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_match_member(match_id));
revoke update, delete on public.messages from authenticated;

create policy blocks_select_own on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_delete_own on public.blocks for delete to authenticated using (blocker_id = auth.uid());
revoke insert, update on public.blocks from authenticated;

create policy reports_select_own on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_moderator());
revoke insert, update, delete on public.reports from authenticated;

revoke all on public.moderation_terms from authenticated;

create policy queue_select_moderator on public.moderation_queue for select to authenticated using (public.is_moderator());
revoke insert, update, delete on public.moderation_queue from authenticated;

create policy moderators_select_self on public.moderators for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.moderators from authenticated;

create policy push_select_own on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_insert_own on public.push_tokens for insert to authenticated with check (user_id = auth.uid());
create policy push_delete_own on public.push_tokens for delete to authenticated using (user_id = auth.uid());

revoke all on public.deletion_log from authenticated;

-- Widoki
revoke all on public.profile_cards from anon;
grant select on public.profile_cards to authenticated;
revoke all on public.effective_match_rules from anon;
grant select on public.effective_match_rules to authenticated;

-- Realtime: czat i zmiany statusu par (Realtime respektuje RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.matches;
  end if;
end $$;

-- Storage: prywatny bucket na zdjęcia. Ścieżka: <user_id>/<plik>. Odczyt tylko dla osób, którym profil pokazano.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_update_own on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_select_visible on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.can_view_profile(((storage.foldername(name))[1])::uuid)
  );
