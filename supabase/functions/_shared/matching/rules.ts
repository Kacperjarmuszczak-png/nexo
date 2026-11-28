import type { ConversationRules, Tempo } from './types.ts';

const TEMPO_ORDER: Tempo[] = ['powoli', 'swobodnie', 'szybko'];

/** Limit wiadomości na osobę na dobę dla danego tempa (null = bez limitu). Musi zgadzać się z SQL. */
export const MESSAGE_LIMITS: Record<Tempo, number | null> = { powoli: 15, swobodnie: 60, szybko: null };

/** Obowiązują zasady bardziej ostrożnej osoby: wolniejsze tempo, zdjęcia/wideo tylko gdy obie strony chcą. */
export function mergeRules(a: ConversationRules, b: ConversationRules): ConversationRules {
  const tempo = TEMPO_ORDER[Math.min(TEMPO_ORDER.indexOf(a.tempo), TEMPO_ORDER.indexOf(b.tempo))];
  return { tempo, photos: a.photos && b.photos, video: a.video && b.video };
}

export function canSendMessage(rules: ConversationRules, sentToday: number): boolean {
  const limit = MESSAGE_LIMITS[rules.tempo];
  return limit === null || sentToday < limit;
}
