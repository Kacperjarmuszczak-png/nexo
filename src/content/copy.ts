import { tasteSummary, type Gender, type Tempo } from '../lib/matching';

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

/** „1 wiadomość”, „2 wiadomości”, „5 wiadomości” (w polszczyźnie tylko 1 ma inną formę). */
export function messagesLabel(n: number): string {
  return `${n} ${n === 1 ? 'wiadomość' : 'wiadomości'}`;
}

/**
 * „Twój typ” (wyspa, zakładka „Ty”): kogo szukasz i w jakim wieku, a potem zaznaczony gust,
 * np. „Szukam: kobiet”, „Wiek: 20–30”, „Oczy: niebieskie, zielone”.
 */
export function typeSummary(me: { seeking: Gender[]; minAge: number; maxAge: number; lookPrefs?: Record<string, string[]> } | null | undefined): string[] {
  if (!me) return [];
  const out: string[] = [];
  if (me.seeking.length) out.push(`Szukam: ${me.seeking.map((g) => SEEKING_LABELS[g].toLowerCase()).join(', ')}`);
  out.push(`Wiek: ${me.minAge}–${Math.min(me.maxAge, 35)}`);
  return [...out, ...tasteSummary(me.lookPrefs)];
}
