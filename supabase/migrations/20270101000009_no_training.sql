-- Bez treningu na profilach przykładowych: rejestracja kończy się po ekranie „Jak to działa”
-- (wiek i zgody, profil, quiz). Dopasowanie opiera się na quizie, zainteresowaniach i decyzjach
-- w Odkrywaj/Oczekujących. Tabela training_swipes zostaje (historia), ale nie jest wymagana.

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
  update public.profiles set status = 'active', onboarding_step = 'done'
  where id = uid and status in ('onboarding', 'paused');
end $$;

-- „Jak to działa” → od razu aktywne konto (dawniej: przejście do treningu).
create or replace function public.mark_how_it_works_seen() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.complete_onboarding();
end $$;

-- Konta zatrzymane na kroku treningu kończą rejestrację (spełniają już pozostałe warunki).
update public.profiles p set status = 'active', onboarding_step = 'done'
where p.onboarding_step = 'training' and p.status = 'onboarding'
  and exists (select 1 from public.quiz_responses q where q.user_id = p.id);
