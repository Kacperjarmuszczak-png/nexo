-- Scenariusz end-to-end: RLS, szyfrowanie, para, zasady, czat, moderacja, zgłoszenia, rejestracja, usuwanie.
-- Każde expect_error musi zwrócić „OK …”; błąd przerywa skrypt.
\set ON_ERROR_STOP 1
\set OLA '00000000-0000-4000-8000-000000000002'
\set EWA '00000000-0000-4000-8000-000000000008'
\set KUBA '00000000-0000-4000-8000-000000000004'
create or replace function pg_temp.expect_error(sql text, code text) returns text language plpgsql as $$
begin
  execute sql;
  raise exception 'EXPECTED ERROR % NOT RAISED: %', code, sql;
exception when others then
  if sqlerrm not like '%' || code || '%' then raise exception 'expected %, got %', code, sqlerrm; end if;
  return 'OK ' || code;
end $$;
grant execute on function pg_temp.expect_error(text, text) to authenticated;

-- service_role: pula i propozycje
set role service_role;
select count(*) as pool_size from public.matching_pool();
select id, gender, seeking, created_at is not null as has_created_at from public.matching_pool() where id = :'OLA';
insert into public.suggestions (user_id, candidate_id, kind, score) values (:'OLA', :'EWA', 'daily', 80), (:'EWA', :'OLA', 'daily', 80);
reset role;

-- Ola
set role authenticated; select set_config('request.jwt.claim.sub', :'OLA', false);
select pg_temp.expect_error('select * from public.matching_pool()', 'permission denied');
select pg_temp.expect_error('select * from public.sensitive_attributes', 'permission denied');
select pg_temp.expect_error('update public.profiles set status = ''active''', 'permission denied');
select pg_temp.expect_error('select public.nexo_attr_key()', 'permission denied');
select get_my_profile()->>'gender' as my_gender, get_my_profile()->'seeking' as my_seeking;
select display_name, age from public.profile_cards order by display_name;  -- Ola + Ewa, bez Kuby
select pg_temp.expect_error(format('select public.record_decision(%L, ''approve'')', '00000000-0000-4000-8000-000000000004'), 'NEXO_NOT_SUGGESTED');
select public.record_decision(:'EWA', 'approve') as match_after_ola;

-- Ewa
select set_config('request.jwt.claim.sub', :'EWA', false);
select public.record_decision(:'OLA', 'approve') is not null as match_created;
select id as mid from public.matches \gset
select public.set_match_rules(:'mid', 'szybko', true, true);
select pg_temp.expect_error(format('insert into public.messages (match_id, sender_id, body) values (%L, %L, ''hej'')', :'mid', :'EWA'), 'NEXO_RULES_PENDING');

select set_config('request.jwt.claim.sub', :'OLA', false);
select public.set_match_rules(:'mid', 'powoli', true, false) as status_after_both;
select tempo, photos, video from public.effective_match_rules;
insert into public.messages (match_id, sender_id, body) values (:'mid', :'OLA', 'Cześć! Też lubisz koty?');
select pg_temp.expect_error(format('insert into public.messages (match_id, sender_id, body) values (%L, %L, ''podszywam się'')', :'mid', :'EWA'), 'row-level security');
select jsonb_array_length(public.get_sparks()) as sparks, public.get_sparks()->0->'rules' as rules;

-- Ewa pisze obelgę → wiadomość ukryta, konto zawieszone, kolejka
select set_config('request.jwt.claim.sub', :'EWA', false);
insert into public.messages (match_id, sender_id, body) values (:'mid', :'EWA', 'ty K.U.R.W.O');
reset role;
select status from public.profiles where id = :'EWA';
select source, matched_terms, status from public.moderation_queue;
set role authenticated; select set_config('request.jwt.claim.sub', :'OLA', false);
select count(*) as visible_messages from public.messages;  -- 1 (ukryta nie jest widoczna)
select set_config('request.jwt.claim.sub', :'EWA', false);
select pg_temp.expect_error(format('insert into public.messages (match_id, sender_id, body) values (%L, %L, ''hej'')', :'mid', :'EWA'), 'NEXO_ACCOUNT_NOT_ACTIVE');
reset role;

-- Moderator przywraca konto
insert into public.moderators values (:'KUBA');
set role authenticated; select set_config('request.jwt.claim.sub', :'KUBA', false);
select public.moderation_resolve((select id from public.moderation_queue limit 1), 'cleared', 'test');
reset role;
select status from public.profiles where id = :'EWA';

-- Limit tempa „powoli” (15/dzień)
set role authenticated; select set_config('request.jwt.claim.sub', :'OLA', false);
insert into public.messages (match_id, sender_id, body) select :'mid', :'OLA', 'msg ' || g from generate_series(1, 14) g;
select pg_temp.expect_error(format('insert into public.messages (match_id, sender_id, body) values (%L, %L, ''16'')', :'mid', :'OLA'), 'NEXO_TEMPO_LIMIT');

-- Zgłoszenie: natychmiastowe zawieszenie zgłoszonej osoby, blokada, zamknięcie pary
select public.report_user(:'EWA', :'mid', 'nekanie', 'test');
reset role;
select status from public.profiles where id = :'EWA';
select status from public.matches;
select count(*) as open_items from public.moderation_queue where status = 'open';

