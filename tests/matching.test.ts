import {
  FULL_CONFIDENCE_SAMPLES,
  TRAINING_PROFILES,
  TRAINING_ROUND_SIZE,
  directionalScore,
  learnPreferences,
  neutralModel,
  pickTrainingSet,
  rankCandidates,
  spark,
  toVector,
  type LearningSignal,
  type MatchPerson,
} from '../shared/matching/index.ts';
import { G, person } from './helpers';

const calm = [0, 0, 1, 0, 3, 3, 1, 0, 0, 0];
const wild = [4, 4, 4, 4, 0, 0, 4, 4, 4, 4];
// Środek skali; pytanie 10 ma 8 odpowiedzi – „Równowaga” (indeks 4) to jego środek.
const mid = [2, 2, 2, 2, 2, 2, 2, 2, 2, 4];

describe('wektory odpowiedzi', () => {
  test('normalizacja do [0,1]', () => {
    expect(toVector([0, 1, 2, 3, 4, 0, 1, 2, 3, 7])).toEqual([0, 0.25, 0.5, 0.75, 1, 0, 0.25, 0.5, 0.75, 1]);
    // pytanie 10 ma 8 odpowiedzi – skala liczona osobno
    expect(toVector([0, 0, 0, 0, 0, 0, 0, 0, 0, 4])[9]).toBeCloseTo(4 / 7);
  });
  test('walidacja długości i zakresu', () => {
    expect(() => toVector([1, 2])).toThrow();
    expect(() => toVector([0, 0, 0, 0, 0, 0, 0, 0, 5, 0])).toThrow();
    expect(() => toVector([0, 0, 0, 0, 0, 0, 0, 0, 0, 8])).toThrow();
    expect(() => toVector([0, 0, 0, 0, 0, 0, 0, 0, 0, 1.5])).toThrow();
  });
});

describe('uczenie z przesunięć', () => {
  const self = toVector(mid);
  const likeCalm: LearningSignal[] = [
    ...Array.from({ length: 8 }, () => ({ vector: toVector(calm), tags: ['książki', 'koty'], liked: true })),
    ...Array.from({ length: 7 }, () => ({ vector: toVector(wild), tags: ['taniec'], liked: false })),
  ];

  test('bez polubień model jest neutralny (szukamy podobnych do siebie)', () => {
    const m = learnPreferences(self, [{ vector: toVector(wild), tags: [], liked: false }]);
    expect(m.target).toEqual(self);
    expect(m.weights.every((w) => w === 1)).toBe(true);
  });

  test('cel przesuwa się w stronę osób „mój typ”', () => {
    const m = learnPreferences(self, likeCalm);
    const calmV = toVector(calm);
    m.target.forEach((t, i) => {
      expect(t).toBeCloseTo(0.5 * self[i] + 0.5 * calmV[i]);
    });
  });

  test('pytania różnicujące wybory dostają większą wagę', () => {
    const m = learnPreferences(self, likeCalm);
    // pytanie 1: calm=0, wild=1 → duża różnica; pytanie 5: calm=0.75, wild=0 → mniejsza
    expect(m.weights[0]).toBeCloseTo(1.5);
    expect(m.weights[4]).toBeCloseTo(1.25);
    m.weights.forEach((w) => {
      expect(w).toBeGreaterThanOrEqual(0.5);
      expect(w).toBeLessThanOrEqual(1.5);
    });
  });

  test('tagi z polubionych profili, bez tagów z odrzuconych', () => {
    const m = learnPreferences(self, likeCalm);
    expect(m.likedTags).toEqual(['koty', 'książki']);
  });

  test('po przesunięciach spokojny kandydat wygrywa z imprezowym', () => {
    const m = learnPreferences(self, likeCalm);
    expect(directionalScore(m, toVector(calm), ['książki'])).toBeGreaterThan(directionalScore(m, toVector(wild), ['taniec']));
  });

  test('postęp poznawania typu rośnie z liczbą sygnałów i jest w [0,1]', () => {
    const few = learnPreferences(self, likeCalm.slice(0, 4));
    const all = learnPreferences(self, likeCalm);
    const many = learnPreferences(self, Array.from({ length: FULL_CONFIDENCE_SAMPLES * 2 }, (_, i) => likeCalm[i % likeCalm.length]));
    expect(few.confidence).toBeLessThan(all.confidence);
    expect(all.confidence).toBeLessThan(many.confidence);
    expect(many.confidence).toBeLessThanOrEqual(1);
    expect(neutralModel(self).confidence).toBe(0);
  });
});

