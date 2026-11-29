import type { ConversationRules, MeetWhen, Tempo } from './types.ts';

const TEMPO_ORDER: Tempo[] = ['powoli', 'swobodnie', 'szybko'];
const MEET_ORDER: MeetWhen[] = ['bez_presji', 'po_rozmowie', 'szybko'];

/**
 * Limity wiadomości na dobę – zniesione 29.11.2026 (decyzja właściciela): tempo to już tylko wspólne ustalenie,
 * nie blokada. Zostawione jako null, żeby łatwo przywrócić.
 */
export const MESSAGE_LIMITS: Record<Tempo, number | null> = { powoli: null, swobodnie: null, szybko: null };

type BoolKey = 'photos' | 'video' | 'voice' | 'socials' | 'night' | 'exes' | 'heavyTopics';
export type RuleKey = 'tempo' | 'meet' | BoolKey;

/** Pytania o wspólne zasady (kolejność jak na ekranie). Odpowiedź „ostrożniejsza” jest pierwsza. */
export const RULE_QUESTIONS: readonly { key: RuleKey; title: string; options: readonly { value: string | boolean; label: string }[] }[] = [
  { key: 'tempo', title: 'Tempo', options: [{ value: 'powoli', label: 'Powoli' }, { value: 'swobodnie', label: 'Swobodnie' }, { value: 'szybko', label: 'Szybko' }] },
  { key: 'meet', title: 'Spotkanie na żywo', options: [{ value: 'bez_presji', label: 'Bez presji' }, { value: 'po_rozmowie', label: 'Po kilku rozmowach' }, { value: 'szybko', label: 'Jak najszybciej' }] },
  { key: 'photos', title: 'Zdjęcia', options: [{ value: false, label: 'Bez zdjęć na start' }, { value: true, label: 'Zdjęcia od razu' }] },
  { key: 'video', title: 'Wideo', options: [{ value: false, label: 'Wideo później' }, { value: true, label: 'Wideo od razu' }] },
  { key: 'voice', title: 'Głosówki', options: [{ value: false, label: 'Tylko tekst' }, { value: true, label: 'Głosówki OK' }] },
  { key: 'socials', title: 'Instagram i inne profile', options: [{ value: false, label: 'Na razie nie' }, { value: true, label: 'Możemy się wymienić' }] },
  { key: 'night', title: 'Pisanie w nocy', options: [{ value: false, label: 'Nie po 22:00' }, { value: true, label: 'O każdej porze' }] },
  { key: 'exes', title: 'Rozmowy o byłych', options: [{ value: false, label: 'Wolę nie' }, { value: true, label: 'Mogą być' }] },
  { key: 'heavyTopics', title: 'Polityka i religia', options: [{ value: false, label: 'Omijamy' }, { value: true, label: 'Można rozmawiać' }] },
];

export const DEFAULT_RULES: Required<ConversationRules> = {
  tempo: 'powoli', meet: 'bez_presji', photos: false, video: false, voice: false, socials: false, night: false, exes: false, heavyTopics: false,
};

/** Uzupełnia brakujące pola (starsze zapisy) ostrożniejszą odpowiedzią. */
export function normalizeRules(r: Partial<ConversationRules> | null | undefined): Required<ConversationRules> {
  return { ...DEFAULT_RULES, ...Object.fromEntries(Object.entries(r ?? {}).filter(([, v]) => v !== undefined && v !== null)) } as Required<ConversationRules>;
}

/** Obowiązują zasady bardziej ostrożnej osoby: wolniejsze tempo i spotkanie, reszta tylko gdy obie strony chcą. */
export function mergeRules(a: ConversationRules, b: ConversationRules): Required<ConversationRules> {
  const x = normalizeRules(a), y = normalizeRules(b);
  return {
    tempo: TEMPO_ORDER[Math.min(TEMPO_ORDER.indexOf(x.tempo), TEMPO_ORDER.indexOf(y.tempo))],
    meet: MEET_ORDER[Math.min(MEET_ORDER.indexOf(x.meet), MEET_ORDER.indexOf(y.meet))],
    photos: x.photos && y.photos, video: x.video && y.video, voice: x.voice && y.voice, socials: x.socials && y.socials,
    night: x.night && y.night, exes: x.exes && y.exes, heavyTopics: x.heavyTopics && y.heavyTopics,
  };
}

/** Etykieta wybranej odpowiedzi (np. „Głosówki OK”). */
export function ruleLabel(key: RuleKey, rules: ConversationRules): string {
  const q = RULE_QUESTIONS.find((x) => x.key === key)!;
  const v = normalizeRules(rules)[key];
  return q.options.find((o) => o.value === v)?.label ?? String(v);
}

/** Bez limitu wiadomości (zostawione dla zgodności, gdyby limity wróciły). */
export function canSendMessage(rules: ConversationRules, sentToday: number): boolean {
  const limit = MESSAGE_LIMITS[rules.tempo];
  return limit === null || sentToday < limit;
}
