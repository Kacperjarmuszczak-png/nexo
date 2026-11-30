import { LOOK_TRAITS, cleanLookPrefs, cleanLooks, looksFit, neutralModel, spark, toVector } from '../shared/matching/index.ts';

describe('gust (wygląd i styl życia)', () => {
  test('jest co najmniej kilkanaście cech, każda z kilkoma odpowiedziami', () => {
    expect(LOOK_TRAITS.length).toBeGreaterThanOrEqual(12);
    expect(LOOK_TRAITS.map((t) => t.id)).toEqual(expect.arrayContaining(['oczy', 'zarost', 'wlosy', 'wzrost']));
    for (const t of LOOK_TRAITS) expect(t.options.length).toBeGreaterThanOrEqual(2);
  });
  test('czyszczenie: nieznane cechy i odpowiedzi znikają, „wszystko” (bez znaczenia) zostaje zapisane', () => {
    expect(cleanLooks({ oczy: 'zielone', zarost: 'kot', x: 'y' })).toEqual({ oczy: 'zielone' });
    expect(cleanLookPrefs({ oczy: ['zielone', 'zielone', 'kot'], okulary: ['tak', 'nie'] })).toEqual({ oczy: ['zielone'], okulary: ['tak', 'nie'] });
  });
  test('dopasowanie liczy tylko cechy z gustem i podane przez drugą osobę', () => {
    expect(looksFit({ oczy: ['zielone'], zarost: ['broda'], wzrost: ['wysoki'] }, { oczy: 'zielone', zarost: 'brak' })).toEqual({ fit: 0.5, matched: ['Oczy'] });
    expect(looksFit({}, { oczy: 'zielone' })).toEqual({ fit: null, matched: [] });
  });
  test('gust podnosi wynik iskry, gdy się zgadza, i obniża, gdy nie', () => {
    const v = toVector([2, 2, 2, 2, 2, 2, 2, 2, 2, 2]);
    const side = (looks = {}, lookPrefs = {}) => ({ model: neutralModel(v), vector: v, tags: [], looks, lookPrefs });
    const base = spark(side(), side()).score;
    const fits = spark(side({}, { oczy: ['zielone'] }), side({ oczy: 'zielone' }));
    const misses = spark(side({}, { oczy: ['zielone'] }), side({ oczy: 'brazowe' }));
    expect(fits.looksMatched).toEqual(['Oczy']);
    expect(fits.score).toBeGreaterThanOrEqual(misses.score);
    expect(misses.score).toBeLessThan(base);
  });
});

describe('gust w znajomości typu', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { combinedConfidence, tasteCompleteness, LOOK_TRAITS: T, TASTE_CONFIDENCE_MAX: MAX } = require('../shared/matching/index.ts');
  test('pusty gust nic nie dodaje, pełny daje maksimum, decyzje dopełniają', () => {
    expect(tasteCompleteness({}, {})).toBe(0);
    const own = Object.fromEntries(T.map((t: { id: string; options: { id: string }[] }) => [t.id, t.options[0].id]));
    const likes = Object.fromEntries(T.map((t: { id: string; options: { id: string }[] }) => [t.id, [t.options[0].id]]));
    expect(tasteCompleteness(own, likes)).toBe(1);
    expect(combinedConfidence(0, own, likes)).toBe(MAX);
    expect(combinedConfidence(0.5, {}, {})).toBe(0.5);
    expect(combinedConfidence(0.5, own, likes)).toBeGreaterThan(0.5);
    expect(combinedConfidence(1, own, likes)).toBe(1);
    // gust nigdy nie obniża wyniku
    expect(combinedConfidence(0.3, { oczy: 'zielone' }, {})).toBeGreaterThanOrEqual(0.3);
  });
});

describe('„Bez znaczenia” w guście', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { cleanLookPrefs, looksFit, tasteCompleteness, LOOK_TRAITS: T } = require('../shared/matching/index.ts');
  test('wszystkie odpowiedzi zapisują się (liczą do wypełnienia), ale nie zmieniają dopasowania', () => {
    const all = T[0].options.map((o: { id: string }) => o.id);
    const prefs = cleanLookPrefs({ [T[0].id]: all });
    expect(prefs[T[0].id]).toEqual(all);
    expect(tasteCompleteness({}, prefs)).toBeGreaterThan(0);
    expect(looksFit(prefs, { [T[0].id]: all[0] }).fit).toBeNull();
  });
});
