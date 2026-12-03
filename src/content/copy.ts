import type { Gender, Tempo } from '../lib/matching';
import { getLang } from '../i18n';

export const GENDER_LABELS: Record<Gender, string> = {
  kobieta: 'Kobieta',
  mezczyzna: 'Mężczyzna',
  niebinarna: 'Osoba niebinarna',
  inna: 'Inaczej / wolę opisać inaczej',
};

export const SEEKING_LABELS: Record<Gender, string> = {
  kobieta: 'Kobiet',
  mezczyzna: 'Mężczyzn',
  niebinarna: 'Osób niebinarnych',
  inna: 'Osób określających się inaczej',
};

/** „Buscas mujeres y hombres…” – forma do zdania o tym, kogo ktoś szuka. */
const SEEKING_ES: Record<Gender, string> = {
  kobieta: 'mujeres',
  mezczyzna: 'hombres',
  niebinarna: 'personas no binarias',
  inna: 'personas que se definen de otra forma',
};

export const TEMPO_LABELS: Record<Tempo, { title: string; description: string }> = {
  powoli: { title: 'Powoli', description: 'Bez presji odpowiadania od razu. Piszemy, kiedy mamy czas.' },
  swobodnie: { title: 'Swobodnie', description: 'Piszemy, kiedy mamy ochotę – bez umawiania się na tempo.' },
  szybko: { title: 'Szybko', description: 'Lubimy rozmawiać na bieżąco i odpisywać od razu.' },
};

export const HOW_IT_WORKS = [
  { title: 'Pokaż, kim jesteś', body: 'Quiz i zainteresowania mówią Nexo, kto ma podobnie.' },
  { title: 'Nexo szuka w tle', body: 'Na bieżąco znajduje osoby podobne do Ciebie.' },
  { title: 'Zatwierdzasz', body: 'Piszecie, gdy obie strony się zgodzą.' },
];

/** „Znaleźliśmy się”: aplikacje, na które para może przejść – nazwa i forma po „przejście na …”. */
export const FOUND_APP_NAMES = { instagram: 'Instagram', messenger: 'Messenger', inna: 'Inna aplikacja' } as const;
export const FOUND_APP_LABELS = { instagram: 'Instagram', messenger: 'Messengera', inna: 'inną aplikację' } as const;

export const REPORT_REASONS = [
  { id: 'obrazliwe_tresci', label: 'Obraźliwe treści' },
  { id: 'nekanie', label: 'Nękanie' },
  { id: 'grozby', label: 'Groźby' },
  { id: 'tresci_seksualne_bez_zgody', label: 'Treści seksualne bez zgody' },
  { id: 'falszywy_profil', label: 'Fałszywy profil' },
  { id: 'osoba_niepelnoletnia', label: 'Osoba niepełnoletnia' },
  { id: 'inne', label: 'Inne' },
] as const;