describe('iskra', () => {
  const side = (answers: number[], tags: string[] = []) => ({ model: neutralModel(toVector(answers)), vector: toVector(answers), tags });

  test('identyczne osoby bez tagów: 85% (część za tagi wymaga wspólnych zainteresowań)', () => {
    expect(spark(side(mid), side(mid)).score).toBe(85);
  });

  test('przeciwieństwa mają niską iskrę', () => {
    expect(spark(side(calm), side(wild)).score).toBeLessThan(30);
  });

  test('wynik jest symetryczny i w zakresie 0..100', () => {
    const a = side(calm, ['koty']);
    const b = side(mid, ['koty', 'kino']);
    const ab = spark(a, b);
    expect(ab.score).toBe(spark(b, a).score);
    expect(ab.score).toBeGreaterThanOrEqual(0);
    expect(ab.score).toBeLessThanOrEqual(100);
  });

  test('jednostronne dopasowanie nie wystarcza (średnia geometryczna)', () => {
    const picky = { ...side(mid), model: { ...neutralModel(toVector(wild)), likedTags: [] } };
    const other = side(mid);
    const oneWay = spark(picky, other).score;
    expect(oneWay).toBeLessThan(spark(side(mid), side(mid)).score);
  });

  test('rozbicie na tempo, humor, rozmowę, granice i wspólne tagi', () => {
    const r = spark(side(calm, ['koty', 'książki']), side(calm, ['książki', 'góry']));
    expect(r.breakdown).toEqual({ tempo: 100, humor: 100, rozmowa: 100, granice: 100 });
    expect(r.sharedTags).toEqual(['książki']);
  });
});

describe('ranking kandydatów', () => {
  const me = person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: calm, tags: ['koty'] });
  const meModel = neutralModel(toVector(calm));
  const entry = (p: MatchPerson) => ({ person: p, model: neutralModel(toVector(p.answers)) });

  test('filtruje niezgodnych i sortuje malejąco', () => {
    const close = person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: calm, tags: ['koty'] });
    const far = person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: wild });
    const straight = person({ gender: 'mezczyzna', seeking: G('kobieta'), answers: calm });
    const woman = person({ gender: 'kobieta', seeking: G('mezczyzna'), answers: calm });
    const suspended = person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: calm, status: 'suspended' });
    const ranked = rankCandidates(me, meModel, [far, straight, woman, suspended, close].map(entry));
    expect(ranked.map((r) => r.id)).toEqual([close.id, far.id]);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });

  test('limit, próg i wykluczenia', () => {
    const pool = Array.from({ length: 10 }, () => person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: calm }));
    expect(rankCandidates(me, meModel, pool.map(entry), { limit: 5 })).toHaveLength(5);
    expect(rankCandidates(me, meModel, pool.map(entry), { minScore: 101 })).toHaveLength(0);
    const excluded = new Set(pool.slice(0, 3).map((p) => p.id));
    expect(rankCandidates(me, meModel, pool.map(entry), { excluded })).toHaveLength(7);
  });

  test('deterministyczna kolejność przy remisach', () => {
    const pool = Array.from({ length: 4 }, () => person({ gender: 'mezczyzna', seeking: G('mezczyzna'), answers: calm }));
    const ids = rankCandidates(me, meModel, [...pool].reverse().map(entry)).map((r) => r.id);
    expect(ids).toEqual([...ids].sort());
  });
});