-- Nowa osoba: pełna rejestracja
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000aa', 'nowa@nexo.test');
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000aa', false);
select pg_temp.expect_error('select public.submit_age_and_consents((current_date - interval ''17 years'')::date, ''v1'', ''v1'', true, true)', 'NEXO_UNDERAGE');
select pg_temp.expect_error('select public.submit_age_and_consents((current_date - interval ''36 years'')::date, ''v1'', ''v1'', true, true)', 'NEXO_TOO_OLD');
select pg_temp.expect_error('select public.submit_age_and_consents(''1998-01-01'', ''v1'', ''v1'', false, true)', 'NEXO_CONSENT_REQUIRED');
select pg_temp.expect_error('select public.save_profile(''Nowa'', '''', ''kobieta'', array[''kobieta''], 18::smallint, 35::smallint)', 'NEXO_CONSENT_REQUIRED');
select public.submit_age_and_consents('1998-01-01', 'v1', 'v1', true, true);
select pg_temp.expect_error('select public.save_profile(''Nowa'', '''', ''kot'', array[''kobieta''], 18::smallint, 35::smallint)', 'NEXO_INVALID_GENDER');
select pg_temp.expect_error('select public.save_profile(''Nowa'', '''', ''kobieta'', array[''kobieta''], 18::smallint, 40::smallint)', 'NEXO_INVALID_AGE_RANGE');
select public.save_profile('Nowa', 'Lubię góry', 'kobieta', array['kobieta','niebinarna'], 25::smallint, 35::smallint, 'Gdańsk');
select public.save_quiz(array[1,1,2,0,4,3,1,1,1,2]::smallint[], array['góry']);
select pg_temp.expect_error('select public.save_quiz(array[1,1,2]::smallint[], array[]::text[])', 'check constraint');
-- Bez treningu: „Jak to działa” od razu aktywuje konto.
select public.mark_how_it_works_seen();
do $$ begin
  if public.get_my_profile()->>'status' <> 'active' or public.get_my_profile()->>'onboarding_step' <> 'done' then
    raise exception 'konto po „Jak to działa” powinno być aktywne';
  end if;
end $$;
select public.complete_onboarding();
select get_my_profile()->>'status' as status, get_my_profile()->>'onboarding_step' as step, get_my_profile()->'seeking' as seeking, get_my_profile()->>'city' as city, get_my_profile()->>'training_count' as trained;
select public.withdraw_consent('special_category');
select get_my_profile()->>'status' as status_after_withdraw, get_my_profile() ? 'gender' as still_has_gender;
reset role;

-- Usunięcie konta kasuje wszystko kaskadowo
delete from auth.users where id = :'OLA';
select (select count(*) from public.profiles where id = :'OLA') + (select count(*) from public.messages where sender_id = :'OLA')
     + (select count(*) from public.sensitive_attributes where user_id = :'OLA') + (select count(*) from public.matches) as leftovers;
select public.nexo_join_spaced_letters(public.nexo_normalize_text('$p13rd4l4j k u r w a ZABIJĘ CIĘ')) as normalized;

-- Zgłoszenia problemów i nabór testerów
set role anon; select set_config('request.jwt.claim.sub', '', false);
select public.submit_feedback('blad', 'Nie dochodzi kod logowania', 'ktos@nexo.test', 'ios', '0.1.0');
select pg_temp.expect_error('select public.submit_feedback(''blad'', '' a '', null, null, null)', 'NEXO_FEEDBACK_EMPTY');
select public.signup_tester('Tester@Nexo.test', 'Ala', 'android', 'Pixel 8', 'Kraków', 'Chcę pomóc', true);
select public.signup_tester('tester@nexo.test', 'Ala 2', 'ios', null, null, null, true);
select pg_temp.expect_error('select public.signup_tester(''zly-adres'', null, ''ios'', null, null, null, true)', 'NEXO_INVALID_EMAIL');
select pg_temp.expect_error('select public.signup_tester(''a@b.pl'', null, ''ios'', null, null, null, false)', 'NEXO_CONSENT_REQUIRED');
select pg_temp.expect_error('select count(*) from public.feedback', 'permission denied');
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000aa', false);
select pg_temp.expect_error('select public.admin_moderation_list()', 'NEXO_NOT_MODERATOR');
select pg_temp.expect_error('select public.admin_set_tester_status(1, ''aktywny'', null)', 'NEXO_NOT_MODERATOR');
do $$ begin
  if (select count(*) from public.feedback) <> 0 or (select count(*) from public.tester_signups) <> 0 then
    raise exception 'zwykła osoba nie powinna widzieć zgłoszeń ani testerów';
  end if;
end $$;
select set_config('request.jwt.claim.sub', :'KUBA', false);
select public.is_moderator() as kuba_is_moderator;
do $$ begin
  if (select count(*) from public.tester_signups) <> 1 then raise exception 'zapis testera powinien być jeden (bez duplikatu)'; end if;
  if (select platform from public.tester_signups) <> 'android' then raise exception 'ponowny zapis nie może nadpisać danych'; end if;
  if (select count(*) from public.feedback) <> 1 then raise exception 'moderator powinien widzieć zgłoszenie'; end if;
  if jsonb_typeof(public.admin_moderation_list()) <> 'array' then raise exception 'lista moderacji powinna być tablicą'; end if;
end $$;
select public.admin_set_feedback_status((select id from public.feedback limit 1), 'w_toku', 'Sprawdzam');
select public.admin_set_tester_status((select id from public.tester_signups limit 1), 'zaproszony', null);
select pg_temp.expect_error('select public.admin_set_tester_status(1, ''cokolwiek'', null)', 'check constraint');
select status, admin_notes from public.feedback;
reset role;
