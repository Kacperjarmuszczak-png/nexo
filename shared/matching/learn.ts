import type { LearningSignal, PreferenceModel } from './types.ts';
import { clamp01, mean } from './vector.ts';

/** Po tylu sygnałach Nexo uznaje typ za „poznany” (przy pełnej spójności). */
export const FULL_CONFIDENCE_SAMPLES = 40;
const SELF_WEIGHT = 0.5;
const MAX_LIKED_TAGS = 8;

/** Model neutralny: szukamy osób podobnych do siebie, wszystkie pytania równie ważne. */
export function neutralModel(self: readonly number[]): PreferenceModel {
  return { target: [...self], weights: self.map(() => 1), likedTags: [], confidence: 0, samples: 0 };
}

/**
 * Uczy się typu użytkownika z przesunięć i decyzji.
 * - cel = 0.5·(ja) + 0.5·(średnia osób „mój typ”)
 * - waga pytania = 0.5 + |średnia „mój typ” − średnia „nie mój typ”| (pytania różnicujące liczą się mocniej)
 * - tagi: te, które częściej pojawiały się u osób „mój typ” niż „nie mój typ”
 */
export function learnPreferences(self: readonly number[], signals: readonly LearningSignal[]): PreferenceModel {
  const liked = signals.filter((s) => s.liked);
  const disliked = signals.filter((s) => !s.liked);
  if (liked.length === 0) {
    return { ...neutralModel(self), samples: signals.length, confidence: confidenceFrom(signals.length, 0) };
  }
  const meanLiked = mean(liked.map((s) => s.vector))!;
  const meanDisliked = mean(disliked.map((s) => s.vector));

  const diffs = meanLiked.map((x, i) => (meanDisliked ? Math.abs(x - meanDisliked[i]) : 0));
  const weights = diffs.map((d) => 0.5 + d);
  const target = self.map((x, i) => clamp01(SELF_WEIGHT * x + (1 - SELF_WEIGHT) * meanLiked[i]));

  const tagScore = new Map<string, number>();
  for (const s of liked) for (const t of s.tags) tagScore.set(t, (tagScore.get(t) ?? 0) + 1);
  for (const s of disliked) for (const t of s.tags) tagScore.set(t, (tagScore.get(t) ?? 0) - 1);
  const likedTags = [...tagScore.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_LIKED_TAGS)
    .map(([t]) => t);

  const consistency = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  return { target, weights, likedTags, samples: signals.length, confidence: confidenceFrom(signals.length, consistency) };
}

/**
 * Postęp poznawania typu (0..1): rośnie z liczbą sygnałów, a spójne wybory
 * (wyraźna różnica między „mój typ” i „nie mój typ”) przyspieszają naukę.
 */
export function confidenceFrom(samples: number, consistency: number): number {
  const volume = Math.min(1, samples / FULL_CONFIDENCE_SAMPLES);
  const clarity = 0.6 + 0.4 * clamp01(consistency * 2.5);
  return Math.round(volume * clarity * 100) / 100;
}
