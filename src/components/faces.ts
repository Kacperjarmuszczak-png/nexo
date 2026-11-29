import { seedFromString, trainingProfileById, TRAINING_PROFILES } from '../lib/matching';

/**
 * Fotorealistyczne twarze wygenerowane przez AI (StyleGAN, thispersondoesnotexist.com) – osoby,
 * które NIE istnieją. Używane wyłącznie przy fikcyjnych profilach przykładowych i zawsze z etykietą
 * „Zdjęcie poglądowe · AI”. Prawdziwe konta bez zdjęcia nadal dostają rysowany portret.
 * Pasma wieku: y ≤ 28, m 29–37, o ≥ 38.
 */
const FACES: Record<string, number[]> = {
  'k-y': [
    require('../../assets/faces/k-y01.jpg'),
    require('../../assets/faces/k-y02.jpg'),
    require('../../assets/faces/k-y03.jpg'),
    require('../../assets/faces/k-y04.jpg'),
    require('../../assets/faces/k-y05.jpg'),
    require('../../assets/faces/k-y06.jpg'),
    require('../../assets/faces/k-y07.jpg'),
    require('../../assets/faces/k-y08.jpg'),
    require('../../assets/faces/k-y09.jpg'),
    require('../../assets/faces/k-y10.jpg'),
    require('../../assets/faces/k-y11.jpg'),
    require('../../assets/faces/k-y12.jpg'),
  ],
  'k-m': [
    require('../../assets/faces/k-m01.jpg'),
    require('../../assets/faces/k-m02.jpg'),
    require('../../assets/faces/k-m03.jpg'),
    require('../../assets/faces/k-m04.jpg'),
    require('../../assets/faces/k-m05.jpg'),
    require('../../assets/faces/k-m06.jpg'),
    require('../../assets/faces/k-m07.jpg'),
    require('../../assets/faces/k-m08.jpg'),
    require('../../assets/faces/k-m09.jpg'),
    require('../../assets/faces/k-m10.jpg'),
  ],
  'k-o': [
    require('../../assets/faces/k-o01.jpg'),
    require('../../assets/faces/k-o02.jpg'),
    require('../../assets/faces/k-o03.jpg'),
    require('../../assets/faces/k-o04.jpg'),
    require('../../assets/faces/k-o05.jpg'),
    require('../../assets/faces/k-o06.jpg'),
    require('../../assets/faces/k-o07.jpg'),
    require('../../assets/faces/k-o08.jpg'),
  ],
  'm-y': [
    require('../../assets/faces/m-y01.jpg'),
    require('../../assets/faces/m-y02.jpg'),
    require('../../assets/faces/m-y03.jpg'),
    require('../../assets/faces/m-y04.jpg'),
    require('../../assets/faces/m-y05.jpg'),
    require('../../assets/faces/m-y06.jpg'),
    require('../../assets/faces/m-y07.jpg'),
  ],
  'm-m': [
    require('../../assets/faces/m-m01.jpg'),
    require('../../assets/faces/m-m02.jpg'),
    require('../../assets/faces/m-m03.jpg'),
    require('../../assets/faces/m-m04.jpg'),
    require('../../assets/faces/m-m05.jpg'),
    require('../../assets/faces/m-m06.jpg'),
    require('../../assets/faces/m-m07.jpg'),
    require('../../assets/faces/m-m08.jpg'),
    require('../../assets/faces/m-m09.jpg'),
    require('../../assets/faces/m-m10.jpg'),
    require('../../assets/faces/m-m11.jpg'),
    require('../../assets/faces/m-m12.jpg'),
  ],
  'm-o': [
    require('../../assets/faces/m-o01.jpg'),
    require('../../assets/faces/m-o02.jpg'),
    require('../../assets/faces/m-o03.jpg'),
    require('../../assets/faces/m-o04.jpg'),
    require('../../assets/faces/m-o05.jpg'),
    require('../../assets/faces/m-o06.jpg'),
    require('../../assets/faces/m-o07.jpg'),
    require('../../assets/faces/m-o08.jpg'),
    require('../../assets/faces/m-o09.jpg'),
    require('../../assets/faces/m-o10.jpg'),
  ],
  'n-y': [
    require('../../assets/faces/n-y01.jpg'),
    require('../../assets/faces/n-y02.jpg'),
    require('../../assets/faces/n-y03.jpg'),
    require('../../assets/faces/n-y04.jpg'),
  ],
  'n-m': [
    require('../../assets/faces/n-m01.jpg'),
    require('../../assets/faces/n-m02.jpg'),
    require('../../assets/faces/n-m03.jpg'),
    require('../../assets/faces/n-m04.jpg'),
    require('../../assets/faces/n-m05.jpg'),
    require('../../assets/faces/n-m06.jpg'),
    require('../../assets/faces/n-m07.jpg'),
    require('../../assets/faces/n-m08.jpg'),
  ],
  'n-o': [
    require('../../assets/faces/n-o01.jpg'),
    require('../../assets/faces/n-o02.jpg'),
  ],
};

type Letter = 'k' | 'm' | 'n';
const LETTER: Record<string, Letter> = { kobieta: 'k', mezczyzna: 'm', niebinarna: 'n' };

function band(age: number): 'y' | 'm' | 'o' {
  return age <= 28 ? 'y' : age <= 37 ? 'm' : 'o';
}

/** Pasmo z listą twarzy; gdy dla wieku brak twarzy, bierzemy najbliższe pasmo. */
function pool(letter: Letter, age: number): number[] {
  const order = { y: ['y', 'm', 'o'], m: ['m', 'y', 'o'], o: ['o', 'm', 'y'] }[band(age)];
  for (const b of order) {
    const list = FACES[`${letter}-${b}`];
    if (list?.length) return list;
  }
  return [];
}

/** Bazowe profile (t-k01…) dostają różne twarze: kolejne w swoim paśmie wieku (stała kolejność po id). */
function baseSlot(id: string, letter: Letter, age: number): number {
  return TRAINING_PROFILES.filter((q) => LETTER[q.gender] === letter && band(q.age) === band(age)).findIndex((q) => q.id === id);
}

/** Twarz AI dla profilu przykładowego (id t-…, g-…, demo-t-…), albo null dla prawdziwych kont. */
export function aiFaceFor(seed: string | undefined): number | null {
  if (!seed) return null;
  const id = seed.replace(/^demo-/, '');
  if (!/^(?:t|g)-[kmn]\d/.test(id)) return null;
  const p = trainingProfileById(id);
  const letter = p ? LETTER[p.gender] : undefined;
  if (!p || !letter) return null;
  const list = pool(letter, p.age);
  if (list.length === 0) return null;
  if (id.startsWith('t-')) return list[Math.max(0, baseSlot(id, letter, p.age)) % list.length];
  return list[seedFromString(id) % list.length];
}
