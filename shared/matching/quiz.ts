import type { Dimension } from './types.ts';

export interface QuizQuestion {
  id: string;
  dimension: Dimension;
  question: string;
  /** Odpowiedzi ułożone na skali od jednego bieguna do drugiego (zwykle 5; pytanie o wartości ma ich więcej). */
  options: readonly string[];
}

/** Wersja pytań. 2 = pytania psychologiczne (4.12.2026) – konta z odpowiedziami na wcześniejszą wersję odpowiadają jeszcze raz. */
export const QUIZ_VERSION = 2;

/**
 * 10 pytań o to, kim ktoś jest (4.12.2026, zastąpiły pytania o tempo, humor i styl pisania).
 * Wymiary w kodzie zostały: tempo = zaufanie, humor = dystans do siebie, rozmowa = konflikty, granice = bliskość.
 * Odpowiedzi bez form zależnych od płci.
 */
export const QUIZ: readonly QuizQuestion[] = [
  {
    id: 'zaufanie_szybkosc',
    dimension: 'tempo',
    question: 'Jak szybko zaczynasz komuś ufać?',
    options: ['Dopiero po długim czasie', 'Powoli, krok po kroku', 'Zależy od osoby', 'Dość szybko', 'Od razu, dopóki ktoś mnie nie zawiedzie'],
  },
  {
    id: 'zaufanie_cisza',
    dimension: 'tempo',
    question: 'Ktoś nie odpisuje od pół dnia. Co myślisz?',
    options: ['Nic, ma swoje życie', 'Pewnie ma dużo na głowie', 'Trochę się zastanawiam', 'Zaczynam się martwić', 'Myślę, że to przeze mnie'],
  },
  {
    id: 'dystans_smiech',
    dimension: 'humor',
    question: 'Umiesz śmiać się z siebie?',
    options: ['Raczej nie', 'Czasem', 'Zależy od sytuacji', 'Zwykle tak', 'Zawsze, to najlepsze lekarstwo'],
  },
  {
    id: 'dystans_zart',
    dimension: 'humor',
    question: 'Żart w trudnej chwili…',
    options: ['Rani, to nie czas na żarty', 'Raczej przeszkadza', 'Zależy od żartu', 'Raczej pomaga', 'Zawsze rozładowuje napięcie'],
  },
  {
    id: 'konflikt_klotnia',
    dimension: 'rozmowa',
    question: 'Kłótnia. Co robisz?',
    options: ['Wychodzę, potrzebuję czasu', 'Milknę i przemyślam', 'Zależy od sprawy', 'Spokojnie mówię, co czuję', 'Wyjaśniam od razu, do końca'],
  },
  {
    id: 'konflikt_pierwszy_krok',
    dimension: 'rozmowa',
    question: 'Po kłótni pierwszy krok robi…',
    options: ['Ten, kto zawinił', 'Raczej druga strona', 'Ktokolwiek', 'Zwykle ja', 'Zawsze ja, duma nie ma znaczenia'],
  },
  {
    id: 'bliskosc_nawyk',
    dimension: 'granice',
    question: 'Twój nawyk przeszkadza drugiej osobie. Co dalej?',
    options: ['Nie zmieniam się dla nikogo', 'Wysłucham, ale raczej zostanę przy swoim', 'Szukamy kompromisu', 'Postaram się zmienić', 'Zmienię od razu, jej komfort jest ważny'],
  },
  {
    id: 'bliskosc_zazdrosc',
    dimension: 'granice',
    question: 'Zazdrość w związku to…',
    options: ['Sygnał braku zaufania', 'Raczej coś złego', 'Czasem naturalna', 'Dowód, że zależy', 'Coś normalnego i potrzebnego'],
  },
  {
    id: 'charakter_decyzje',
    dimension: 'styl',
    question: 'Ważne decyzje podejmujesz…',
    options: ['Długo analizując', 'Raczej po namyśle', 'Różnie', 'Raczej sercem', 'Szybko, intuicyjnie'],
  },
  {
    id: 'wartosci_najwazniejsze',
    dimension: 'wartosci',
    question: 'Najważniejsze w związku jest dla Ciebie…',
    // Więcej odpowiedzi (prośba właściciela 4.12.2026), nadal od spokoju do emocji.
    options: ['Spokój i bezpieczeństwo', 'Lojalność', 'Szczerość', 'Czułość', 'Równowaga', 'Wspólny rozwój', 'Wolność', 'Pasja i emocje'],
  },
];

/** Tagi zainteresowań do wyboru (max MAX_TAGS). Pierwsze 24 to dawna lista – kolejność bez zmian. */
export const TAGS: readonly string[] = [
  'książki', 'góry', 'morze', 'kino', 'seriale', 'gotowanie', 'psy', 'koty', 'muzyka na żywo',
  'bieganie', 'rower', 'joga', 'podróże', 'sztuka', 'fotografia', 'technologia', 'gry planszowe',
  'gry wideo', 'ogród', 'taniec', 'wolontariat', 'teatr', 'kawa', 'nauka języków',
  // 29.11.2026: więcej zainteresowań
  'siłownia', 'pływanie', 'wspinaczka', 'narty i snowboard', 'piłka nożna', 'tenis', 'sztuki walki', 'spacery',
  'kemping', 'żeglarstwo', 'wędkarstwo', 'pieczenie', 'wino', 'piwo kraftowe', 'zdrowe jedzenie', 'koncerty',
  'festiwale', 'rock', 'rap i hip-hop', 'muzyka elektroniczna', 'jazz', 'muzyka klasyczna', 'gra na instrumencie',
  'śpiew', 'pisanie', 'poezja', 'komiksy i manga', 'anime', 'e-sport', 'programowanie', 'astronomia', 'historia',
  'psychologia', 'filozofia', 'moda', 'majsterkowanie', 'motoryzacja', 'rośliny', 'medytacja', 'stand-up',
  'escape roomy', 'podcasty', 'quizy i zagadki', 'konie',
];
export const MAX_TAGS = 10;
