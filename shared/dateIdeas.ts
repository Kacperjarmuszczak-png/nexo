/**
 * „Pierwsza randka od Nexo” (10.12.2026): konkretny pomysł na spotkanie z tego, co para ma wspólnego –
 * wspólne zainteresowania, a gdy ich brak, z kształtu quizu (spontaniczność, spokój, pasja). Teksty bez form zależnych od płci,
 * zawsze w miejscu publicznym. Kolejność stała dla pary (ziarno z matchId).
 */
export interface DateIdea { emoji: string; title: string; text: string; /** Podpowiedź miejsca do „Idę na randkę”. */ place: string }

const BY_TAG: Record<string, DateIdea> = {
  'kawa': { emoji: '☕', title: 'Kawa w nowym miejscu', text: 'Wybierzcie kawiarnię, w której żadne z Was jeszcze nie było, i oceńcie ją razem.', place: 'Kawiarnia' },
  'góry': { emoji: '⛰️', title: 'Krótki szlak z widokiem', text: 'Łatwa trasa na 2–3 godziny i herbata z termosu na górze.', place: 'Szlak' },
  'spacery': { emoji: '🚶', title: 'Spacer z celem', text: 'Spacer do miejsca, którego żadne z Was nie zna – po drodze najlepiej się rozmawia.', place: 'Park' },
  'kino': { emoji: '🎬', title: 'Kino i rozmowa po seansie', text: 'Film, a potem 30 minut na rozmowę o nim przy herbacie.', place: 'Kino' },
  'gry planszowe': { emoji: '🎲', title: 'Kawiarnia z planszówkami', text: 'Jedna szybka gra na rozgrzewkę, jedna dłuższa, jeśli dobrze się bawicie.', place: 'Kawiarnia z grami' },
  'gotowanie': { emoji: '🍝', title: 'Targ i coś pysznego', text: 'Wspólne zakupy na targu albo warsztaty kulinarne – dużo tematów do rozmowy.', place: 'Targ' },
  'pieczenie': { emoji: '🥐', title: 'Najlepsza piekarnia w mieście', text: 'Każde przynosi typ najlepszego wypieku w mieście – sprawdzacie oba.', place: 'Piekarnia' },
  'muzyka na żywo': { emoji: '🎸', title: 'Mały koncert', text: 'Kameralny koncert w klubie – a przed nim chwila na rozmowę.', place: 'Klub muzyczny' },
  'koncerty': { emoji: '🎤', title: 'Koncert lokalnego zespołu', text: 'Mniejszy koncert, na którym da się też porozmawiać.', place: 'Klub muzyczny' },
  'sztuka': { emoji: '🖼️', title: 'Wystawa i ulubiony obraz', text: 'Każde wybiera jedną pracę i opowiada, dlaczego właśnie ta.', place: 'Galeria' },
  'teatr': { emoji: '🎭', title: 'Spektakl i rozmowa po nim', text: 'Krótki spektakl albo teatr improwizacji – śmiech dobrze przełamuje lody.', place: 'Teatr' },
  'stand-up': { emoji: '😂', title: 'Wieczór stand-upu', text: 'Wspólny śmiech to najlepszy start.', place: 'Klub stand-upowy' },
  'książki': { emoji: '📚', title: 'Księgarnia z kawiarnią', text: 'Każde poleca drugiej osobie jedną książkę – i wymieniacie się tytułami.', place: 'Księgarnia' },
  'escape roomy': { emoji: '🔐', title: 'Escape room we dwoje', text: 'Godzina wspólnego główkowania pokaże, jak się dogadujecie.', place: 'Escape room' },
  'quizy i zagadki': { emoji: '🧠', title: 'Quiz w pubie', text: 'Drużyna dwuosobowa na wieczornym quizie.', place: 'Pub z quizem' },
  'rower': { emoji: '🚲', title: 'Przejażdżka rowerowa', text: 'Rowery miejskie i trasa wzdłuż wody albo przez park.', place: 'Wypożyczalnia rowerów' },
  'bieganie': { emoji: '🏃', title: 'Spokojny bieg i śniadanie', text: 'Krótki, luźny bieg, a potem śniadanie na mieście.', place: 'Park' },
  'morze': { emoji: '🌊', title: 'Spacer brzegiem wody', text: 'Spacer nad wodą o zachodzie słońca.', place: 'Bulwar' },
  'fotografia': { emoji: '📷', title: 'Spacer fotograficzny', text: 'Każde robi 5 zdjęć na wspólny temat – na koniec porównujecie.', place: 'Stare Miasto' },
  'wino': { emoji: '🍷', title: 'Mała degustacja', text: 'Kieliszek w spokojnym barze z winem – bez pośpiechu.', place: 'Bar z winem' },
  'piwo kraftowe': { emoji: '🍺', title: 'Pub z piwem rzemieślniczym', text: 'Dwa małe piwa do spróbowania i rozmowa.', place: 'Pub' },
  'psy': { emoji: '🐕', title: 'Spacer z psem', text: 'Spacer w parku – z psem albo do schroniska jako wolontariat.', place: 'Park' },
  'koty': { emoji: '🐈', title: 'Kocia kawiarnia', text: 'Kawa w towarzystwie kotów – temat do rozmowy jest od razu.', place: 'Kocia kawiarnia' },
  'taniec': { emoji: '💃', title: 'Lekcja tańca dla początkujących', text: 'Pierwsze kroki razem – nikt nie musi umieć.', place: 'Szkoła tańca' },
  'wspinaczka': { emoji: '🧗', title: 'Ścianka wspinaczkowa', text: 'Bouldering dla początkujących i asekuracja nawzajem.', place: 'Ścianka wspinaczkowa' },
  'joga': { emoji: '🧘', title: 'Joga w parku i herbata', text: 'Otwarte zajęcia, a potem spokojna rozmowa.', place: 'Studio jogi' },
  'astronomia': { emoji: '🔭', title: 'Wieczór pod gwiazdami', text: 'Pokaz w planetarium albo obserwatorium.', place: 'Planetarium' },
  'historia': { emoji: '🏛️', title: 'Muzeum i ulubiona ciekawostka', text: 'Każde szuka w muzeum jednej ciekawostki dla drugiej osoby.', place: 'Muzeum' },
  'rośliny': { emoji: '🌿', title: 'Ogród botaniczny', text: 'Spacer po ogrodzie botanicznym albo palmiarni.', place: 'Ogród botaniczny' },
  'gry wideo': { emoji: '🕹️', title: 'Bar z automatami', text: 'Kilka rund na starych automatach – kto wygra, stawia herbatę.', place: 'Bar z grami' },
};

