import type { Dimension } from './types.ts';
import { indicesOf, toVector } from './vector.ts';

/**
 * Mapa podobieństwa (10.12.2026): położenie osoby na 6 wymiarach quizu – im dalej od środka, tym bardziej cecha z `SHAPE_LABELS`.
 * Wartości zaokrąglone do ćwiartek (0, 0,25 … 1), żeby wykres nie zdradzał dokładnych odpowiedzi.
 */
export const SHAPE_DIMENSIONS: readonly Dimension[] = ['tempo', 'humor', 'rozmowa', 'granice', 'styl', 'wartosci'];
/** Opis „dalekiego” końca każdej osi (te same nazwy co w `describeType`, więc mają tłumaczenia). */
export const SHAPE_LABELS: Record<Dimension, string> = {
  tempo: 'Szybkie zaufanie', humor: 'Dystans do siebie', rozmowa: 'Szybkie wyjaśnianie',
  granice: 'Bliskość', styl: 'Spontaniczność', wartosci: 'Pasja',
};

export function dimensionShape(vector: readonly number[]): number[] {
  return SHAPE_DIMENSIONS.map((d) => {
    const idx = indicesOf(d);
    const v = idx.reduce((a, i) => a + (vector[i] ?? 0.5), 0) / idx.length;
    return Math.round(v * 4) / 4;
  });
}

/** Kształt z zapisanych odpowiedzi; null przy braku lub dawnych (nieprawidłowych) odpowiedziach. */
export function shapeFromAnswers(answers: unknown): number[] | null {
  try {
    return Array.isArray(answers) ? dimensionShape(toVector(answers as number[])) : null;
  } catch {
    return null;
  }
}
