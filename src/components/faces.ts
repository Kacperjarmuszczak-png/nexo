import { seedFromString, trainingProfileById, TRAINING_PROFILES } from '../lib/matching';

/**
 * Zdjęcia wygenerowane przez AI (pollinations.ai) – osoby, które NIE istnieją. Młodzi dorośli
 * w naturalnych kadrach (kawiarnia, park, miasto). Używane wyłącznie przy fikcyjnych profilach
 * przykładowych i zawsze z etykietą „zdjęcie AI”. Prawdziwe konta bez zdjęcia dostają rysowany portret.
 */
const FACES: Record<'k' | 'm' | 'n', number[]> = {
  k: [
    require('../../assets/faces/k01.jpg'), require('../../assets/faces/k02.jpg'), require('../../assets/faces/k03.jpg'),
    require('../../assets/faces/k04.jpg'), require('../../assets/faces/k05.jpg'), require('../../assets/faces/k06.jpg'),
    require('../../assets/faces/k07.jpg'), require('../../assets/faces/k08.jpg'), require('../../assets/faces/k09.jpg'),
    require('../../assets/faces/k10.jpg'), require('../../assets/faces/k11.jpg'),
  ],
  m: [
    require('../../assets/faces/m01.jpg'), require('../../assets/faces/m02.jpg'), require('../../assets/faces/m03.jpg'),
    require('../../assets/faces/m04.jpg'), require('../../assets/faces/m05.jpg'), require('../../assets/faces/m06.jpg'),
  ],
  n: [require('../../assets/faces/n01.jpg'), require('../../assets/faces/n02.jpg'), require('../../assets/faces/n03.jpg')],
};

/**
 * Prawdziwe zdjęcia udostępnione za zgodą (bez metadanych, zmniejszone) – galeria jednego profilu
 * przykładowego. Ten profil nie dostaje zdjęcia AI ani etykiety „zdjęcie AI”.
 */
const REAL: Record<string, number[]> = {
  't-m09': [
    require('../../assets/people/szymon/01.jpg'), require('../../assets/people/szymon/02.jpg'),
    require('../../assets/people/szymon/03.jpg'), require('../../assets/people/szymon/04.jpg'),
    require('../../assets/people/szymon/05.jpg'), require('../../assets/people/szymon/06.jpg'),
    require('../../assets/people/szymon/07.jpg'), require('../../assets/people/szymon/08.jpg'),
  ],
};

/** Galeria prawdziwych zdjęć profilu przykładowego albo null. */
export function realPhotosFor(seed: string | undefined): number[] | null {
  if (!seed) return null;
  return REAL[seed.replace(/^demo-/, '')] ?? null;
}

const LETTER: Record<string, 'k' | 'm' | 'n'> = { kobieta: 'k', mezczyzna: 'm', niebinarna: 'n' };

/** Zdjęcie AI dla profilu przykładowego (id t-…, g-…, demo-t-…), albo null dla prawdziwych kont. */
export function aiFaceFor(seed: string | undefined): number | null {
  if (!seed) return null;
  const id = seed.replace(/^demo-/, '');
  if (!/^(?:t|g)-[kmn]\d/.test(id) || REAL[id]) return null;
  const p = trainingProfileById(id);
  const letter = p ? LETTER[p.gender] : undefined;
  if (!p || !letter) return null;
  const list = FACES[letter];
  // Kolejne profile dostają kolejne zdjęcia, więc dwa takie same nie trafiają na siebie pod rząd.
  // Wygenerowane (g-m12) – po numerze, przesunięte o połowę puli względem bazowych o tym samym numerze.
  const num = Number(/\d+$/.exec(id)?.[0] ?? seedFromString(id));
  const slot = id.startsWith('t-') ? TRAINING_PROFILES.filter((q) => q.gender === p.gender).findIndex((q) => q.id === id) : num + Math.floor(list.length / 2);
  return list[Math.max(0, slot) % list.length];
}
