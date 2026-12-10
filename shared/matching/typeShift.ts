import { indicesOf } from './vector.ts';
import type { Dimension } from './types.ts';

/**
 * „Twój typ się zmienia” (10.12.2026): porównanie obecnego typu z zapisem z wcześniejszego miesiąca.
 * Zmiana wymiaru o co najmniej SHIFT_MIN daje zdanie „Coraz częściej wybierasz osoby…” (bez form zależnych od płci).
 */
export const SHIFT_MIN = 0.12;

export const TYPE_SHIFT_TEXTS: Record<Dimension, { up: string; down: string }> = {
  tempo: { up: 'Coraz częściej wybierasz osoby, które szybko ufają.', down: 'Coraz częściej wybierasz osoby, które z zaufaniem się nie spieszą.' },
  humor: { up: 'Coraz częściej wybierasz osoby z dystansem do siebie.', down: 'Coraz częściej wybierasz osoby, które podchodzą do życia poważniej.' },
  rozmowa: { up: 'Coraz częściej wybierasz osoby, które od razu wyjaśniają nieporozumienia.', down: 'Coraz częściej wybierasz osoby, które w sporze potrzebują czasu na ochłonięcie.' },
  granice: { up: 'Coraz częściej wybierasz osoby, które cenią bliskość.', down: 'Coraz częściej wybierasz osoby, które cenią niezależność.' },
  styl: { up: 'Coraz częściej wybierasz osoby spontaniczne.', down: 'Coraz częściej wybierasz osoby rozważne.' },
  wartosci: { up: 'Coraz częściej wybierasz osoby z pasją.', down: 'Coraz częściej wybierasz osoby spokojne.' },
};

export interface TypeShift {
  /** Zdania (po polsku – tłumaczy aplikacja). */
  lines: string[];
  /** Nowe zainteresowania w typie. */
  newTags: string[];
  /** Znajomość typu wtedy i teraz (0..1). */
  from: number;
  to: number;
}

const avg = (target: readonly number[], dim: Dimension) => {
  const idx = indicesOf(dim);
  return idx.reduce((a, i) => a + (target[i] ?? 0.5), 0) / idx.length;
};

export function typeShift(
  prev: { target: readonly number[]; likedTags: readonly string[]; confidence: number },
  cur: { target: readonly number[] | null; likedTags: readonly string[]; confidence: number },
): TypeShift | null {
  if (!cur.target || !prev.target.length) return null;
  const moves = (Object.keys(TYPE_SHIFT_TEXTS) as Dimension[])
    .map((d) => ({ d, delta: avg(cur.target!, d) - avg(prev.target, d) }))
    .filter((m) => Math.abs(m.delta) >= SHIFT_MIN)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3);
  const lines = moves.map((m) => TYPE_SHIFT_TEXTS[m.d][m.delta > 0 ? 'up' : 'down']);
  const newTags = cur.likedTags.filter((tag) => !prev.likedTags.includes(tag)).slice(0, 4);
  return { lines, newTags, from: prev.confidence, to: cur.confidence };
}