describe('zestaw treningowy', () => {
  test('15 profili wyłącznie spośród szukanych płci', () => {
    const set = pickTrainingSet(['kobieta'], 1);
    expect(set).toHaveLength(TRAINING_ROUND_SIZE);
    expect(set.every((p) => p.gender === 'kobieta')).toBe(true);
    expect(new Set(set.map((p) => p.id)).size).toBe(TRAINING_ROUND_SIZE);
  });
  test('osoba bi dostaje profile obu płci po równo (±1)', () => {
    const set = pickTrainingSet(['kobieta', 'mezczyzna'], 42);
    const k = set.filter((p) => p.gender === 'kobieta').length;
    expect(Math.abs(k - (TRAINING_ROUND_SIZE - k))).toBeLessThanOrEqual(1);
  });
  test('„inna” korzysta z puli niebinarnej; powtarzalność dla ziarna', () => {
    expect(pickTrainingSet(['inna'], 7).every((p) => p.gender === 'niebinarna')).toBe(true);
    expect(pickTrainingSet(['kobieta'], 7).map((p) => p.id)).toEqual(pickTrainingSet(['kobieta'], 7).map((p) => p.id));
  });
  test('wszystkie profile treningowe mają poprawne odpowiedzi', () => {
    for (const p of TRAINING_PROFILES) expect(() => toVector(p.answers)).not.toThrow();
  });
});

describe('opis typu (chipy w menu)', () => {
  const { describeType } = require('../shared/matching/index.ts');
  test('rozważny, ostrożnie ufający typ + lubiane tagi', () => {
    const t = describeType({ target: toVector([0, 0, 2, 2, 2, 2, 2, 2, 0, 1]), likedTags: ['spacery', 'góry'] });
    expect(t).toEqual(['Rozwaga', 'Ostrożne zaufanie', 'Spokój', 'Spacery']);
  });
  test('neutralny wektor daje tylko tagi, max 4 pozycje', () => {
    expect(describeType({ target: toVector(mid), likedTags: [] })).toEqual([]);
    expect(describeType({ target: toVector(mid), likedTags: ['a', 'b', 'c', 'd', 'e'] })).toHaveLength(4);
  });
});

describe('kolejne rundy treningu', () => {
  test('pomija profile już ocenione', () => {
    const first = pickTrainingSet(['kobieta', 'mezczyzna'], 3);
    const second = pickTrainingSet(['kobieta', 'mezczyzna'], 4, TRAINING_ROUND_SIZE, new Set(first.map((p) => p.id)));
    expect(second.length).toBe(TRAINING_ROUND_SIZE);
    expect(second.some((p) => first.some((f) => f.id === p.id))).toBe(false);
  });
});

describe('ranking a karencja nowych kont', () => {
  test('na czas testów karencja wyłączona: świeże konto jest w rankingu od razu', () => {
    const now = new Date('2027-04-01T12:00:00Z');
    const me = person({ gender: 'kobieta', seeking: G('kobieta'), answers: mid });
    const old = person({ gender: 'kobieta', seeking: G('kobieta'), answers: mid, createdAt: '2027-04-01T10:00:00Z' });
    const fresh = person({ gender: 'kobieta', seeking: G('kobieta'), answers: mid, createdAt: '2027-04-01T11:30:00Z' });
    const pool = [old, fresh].map((p) => ({ person: p, model: neutralModel(toVector(p.answers)) }));
    expect(rankCandidates(me, neutralModel(toVector(mid)), pool, { now }).map((r) => r.id).sort()).toEqual([old.id, fresh.id].sort());
  });
});

describe('profile przykładowe bez końca', () => {
  const { generatedProfile, nextPracticeProfiles, trainingProfileById } = require('../shared/matching/index.ts');

  test('wygenerowany profil jest powtarzalny i odtwarzalny z samego id', () => {
    const p = generatedProfile('kobieta', 7);
    expect(p.id).toBe('g-k7');
    expect(generatedProfile('kobieta', 7)).toEqual(p);
    expect(trainingProfileById('g-k7')).toEqual(p);
    expect(() => toVector(p.answers)).not.toThrow();
    expect(p.age).toBeGreaterThanOrEqual(20);
  });

  test('po wyczerpaniu bazowych profili dalej podsuwa nowe – bez powtórek i tylko szukanej płci', () => {
    const seen = new Set<string>();
    for (let round = 0; round < 5; round++) {
      const batch = nextPracticeProfiles(['mezczyzna'], seen, 15, round);
      expect(batch).toHaveLength(15);
      for (const p of batch) {
        expect(p.gender).toBe('mezczyzna');
        expect(seen.has(p.id)).toBe(false);
        seen.add(p.id);
      }
    }
    expect(seen.size).toBe(75);
  });
});