/** Skrócone wersje dokumentów do pokazania w aplikacji. Pełne szkice: docs/legal/*.md. */
export const LEGAL_SUMMARIES: Record<'regulamin' | 'prywatnosc' | 'zgoda', { title: string; paragraphs: string[] }> = {
  regulamin: {
    title: 'Regulamin (szkic)',
    paragraphs: [
      'SZKIC DO KONSULTACJI Z PRAWNIKIEM – nie jest to ostateczna treść.',
      'Nexo jest bezpłatne i nie ma płatnych funkcji. Służy jednemu celowi: pomóc znaleźć osobę o podobnych wartościach, poczuciu humoru i tempie poznawania się.',
      'Z Nexo mogą korzystać wyłącznie osoby pełnoletnie w wieku 18–35 lat.',
      'Zero tolerancji dla złego traktowania: obelgi, nękanie, groźby, mowa nienawiści (w tym homofobia i transfobia) oraz treści seksualne bez zgody prowadzą do natychmiastowego zawieszenia konta do czasu weryfikacji przez moderatora.',
      'Rozmowa jest możliwa tylko po obopólnym zatwierdzeniu i ustaleniu zasad rozmowy.',
      'Konto możesz w każdej chwili trwale usunąć w Ustawieniach. Funkcja „Znaleźliśmy się” pozwala parze potwierdzić przejście na inną aplikację (np. Instagram, Messenger) – konta zostają.',
    ],
  },
  prywatnosc: {
    title: 'Polityka prywatności (szkic)',
    paragraphs: [
      'SZKIC DO KONSULTACJI Z PRAWNIKIEM – nie jest to ostateczna treść.',
      'Zbieramy tylko to, co potrzebne do dobierania osób: osobisty kod konta (logowanie – przechowujemy tylko jego skrót, nie prosimy o e-mail ani telefon), datę urodzenia (wiek 18–35), imię, opcjonalne zdjęcie i opis, odpowiedzi z quizu, zainteresowania, Twoje wybory oraz to, kim jesteś i kogo szukasz.',
      'Informacje o tym, kim jesteś i kogo szukasz, mogą ujawniać orientację seksualną (dane szczególnej kategorii, art. 9 RODO). Przetwarzamy je wyłącznie na podstawie Twojej wyraźnej zgody, przechowujemy zaszyfrowane i nie pokazujemy innym osobom.',
      'Zdjęcia są prywatne – widzą je tylko osoby, które Nexo Ci pokazało lub z którymi tworzysz parę. Metadane (np. lokalizację) usuwamy przy wysyłce.',
      'Nie sprzedajemy danych, nie wyświetlamy reklam, nie profilujemy w celach marketingowych.',
      'Masz prawo dostępu, sprostowania, usunięcia danych, wycofania zgody w każdej chwili oraz skargi do Prezesa UODO.',
    ],
  },
  zgoda: {
    title: 'Zgoda na dane szczególnej kategorii',
    paragraphs: [
      'Aby dobierać osoby, które szukają właśnie Ciebie, Nexo musi wiedzieć, kim jesteś i kogo szukasz. Te informacje mogą ujawniać Twoją orientację seksualną.',
      'Wyrażasz wyraźną zgodę (art. 9 ust. 2 lit. a RODO) na ich przetwarzanie wyłącznie w celu dopasowania. Dane są szyfrowane, nie trafiają do innych osób ani firm i nie są używane do niczego innego.',
      'Zgodę możesz wycofać w każdej chwili w Menu → Ustawienia. Wtedy usuniemy te dane i wstrzymamy dobieranie osób.',
    ],
  },
};

/** „1 wiadomość”, „2 wiadomości”, „5 wiadomości” (w polszczyźnie tylko 1 ma inną formę); po hiszpańsku „1 mensaje”, „2 mensajes”. */
export function messagesLabel(n: number): string {
  if (getLang() === 'es') return `${n} ${n === 1 ? 'mensaje' : 'mensajes'}`;
  return `${n} ${n === 1 ? 'wiadomość' : 'wiadomości'}`;
}

/**
 * Teksty z tej listy (etykiety płci, powody zgłoszeń, dokumenty…) są stałymi po polsku –
 * ekrany tłumaczą je przy wyświetlaniu: `t(GENDER_LABELS[g])`.
 */

