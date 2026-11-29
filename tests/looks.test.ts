import { LOOK_TRAITS, cleanLookPrefs, cleanLooks, looksFit, neutralModel, spark, toVector } from '../shared/matching/index.ts';

describe('gust (wygląd i styl życia)', () => {
  test('jest co najmniej kilkanaście cech, każda z kilkoma odpowiedziami', () => {
    expect(LOOK_TRAITS.length).toBeGreaterThanOrEqual(12);
    expect(LOOK_TRAITS.map((t) => t.id)).toEqual(expect.arrayContaining(['oczy', 'zarost', 'wlosy', 'wzrost']));
    for (const t of LOOK_TRAITS) expect(t.options.length).toBeGreaterThanOrEqual(2);
  });
  test('czyszczenie: nieznane cechy i odpowiedzi znikają, „wszystko” = bez znaczenia', () => {
    expect(cleanLooks({ oczy: 'zielone', zarost: 'kot', x: 'y' })).toEqual({ oczy: 'zielone' });
    expect(cleanLookPrefs({ oczy: ['zielone', 'zielone', 'kot'], okulary: ['tak', 'nie'] })).toEqual({ oczy: ['zielone'] });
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
