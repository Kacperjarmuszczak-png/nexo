import type { PreferenceModel } from './types.ts';
import { indicesOf } from './vector.ts';

/**
 * Krótki, ludzki opis „Twojego typu” (chipy w menu): z wyuczonego wektora celu
 * i tagów lubianych w treningu. Opisuje to, kogo szukasz – nikogo nie ocenia.
 */
export function describeType(model: Pick<PreferenceModel, 'target' | 'likedTags'>, max = 4): string[] {
  const avg = (dim: Parameters<typeof indicesOf>[0]) => {
    const idx = indicesOf(dim);
    return idx.reduce((a, i) => a + (model.target[i] ?? 0.5), 0) / idx.length;
  };
  const traits: { label: string; strength: number }[] = [];
  const add = (v: number, low: string, high: string) => {
    if (v <= 0.38) traits.push({ label: low, strength: 0.5 - v });
    else if (v >= 0.62) traits.push({ label: high, strength: v - 0.5 });
  };
  add(avg('styl'), 'Spokojny', 'Aktywny');
  add(avg('tempo'), 'Powoli', 'Bez czekania');
  add(avg('humor'), 'Subtelny humor', 'Dużo śmiechu');
  add(avg('rozmowa'), 'Konkretnie', 'Długie rozmowy');
  add(avg('granice'), 'Własna przestrzeń', 'Szczerość');
  add(avg('wartosci'), 'Stabilność', 'Przygoda');
  const out = traits.sort((a, b) => b.strength - a.strength).map((t) => t.label);
  for (const tag of model.likedTags) {
    const label = tag.charAt(0).toUpperCase() + tag.slice(1);
    if (!out.includes(label)) out.push(label);
  }
  return out.slice(0, max);
}