/** Fragmenty zdań do opisu typu – dla każdej odpowiedzi z gustu (w odpowiedniej formie). */
const TASTE_PHRASES: Record<string, { join?: (parts: string) => string; options: Record<string, string> }> = {
  oczy: { join: (p) => `z ${p} oczami`, options: { niebieskie: 'niebieskimi', zielone: 'zielonymi', szare: 'szarymi', piwne: 'piwnymi', brazowe: 'brązowymi' } },
  wlosy: { join: (p) => `z ${p} włosami`, options: { blond: 'blond', rude: 'rudymi', brazowe: 'brązowymi', czarne: 'czarnymi' } },
  dlugosc: { join: (p) => `z ${p} włosami`, options: { bardzo_krotkie: 'bardzo krótkimi', krotkie: 'krótkimi', srednie: 'średniej długości', dlugie: 'długimi' } },
  zarost: { options: { brak: 'gładko ogolone', lekki: 'z lekkim zarostem', broda: 'z brodą', wasy: 'z wąsami' } },
  wzrost: { join: (p) => `o wzroście ${p}`, options: { niski: 'do 165 cm', sredni: '165–180 cm', wysoki: 'ponad 180 cm' } },
  sylwetka: { join: (p) => `o ${p} sylwetce`, options: { szczupla: 'szczupłej', wysportowana: 'wysportowanej', przecietna: 'przeciętnej', pelniejsza: 'pełniejszej' } },
  okulary: { options: { tak: 'w okularach', nie: 'bez okularów' } },
  tatuaze: { options: { brak: 'bez tatuaży', kilka: 'z kilkoma tatuażami', duzo: 'z wieloma tatuażami' } },
  kolczyki: { options: { brak: 'bez kolczyków', uszy: 'z kolczykami tylko w uszach', piercing: 'z piercingiem' } },
  styl: { join: (p) => `ubierające się w ${p} stylu`, options: { sportowy: 'sportowym', casual: 'luźnym', elegancki: 'eleganckim', alternatywny: 'alternatywnym' } },
  palenie: { options: { nie: 'niepalące', okazjonalnie: 'palące okazjonalnie', tak: 'palące' } },
  alkohol: { options: { nie: 'niepijące alkoholu', okazjonalnie: 'pijące okazjonalnie', czesto: 'pijące często' } },
  sport: { options: { rzadko: 'rzadko uprawiające sport', czasem: 'czasem uprawiające sport', regularnie: 'regularnie uprawiające sport' } },
  dzieci: { options: { chce: 'chcące mieć dzieci', nie_chce: 'niechcące dzieci', nie_wiem: 'jeszcze niezdecydowane w sprawie dzieci' } },
  zwierzeta: { options: { mam: 'mające zwierzaka', lubie: 'lubiące zwierzęta', nie_przepadam: 'nieprzepadające za zwierzętami' } },
};
const LOOK_IDS = ['oczy', 'wlosy', 'dlugosc', 'zarost', 'wzrost', 'sylwetka', 'okulary', 'tatuaze', 'kolczyki', 'styl'];
const LIFE_IDS = ['palenie', 'alkohol', 'sport', 'dzieci', 'zwierzeta'];

/** To samo po hiszpańsku (inna składnia: „con ojos azules o verdes”, „que no fumen”). */
const TASTE_PHRASES_ES: typeof TASTE_PHRASES = {
  oczy: { join: (p) => `con ojos ${p}`, options: { niebieskie: 'azules', zielone: 'verdes', szare: 'grises', piwne: 'color avellana', brazowe: 'marrones' } },
  wlosy: { join: (p) => `con el pelo ${p}`, options: { blond: 'rubio', rude: 'pelirrojo', brazowe: 'castaño', czarne: 'negro' } },
  dlugosc: { join: (p) => `con el pelo ${p}`, options: { bardzo_krotkie: 'muy corto', krotkie: 'corto', srednie: 'de largo medio', dlugie: 'largo' } },
  zarost: { options: { brak: 'bien afeitadas', lekki: 'con barba de pocos días', broda: 'con barba', wasy: 'con bigote' } },
  wzrost: { join: (p) => `que midan ${p}`, options: { niski: 'hasta 165 cm', sredni: '165–180 cm', wysoki: 'más de 180 cm' } },
  sylwetka: { join: (p) => `de complexión ${p}`, options: { szczupla: 'delgada', wysportowana: 'atlética', przecietna: 'media', pelniejsza: 'robusta' } },
  okulary: { options: { tak: 'con gafas', nie: 'sin gafas' } },
  tatuaze: { options: { brak: 'sin tatuajes', kilka: 'con algunos tatuajes', duzo: 'con muchos tatuajes' } },
  kolczyki: { options: { brak: 'sin pendientes', uszy: 'con pendientes solo en las orejas', piercing: 'con piercing' } },
  styl: { join: (p) => `que vistan con estilo ${p}`, options: { sportowy: 'deportivo', casual: 'casual', elegancki: 'elegante', alternatywny: 'alternativo' } },
  palenie: { options: { nie: 'que no fumen', okazjonalnie: 'que fumen de vez en cuando', tak: 'que fumen' } },
  alkohol: { options: { nie: 'que no beban alcohol', okazjonalnie: 'que beban de vez en cuando', czesto: 'que beban a menudo' } },
  sport: { options: { rzadko: 'que hagan poco deporte', czasem: 'que hagan deporte a veces', regularnie: 'que hagan deporte con regularidad' } },
  dzieci: { options: { chce: 'que quieran tener hijos', nie_chce: 'que no quieran hijos', nie_wiem: 'que aún no lo tengan claro con los hijos' } },
  zwierzeta: { options: { mam: 'que tengan mascota', lubie: 'a las que les gusten los animales', nie_przepadam: 'a las que no les entusiasmen los animales' } },
};

