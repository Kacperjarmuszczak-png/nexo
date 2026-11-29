import type { DisplayDimension, MatchPerson, PreferenceModel, SparkResult } from './types.ts';
import { DISPLAY_DIMENSIONS } from './types.ts';
import { incompatibilityReason } from './compatibility.ts';
import { indicesOf, intersection, jaccard, toVector, weightedSimilarity } from './vector.ts';
import { LOOKS_WEIGHT, looksFit, type LookPrefs, type Looks } from './looks.ts';

export const ANSWER_WEIGHT = 0.85;
export const TAG_WEIGHT = 0.15;

export interface ScoredSide {
  model: PreferenceModel;
  vector: number[];
  tags: string[];
  looks?: Looks;
  lookPrefs?: LookPrefs;
}

/** Jak bardzo B pasuje do tego, czego szuka A (0..1). */
export function directionalScore(model: PreferenceModel, candidateVector: readonly number[], candidateTags: readonly string[]): number {
  const answers = weightedSimilarity(model.target, candidateVector, model.weights);
  const tagPool = model.likedTags.length > 0 ? model.likedTags : [];
  const tags = jaccard(tagPool, candidateTags);
  return ANSWER_WEIGHT * answers + TAG_WEIGHT * tags;
}

/** Podobieństwo odpowiedzi w wymiarach pokazywanych użytkownikom (w procentach). */
export function dimensionBreakdown(a: readonly number[], b: readonly number[]): Record<DisplayDimension, number> {
  const out = {} as Record<DisplayDimension, number>;
  for (const d of DISPLAY_DIMENSIONS) out[d] = Math.round(100 * weightedSimilarity(a, b, undefined, indicesOf(d)));
  return out;
}

/**
 * „Iskra” = średnia geometryczna dopasowania w obie strony. Wysoki wynik wymaga,
 * żeby A pasował(a) do B i B do A – jednostronne zauroczenie nie wystarczy.
 */
export function spark(a: ScoredSide, b: ScoredSide): SparkResult {
  // Gust (wygląd, styl życia) miesza się z wynikiem tylko wtedy, gdy jest co porównać.
  const withLooks = (base: number, fit: number | null) => (fit === null ? base : (1 - LOOKS_WEIGHT) * base + LOOKS_WEIGHT * fit);
  const lab = looksFit(a.lookPrefs, b.looks);
  const lba = looksFit(b.lookPrefs, a.looks);
  const ab = withLooks(directionalScore(a.model, b.vector, b.tags), lab.fit);
  const ba = withLooks(directionalScore(b.model, a.vector, a.tags), lba.fit);
  return {
    score: Math.round(100 * Math.sqrt(ab * ba)),
    breakdown: dimensionBreakdown(a.vector, b.vector),
    sharedTags: intersection(a.tags, b.tags),
    looksMatched: lab.matched,
  };
}

export interface RankedCandidate extends SparkResult {
  id: string;
}

export interface RankOptions {
  excluded?: ReadonlySet<string>;
  limit?: number;
  minScore?: number;
  /** „Teraz” do reguły karencji nowych kont (domyślnie bieżący czas). */
  now?: Date;
}

/** Filtry twarde → wynik iskry → sortowanie malejąco (remisy deterministycznie po id). */
export function rankCandidates(
  me: MatchPerson,
  myModel: PreferenceModel,
  pool: readonly { person: MatchPerson; model: PreferenceModel }[],
  opts: RankOptions = {},
): RankedCandidate[] {
  const meSide: ScoredSide = { model: myModel, vector: toVector(me.answers), tags: me.tags, looks: me.looks, lookPrefs: me.lookPrefs };
  const results: RankedCandidate[] = [];
  for (const { person, model } of pool) {
    if (incompatibilityReason(me, person, opts.excluded, opts.now) !== null) continue;
    const s = spark(meSide, { model, vector: toVector(person.answers), tags: person.tags, looks: person.looks, lookPrefs: person.lookPrefs });
    if (s.score >= (opts.minScore ?? 0)) results.push({ id: person.id, ...s });
  }
  results.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
  return opts.limit ? results.slice(0, opts.limit) : results;
}