/** Gdy nie ma wspólnych zainteresowań z pomysłem – z kształtu quizu (kolejność osi jak SHAPE_DIMENSIONS: …, styl, wartosci). */
const SPONTANEOUS: DateIdea = { emoji: '🎯', title: 'Wieczór niespodzianek', text: 'Każde wybiera jedno miejsce w okolicy – ale nie mówi, jakie. Najpierw jedno, potem drugie.', place: 'Centrum miasta' };
const CALM: DateIdea = { emoji: '🍵', title: 'Spokojna herbata i spacer', text: 'Kameralna herbaciarnia, a potem krótki spacer – bez pośpiechu i hałasu.', place: 'Herbaciarnia' };
const PASSION: DateIdea = { emoji: '🔥', title: 'Coś nowego dla obojga', text: 'Warsztaty, na których żadne z Was jeszcze nie było – ceramika, kuchnia albo improwizacja.', place: 'Warsztaty' };
const GENERIC: DateIdea[] = [
  { emoji: '☕', title: 'Kawa na godzinę', text: 'Krótko i bez presji – jeśli będzie dobrze, zawsze można przedłużyć.', place: 'Kawiarnia' },
  { emoji: '🍦', title: 'Lody i spacer', text: 'Lody albo gorąca czekolada i spacer po najładniejszej okolicy.', place: 'Rynek' },
  { emoji: '🧺', title: 'Targ śniadaniowy', text: 'Weekendowy targ – każde wybiera coś do spróbowania dla drugiej osoby.', place: 'Targ śniadaniowy' },
];

/** Wszystkie teksty (do tłumaczeń). */
export const DATE_IDEA_TEXTS: string[] = [...Object.values(BY_TAG), SPONTANEOUS, CALM, PASSION, ...GENERIC].flatMap((i) => [i.title, i.text, i.place]);

function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
}

/** Do 3 pomysłów: najpierw ze wspólnych zainteresowań, potem z quizu, na końcu ogólne. */
export function dateIdeas(sharedTags: readonly string[], seed: string, shape?: { me: number[]; them: number[] }): DateIdea[] {
  const rnd = seeded(seed);
  const fromTags = sharedTags.map((tag) => BY_TAG[tag]).filter((x): x is DateIdea => !!x).sort(() => rnd() - 0.5);
  const out: DateIdea[] = [...fromTags];
  if (shape && shape.me.length === 6 && shape.them.length === 6) {
    const both = (i: number, test: (v: number) => boolean) => test(shape.me[i]) && test(shape.them[i]);
    if (both(4, (v) => v >= 0.75)) out.push(SPONTANEOUS);
    if (both(5, (v) => v <= 0.25)) out.push(CALM);
    if (both(5, (v) => v >= 0.75)) out.push(PASSION);
  }
  out.push(...[...GENERIC].sort(() => rnd() - 0.5));
  return [...new Set(out)].slice(0, 3);
}