/** „a, b lub c” / „a, b i c”. */
function list(parts: string[], last: string): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} ${last} ${parts[parts.length - 1]}`;
}

function clauses(ids: string[], prefs: Record<string, string[]> | undefined): string[] {
  const out: string[] = [];
  const es = getLang() === 'es';
  for (const id of ids) {
    const p = (es ? TASTE_PHRASES_ES : TASTE_PHRASES)[id];
    const want = prefs?.[id] ?? [];
    const all = Object.keys(p.options);
    // pomijamy cechy bez odpowiedzi i „Bez znaczenia” (wszystkie odpowiedzi)
    if (!want.length || want.length >= all.length) continue;
    const words = all.filter((o) => want.includes(o)).map((o) => p.options[o]);
    const or = es ? 'o' : 'lub';
    out.push(p.join ? p.join(list(words, or)) : list(words, or));
  }
  return out;
}

/**
 * „Twój typ” (wyspa, zakładka „Ty”): Nexo opisuje zwykłymi zdaniami, kogo szukasz – na podstawie „Kogo szukam”
 * i zaznaczonego gustu, np. „Szukasz kobiet w wieku 20–30 lat. Podobają Ci się osoby z długimi włosami i w okularach.”
 * Pusty tekst, gdy nie ma czego opisać.
 */
export function describeSeeking(me: { seeking: Gender[]; minAge: number; maxAge: number; lookPrefs?: Record<string, string[]> } | null | undefined): string {
  if (!me) return '';
  const out: string[] = [];
  if (getLang() === 'es') {
    const who = me.seeking.length ? list(me.seeking.map((g) => SEEKING_ES[g]), 'y') : 'personas';
    out.push(`Buscas ${who} de entre ${me.minAge} y ${Math.min(me.maxAge, 35)} años.`);
    const looks = clauses(LOOK_IDS, me.lookPrefs);
    if (looks.length) out.push(`Te gustan las personas ${list(looks, 'y')}.`);
    const life = clauses(LIFE_IDS, me.lookPrefs);
    if (life.length) out.push(`Mejor si son personas ${list(life, 'y')}.`);
    return out.join(' ');
  }
  const who = me.seeking.length ? list(me.seeking.map((g) => SEEKING_LABELS[g].toLowerCase()), 'i') : 'osób';
  out.push(`Szukasz ${who} w wieku ${me.minAge}–${Math.min(me.maxAge, 35)} lat.`);
  const looks = clauses(LOOK_IDS, me.lookPrefs);
  if (looks.length) out.push(`Podobają Ci się osoby ${list(looks, 'i')}.`);
  const life = clauses(LIFE_IDS, me.lookPrefs);
  if (life.length) out.push(`${looks.length ? 'Najlepiej' : 'Najlepiej osoby'} ${list(life, 'i')}.`);
  return out.join(' ');
}
