import { OPTION_COUNT, QUIZ } from './quiz.ts';
import type { Dimension } from './types.ts';

export const QUESTION_COUNT = QUIZ.length;

export function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Zamienia indeksy odpowiedzi (0..4) na wektor w [0,1]. Rzuca błąd przy złych danych. */
export function toVector(answers: readonly number[]): number[] {
  if (answers.length !== QUESTION_COUNT) {
    throw new Error(`Oczekiwano ${QUESTION_COUNT} odpowiedzi, otrzymano ${answers.length}`);
  }
  return answers.map((a, i) => {
    if (!Number.isInteger(a) || a < 0 || a >= OPTION_COUNT) {
      throw new Error(`Nieprawidłowa odpowiedź na pytanie ${i + 1}: ${a}`);
    }
    return a / (OPTION_COUNT - 1);
  });
}

export function mean(vectors: readonly number[][]): number[] | null {
  if (vectors.length === 0) return null;
  const out = new Array(vectors[0].length).fill(0);
  for (const v of vectors) v.forEach((x, i) => (out[i] += x));
  return out.map((x) => x / vectors.length);
}

/** Podobieństwo 1 − średnia odległość na wskazanych pozycjach, z opcjonalnymi wagami. */
export function weightedSimilarity(a: readonly number[], b: readonly number[], weights?: readonly number[], indices?: readonly number[]): number {
  const idx = indices ?? a.map((_, i) => i);
  let num = 0;
  let den = 0;
  for (const i of idx) {
    const w = weights ? weights[i] : 1;
    num += w * (1 - Math.abs(a[i] - b[i]));
    den += w;
  }
  return den === 0 ? 0 : num / den;
}

export function indicesOf(dimension: Dimension): number[] {
  return QUIZ.map((q, i) => (q.dimension === dimension ? i : -1)).filter((i) => i >= 0);
}

export function jaccard(a: readonly string[], b: readonly string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (A.size === 0 && B.size === 0) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function intersection(a: readonly string[], b: readonly string[]): string[] {
  const B = new Set(b);
  return [...new Set(a)].filter((x) => B.has(x));
}
