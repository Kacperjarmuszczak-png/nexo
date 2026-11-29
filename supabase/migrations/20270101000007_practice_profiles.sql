-- Nexo – nauka gustu bez końca: oprócz 45 bazowych profili przykładowych (t-…) także generowane warianty (g-…),
-- odtwarzane deterministycznie z id przez _shared/matching/training.ts (generatedProfile).
alter table public.training_swipes drop constraint training_swipes_profile_id_check;
alter table public.training_swipes add constraint training_swipes_profile_id_check
  check (profile_id ~ '^(t-[kmn][0-9]{2}|g-[kmn][0-9]{1,6})$');
