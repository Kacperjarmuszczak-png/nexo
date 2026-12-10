// Pytania w profilu (10.12.2026): do PROFILE_PROMPTS_MAX krótkich odpowiedzi na karcie osoby – łatwo od nich zacząć rozmowę.
// Kolejność i numery są stałe (zapisujemy numer pytania); nowe pytania tylko na końcu. Tłumaczenia – słownik aplikacji (src/i18n/es).

export const PROFILE_PROMPTS = [
  'Idealna niedziela to…',
  'Nie przekonasz mnie do…',
  'Najlepiej odpoczywam, kiedy…',
  'Ostatnio cieszy mnie…',
  'Moja mała obsesja to…',
  'Zawsze mam przy sobie…',
  'Na pierwszą randkę najchętniej…',
  'Najlepsza rada w moim życiu…',
  'Śmieszy mnie…',
  'Chcę kiedyś…',
  'W weekend najczęściej…',
  'Doceniam u ludzi…',
] as const;

export const PROFILE_PROMPTS_MAX = 3;
export const PROFILE_PROMPT_LEN = 150;

export interface ProfilePrompt { q: number; a: string }

/** Najwyżej 3 odpowiedzi, każde pytanie raz, przycięty tekst, puste pomijane. */
export function cleanPrompts(input: unknown): ProfilePrompt[] {
  if (!Array.isArray(input)) return [];
  const out: ProfilePrompt[] = [];
  for (const x of input) {
    const q = Number((x as ProfilePrompt)?.q);
    const a = String((x as ProfilePrompt)?.a ?? '').replace(/\s+/g, ' ').trim().slice(0, PROFILE_PROMPT_LEN);
    if (!Number.isInteger(q) || q < 0 || q >= PROFILE_PROMPTS.length || !a || out.some((p) => p.q === q)) continue;
    out.push({ q, a });
    if (out.length >= PROFILE_PROMPTS_MAX) break;
  }
  return out;
}
