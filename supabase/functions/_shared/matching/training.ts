import type { Gender } from './types.ts';

/**
 * FIKCYJNE profile treningowe. Nie przedstawiają prawdziwych osób.
 * Aplikacja pokazuje przy nich twarze wygenerowane przez AI (osoby nieistniejące, assets/faces)
 * z etykietą „Zdjęcie poglądowe · AI” – patrz src/components/faces.ts.
 */
export interface TrainingProfile {
  id: string;
  name: string;
  age: number;
  gender: Exclude<Gender, 'inna'>;
  answers: number[];
  tags: string[];
  bio: string;
  /** Fikcyjne miasto – w Nexo miasto jest opcjonalne i podawane ręcznie (bez lokalizacji GPS). */
  city: string;
  hue: number;
}

export const TRAINING_ROUND_SIZE = 15;

export const TRAINING_PROFILES: readonly TrainingProfile[] = [
  { id: "t-k01", name: "Ania", age: 30, gender: "kobieta", answers: [0, 1, 0, 0, 3, 4, 1, 1, 0, 0], tags: ["gotowanie", "koty", "seriale", "ogród"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Łódź", hue: 312 },
  { id: "t-k02", name: "Kasia", age: 26, gender: "kobieta", answers: [3, 3, 3, 1, 1, 1, 3, 3, 4, 4], tags: ["fotografia", "góry", "rower", "morze"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Wrocław", hue: 83 },
  { id: "t-k03", name: "Ola", age: 21, gender: "kobieta", answers: [2, 1, 2, 0, 4, 3, 1, 2, 1, 1], tags: ["książki", "kawa", "muzyka na żywo", "nauka języków"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Lublin", hue: 90 },
  { id: "t-k04", name: "Magda", age: 20, gender: "kobieta", answers: [3, 3, 3, 4, 0, 1, 3, 4, 2, 2], tags: ["kino", "podróże", "taniec", "kawa"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Białystok", hue: 299 },
  { id: "t-k05", name: "Zosia", age: 26, gender: "kobieta", answers: [0, 2, 2, 3, 1, 2, 1, 1, 1, 1], tags: ["ogród", "joga", "gotowanie", "bieganie"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Warszawa", hue: 105 },
  { id: "t-k06", name: "Julia", age: 21, gender: "kobieta", answers: [3, 2, 3, 4, 2, 3, 0, 3, 1, 3], tags: ["technologia", "gry planszowe", "koty", "gry wideo"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Kraków", hue: 159 },
  { id: "t-k07", name: "Marta", age: 27, gender: "kobieta", answers: [1, 1, 1, 0, 4, 3, 1, 1, 0, 0], tags: ["koty", "gotowanie", "kawa", "seriale"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Opole", hue: 13 },
  { id: "t-k08", name: "Ewa", age: 26, gender: "kobieta", answers: [4, 4, 3, 2, 1, 1, 3, 3, 4, 4], tags: ["fotografia", "morze", "góry", "nauka języków"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Szczecin", hue: 130 },
  { id: "t-k09", name: "Natalia", age: 26, gender: "kobieta", answers: [1, 1, 2, 0, 3, 4, 1, 2, 0, 1], tags: ["kawa", "teatr", "sztuka", "muzyka na żywo"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Kraków", hue: 341 },
  { id: "t-k10", name: "Basia", age: 23, gender: "kobieta", answers: [3, 4, 4, 4, 0, 0, 4, 4, 2, 3], tags: ["gry planszowe", "podróże", "kino", "kawa"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Łódź", hue: 74 },
  { id: "t-k11", name: "Iga", age: 22, gender: "kobieta", answers: [0, 2, 2, 3, 3, 2, 1, 2, 0, 2], tags: ["wolontariat", "ogród", "joga", "psy"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Toruń", hue: 146 },
  { id: "t-k12", name: "Weronika", age: 27, gender: "kobieta", answers: [1, 1, 4, 4, 2, 2, 1, 2, 0, 3], tags: ["seriale", "kino", "technologia", "gry planszowe"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Warszawa", hue: 65 },
  { id: "t-k13", name: "Hania", age: 28, gender: "kobieta", answers: [1, 0, 2, 0, 2, 4, 1, 0, 1, 1], tags: ["koty", "książki", "ogród", "seriale"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Gdynia", hue: 333 },
  { id: "t-k14", name: "Ula", age: 22, gender: "kobieta", answers: [4, 2, 3, 2, 2, 0, 2, 4, 4, 4], tags: ["podróże", "góry", "rower", "fotografia"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Szczecin", hue: 290 },
  { id: "t-k15", name: "Joanna", age: 22, gender: "kobieta", answers: [1, 1, 1, 0, 3, 4, 1, 1, 1, 3], tags: ["nauka języków", "kawa", "książki", "teatr"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Gdańsk", hue: 75 },
  { id: "t-m01", name: "Kuba", age: 29, gender: "mezczyzna", answers: [0, 0, 0, 0, 2, 3, 1, 1, 0, 1], tags: ["seriale", "gotowanie", "koty", "kawa"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Warszawa", hue: 93 },
  { id: "t-m02", name: "Piotr", age: 31, gender: "mezczyzna", answers: [4, 4, 3, 1, 0, 1, 2, 4, 4, 4], tags: ["podróże", "fotografia", "góry", "rower"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Kraków", hue: 256 },
  { id: "t-m03", name: "Tomek", age: 21, gender: "mezczyzna", answers: [1, 2, 3, 0, 4, 4, 1, 1, 1, 1], tags: ["nauka języków", "teatr", "muzyka na żywo", "kawa"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Lublin", hue: 225 },
  { id: "t-m04", name: "Michał", age: 21, gender: "mezczyzna", answers: [4, 3, 4, 4, 2, 0, 2, 4, 3, 3], tags: ["gry planszowe", "kino", "podróże", "muzyka na żywo"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Lublin", hue: 187 },
  { id: "t-m05", name: "Bartek", age: 30, gender: "mezczyzna", answers: [2, 2, 3, 3, 2, 1, 2, 3, 1, 0], tags: ["joga", "ogród", "psy", "wolontariat"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Kraków", hue: 223 },
  { id: "t-m06", name: "Adam", age: 20, gender: "mezczyzna", answers: [2, 0, 2, 3, 2, 3, 1, 3, 0, 4], tags: ["kino", "gry wideo", "gry planszowe", "seriale"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Gdańsk", hue: 195 },
  { id: "t-m07", name: "Marek", age: 21, gender: "mezczyzna", answers: [0, 1, 1, 0, 4, 3, 1, 1, 0, 1], tags: ["koty", "gotowanie", "kawa", "seriale"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Kraków", hue: 15 },
  { id: "t-m08", name: "Paweł", age: 22, gender: "mezczyzna", answers: [4, 4, 3, 3, 2, 2, 3, 4, 4, 4], tags: ["podróże", "morze", "nauka języków", "rower"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Szczecin", hue: 325 },
  { id: "t-m09", name: "Szymon", age: 28, gender: "mezczyzna", answers: [2, 1, 2, 0, 4, 4, 2, 2, 2, 1], tags: ["muzyka na żywo", "nauka języków", "teatr", "sztuka"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Lublin", hue: 304 },
  { id: "t-m10", name: "Wojtek", age: 24, gender: "mezczyzna", answers: [3, 3, 3, 4, 0, 0, 3, 4, 3, 3], tags: ["kino", "muzyka na żywo", "podróże", "gry planszowe"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Warszawa", hue: 287 },
  { id: "t-m11", name: "Kamil", age: 24, gender: "mezczyzna", answers: [0, 2, 2, 2, 1, 2, 2, 1, 2, 2], tags: ["joga", "wolontariat", "gotowanie", "ogród"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Opole", hue: 162 },
  { id: "t-m12", name: "Antek", age: 24, gender: "mezczyzna", answers: [3, 1, 4, 4, 3, 3, 0, 3, 2, 3], tags: ["seriale", "technologia", "kino", "koty"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Toruń", hue: 71 },
  { id: "t-m13", name: "Filip", age: 21, gender: "mezczyzna", answers: [0, 0, 1, 0, 3, 3, 0, 0, 0, 0], tags: ["seriale", "książki", "gotowanie", "koty"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Kraków", hue: 28 },
  { id: "t-m14", name: "Igor", age: 27, gender: "mezczyzna", answers: [4, 4, 4, 2, 1, 1, 2, 4, 4, 3], tags: ["fotografia", "podróże", "nauka języków", "góry"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Gdańsk", hue: 124 },
  { id: "t-m15", name: "Jan", age: 28, gender: "mezczyzna", answers: [2, 1, 2, 0, 4, 4, 0, 2, 1, 3], tags: ["teatr", "kawa", "sztuka", "książki"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Białystok", hue: 320 },
  { id: "t-n01", name: "Alex", age: 27, gender: "niebinarna", answers: [1, 1, 1, 0, 3, 2, 0, 0, 0, 0], tags: ["koty", "kawa", "ogród", "seriale"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Białystok", hue: 37 },
  { id: "t-n02", name: "Sasza", age: 30, gender: "niebinarna", answers: [3, 4, 3, 1, 1, 1, 1, 2, 4, 4], tags: ["rower", "fotografia", "góry", "nauka języków"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Toruń", hue: 138 },
  { id: "t-n03", name: "Robin", age: 23, gender: "niebinarna", answers: [1, 2, 2, 1, 3, 4, 1, 0, 1, 2], tags: ["nauka języków", "kawa", "książki", "muzyka na żywo"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Warszawa", hue: 269 },
  { id: "t-n04", name: "Nikola", age: 21, gender: "niebinarna", answers: [3, 4, 4, 3, 1, 1, 2, 4, 2, 3], tags: ["gry planszowe", "kino", "muzyka na żywo", "taniec"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Toruń", hue: 266 },
  { id: "t-n05", name: "Kim", age: 29, gender: "niebinarna", answers: [1, 1, 3, 3, 2, 2, 3, 3, 1, 2], tags: ["ogród", "wolontariat", "psy", "bieganie"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Toruń", hue: 245 },
  { id: "t-n06", name: "Ari", age: 20, gender: "niebinarna", answers: [2, 1, 2, 3, 1, 2, 1, 2, 1, 4], tags: ["koty", "gry planszowe", "seriale", "kino"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Lublin", hue: 109 },
  { id: "t-n07", name: "Jo", age: 28, gender: "niebinarna", answers: [0, 0, 2, 0, 3, 4, 2, 0, 1, 0], tags: ["ogród", "gotowanie", "koty", "seriale"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Warszawa", hue: 290 },
  { id: "t-n08", name: "Eli", age: 22, gender: "niebinarna", answers: [4, 3, 3, 2, 1, 1, 2, 3, 4, 4], tags: ["podróże", "góry", "rower", "morze"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Gdańsk", hue: 230 },
  { id: "t-n09", name: "Noa", age: 23, gender: "niebinarna", answers: [2, 1, 2, 0, 4, 4, 1, 1, 0, 3], tags: ["muzyka na żywo", "teatr", "kawa", "nauka języków"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Warszawa", hue: 333 },
  { id: "t-n10", name: "Charlie", age: 24, gender: "niebinarna", answers: [3, 4, 3, 2, 1, 0, 2, 4, 2, 4], tags: ["kino", "podróże", "kawa", "muzyka na żywo"], bio: "Parkiet, karaoke i długie kolacje ze znajomymi. Śmiech to mój język.", city: "Szczecin", hue: 319 },
  { id: "t-n11", name: "Sam", age: 21, gender: "niebinarna", answers: [1, 3, 2, 3, 2, 2, 2, 3, 1, 1], tags: ["joga", "ogród", "gotowanie", "psy"], bio: "Poranne bieganie z psem, wieczorem gotowanie. Cenię spokój i szczerość.", city: "Opole", hue: 63 },
  { id: "t-n12", name: "Kris", age: 20, gender: "niebinarna", answers: [3, 1, 2, 3, 2, 3, 1, 2, 1, 4], tags: ["seriale", "kino", "technologia", "gry planszowe"], bio: "Gry planszowe, memy i dobre seriale. Szukam drużyny do życia.", city: "Wrocław", hue: 120 },
  { id: "t-n13", name: "Toni", age: 29, gender: "niebinarna", answers: [0, 0, 1, 0, 3, 3, 2, 0, 0, 0], tags: ["książki", "seriale", "ogród", "gotowanie"], bio: "Wieczory z książką i herbatą. Szukam kogoś, z kim cisza też jest rozmową.", city: "Poznań", hue: 98 },
  { id: "t-n14", name: "Mika", age: 24, gender: "niebinarna", answers: [3, 3, 3, 2, 2, 1, 1, 2, 4, 4], tags: ["rower", "góry", "nauka języków", "fotografia"], bio: "Plecak zawsze spakowany. Najlepsze rozmowy prowadzę w pociągu.", city: "Lublin", hue: 16 },
  { id: "t-n15", name: "Luka", age: 26, gender: "niebinarna", answers: [1, 1, 2, 0, 4, 4, 0, 2, 1, 3], tags: ["kawa", "sztuka", "nauka języków", "muzyka na żywo"], bio: "Lubię długie rozmowy o wszystkim i niczym. Ironia mile widziana.", city: "Wrocław", hue: 350 },
];

/** Płeć „inna” nie ma osobnej puli – pokazujemy jej profile niebinarne. */
function poolGender(g: Gender): TrainingProfile['gender'] {
  return g === 'inna' ? 'niebinarna' : g;
}

/** Prosty deterministyczny generator (mulberry32) – ten sam zestaw dla tego samego ziarna. */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Wybiera 15 profili treningowych tylko spośród płci, których użytkownik szuka
 * (po równo, na zmianę), w losowej, ale powtarzalnej kolejności.
 */
export function pickTrainingSet(
  seeking: readonly Gender[],
  seed: number,
  size: number = TRAINING_ROUND_SIZE,
  exclude: ReadonlySet<string> = new Set(),
): TrainingProfile[] {
  const genders = [...new Set(seeking.map(poolGender))];
  if (genders.length === 0) return [];
  const random = rng(seed);
  const shuffled = (g: TrainingProfile['gender']) => {
    const arr = TRAINING_PROFILES.filter((p) => p.gender === g && !exclude.has(p.id));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const queues = genders.map(shuffled);
  const out: TrainingProfile[] = [];
  for (let i = 0; out.length < size && queues.some((q) => q.length > 0); i++) {
    const q = queues[i % queues.length];
    const next = q.shift();
    if (next) out.push(next);
  }
  return out;
}

/**
 * Profile przykładowe „bez końca”: deterministyczne warianty bazowych profili (inne imię, wiek, miasto,
 * lekko zmienione odpowiedzi i zainteresowania). Id ma postać g-<k|m|n><numer>, więc serwer odtwarza
 * ten sam profil z samego id (bez przechowywania). Dzięki temu nauka gustu nigdy się nie kończy.
 */
const GEN_LETTER: Record<TrainingProfile['gender'], string> = { kobieta: 'k', mezczyzna: 'm', niebinarna: 'n' };
const LETTER_GEN: Record<string, TrainingProfile['gender']> = { k: 'kobieta', m: 'mezczyzna', n: 'niebinarna' };
const EXTRA_NAMES: Record<TrainingProfile['gender'], string[]> = {
  kobieta: ['Agata', 'Lena', 'Maja', 'Nina', 'Dorota', 'Paulina', 'Karolina', 'Emilia', 'Sylwia', 'Agnieszka', 'Klara', 'Wiktoria'],
  mezczyzna: ['Mateusz', 'Łukasz', 'Krzysztof', 'Daniel', 'Grzegorz', 'Oskar', 'Dawid', 'Maciek', 'Rafał', 'Olek', 'Patryk', 'Kacper'],
  niebinarna: ['Ren', 'Aleks', 'Tosia', 'Fen', 'Jules', 'Ola', 'Mio', 'Kai', 'Lou', 'Remi', 'Nico', 'Sky'],
};
const CITIES = ['Warszawa', 'Kraków', 'Wrocław', 'Gdańsk', 'Poznań', 'Łódź', 'Lublin', 'Katowice', 'Szczecin', 'Toruń', 'Białystok', 'Rzeszów', 'Olsztyn', 'Opole', 'Gdynia', 'Bydgoszcz', 'Kielce', 'Zielona Góra'];
const EXTRA_TAGS = ['książki', 'góry', 'morze', 'kino', 'seriale', 'gotowanie', 'psy', 'koty', 'muzyka na żywo', 'bieganie', 'rower', 'joga', 'podróże', 'sztuka', 'fotografia', 'technologia', 'gry planszowe', 'gry wideo', 'ogród', 'taniec', 'wolontariat', 'teatr', 'kawa', 'nauka języków'];

export const GENERATED_ID = /^g-([kmn])(\d{1,6})$/;

export function generatedProfile(gender: TrainingProfile['gender'], index: number): TrainingProfile {
  const id = `g-${GEN_LETTER[gender]}${index}`;
  const random = rng(seedFromString(id));
  const bases = TRAINING_PROFILES.filter((p) => p.gender === gender);
  const base = bases[index % bases.length];
  const names = [...EXTRA_NAMES[gender], ...bases.map((p) => p.name)];
  const answers = base.answers.map((a) => Math.min(4, Math.max(0, a + (random() < 0.35 ? (random() < 0.5 ? -1 : 1) : 0))));
  const tags = [...new Set([...base.tags.filter(() => random() < 0.7), EXTRA_TAGS[Math.floor(random() * EXTRA_TAGS.length)]])].slice(0, 4);
  return {
    id,
    name: names[Math.floor(random() * names.length)],
    age: 20 + Math.floor(random() * 12),
    gender,
    answers,
    tags,
    bio: base.bio,
    city: CITIES[Math.floor(random() * CITIES.length)],
    hue: Math.floor(random() * 360),
  };
}

export function trainingProfileById(id: string): TrainingProfile | undefined {
  const g = GENERATED_ID.exec(id);
  if (g) return generatedProfile(LETTER_GEN[g[1]], Number(g[2]));
  return TRAINING_PROFILES.find((p) => p.id === id);
}

/**
 * Kolejne profile przykładowe do nauki: najpierw nieocenione bazowe, potem wygenerowane warianty
 * (na zmianę dla szukanych płci). Nigdy się nie kończy.
 */
export function nextPracticeProfiles(
  seeking: readonly Gender[],
  exclude: ReadonlySet<string>,
  count: number,
  seed: number,
): TrainingProfile[] {
  const out = pickTrainingSet(seeking, seed, count, exclude);
  const genders = [...new Set(seeking.map(poolGender))];
  if (genders.length === 0) return out;
  const taken = new Set(out.map((p) => p.id));
  const counters = new Map(genders.map((g) => [g, 0]));
  for (let i = 0; out.length < count; i++) {
    const g = genders[i % genders.length];
    let n = counters.get(g)!;
    let p = generatedProfile(g, n);
    while (exclude.has(p.id) || taken.has(p.id)) p = generatedProfile(g, ++n);
    counters.set(g, n + 1);
    taken.add(p.id);
    out.push(p);
  }
  return out;
}
