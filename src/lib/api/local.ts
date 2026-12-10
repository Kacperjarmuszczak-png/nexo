/**
 * Funkcje rozmowy bez serwera (8.12.2026) – demo i profil podglądowy (Szymon): pytanie dnia, „Idę na randkę”,
 * reakcje i wiadomości głosowe. Stan na urządzeniu (localStorage, własny klucz), druga osoba „odpowiada” sama.
 */
import { PAIR_QUESTIONS, pairQuestionIndex, warsawDay } from '../../../shared/pairQuestions.ts';
import { seedFromString } from '../matching';
import type { DatePlan, Message, PairQuestionState } from './types';

const DATE_CHECK_MS = 3 * 3600e3;

interface Extras {
  answers: Record<string, { day: string; mine: number | null }>;
  dates: Record<string, { id: string; place: string; at: string }>;
}

function storage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function localExtras(key: string) {
  let x: Extras = { answers: {}, dates: {} };
  try {
    const raw = storage()?.getItem(key);
    if (raw) x = { ...x, ...JSON.parse(raw) };
  } catch {
    // zostaje pusty stan
  }
  const save = () => {
    try {
      storage()?.setItem(key, JSON.stringify(x));
    } catch {
      // brak miejsca – działa w pamięci
    }
  };

  /** Druga osoba w demo zawsze już odpowiedziała – tak od razu widać porównanie. */
  const theirAnswer = (matchId: string, day: string, index: number) => seedFromString(`${matchId}|${day}`) % PAIR_QUESTIONS[index].options.length;

  const pair = (matchId: string): PairQuestionState => {
    const day = warsawDay();
    const index = pairQuestionIndex(matchId, day);
    const a = x.answers[matchId];
    const mine = a && a.day === day ? a.mine : null;
    return { day, index, mine, theirs: mine !== null ? theirAnswer(matchId, day, index) : null, theyAnswered: true };
  };

  const date = (matchId: string): DatePlan | null => {
    const d = x.dates[matchId];
    if (!d) return null;
    const since = Date.now() - Date.parse(d.at);
    if (since > 7 * 864e5) return null;
    return { ...d, ask: since >= DATE_CHECK_MS };
  };

  return {
    pair,
    answerPair(matchId: string, answer: number): PairQuestionState {
      const cur = pair(matchId);
      if (cur.mine === null) {
        x.answers[matchId] = { day: cur.day, mine: answer };
        save();
      }
      return pair(matchId);
    },
    date,
    planDate(matchId: string, place: string, at: string): DatePlan | null {
      x.dates[matchId] = { id: `d${Date.now()}`, place, at };
      save();
      return date(matchId);
    },
    answerDate(id: string) {
      for (const [k, d] of Object.entries(x.dates)) if (d.id === id) delete x.dates[k];
      save();
    },
    reset() {
      x = { answers: {}, dates: {} };
      save();
    },
  };
}

/** Wyspa na żywo bez serwera: randka do 7 dni przed (albo pytanie „Jak poszło?” po) – jak `/api/na-zywo`. */
export function liveDate(plan: DatePlan | null): boolean {
  return !!plan && Date.parse(plan.at) - Date.now() <= 7 * 864e5;
}

/** Reakcja na wiadomość w liście (jedna na osobę; to samo emoji drugi raz albo null zdejmuje). */
export function withReaction(list: Message[], messageId: string, emoji: string | null): Message[] {
  return list.map((m) => {
    if (m.id !== messageId) return m;
    const others = (m.reactions ?? []).map((r) => (r.mine ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
    const had = (m.reactions ?? []).find((r) => r.mine)?.emoji;
    if (emoji === null || had === emoji) return { ...m, reactions: others };
    const hit = others.find((r) => r.emoji === emoji);
    return { ...m, reactions: hit ? others.map((r) => (r === hit ? { ...r, count: r.count + 1, mine: true } : r)) : [...others, { emoji, count: 1, mine: true }] };
  });
}

/** Nagranie jako data: URL – krótkie zostają po przeładowaniu w pamięci urządzenia. */
export function blobUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => resolve(URL.createObjectURL(blob));
    r.readAsDataURL(blob);
  });
}
