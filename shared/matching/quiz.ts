import type { Dimension } from './types.ts';

export interface QuizQuestion {
  id: string;
  dimension: Dimension;
  question: string;
  /** Dokładnie 5 odpowiedzi ułożonych na skali od jednego bieguna do drugiego. */
  options: [string, string, string, string, string];
}

export const OPTION_COUNT = 5;

/** 10 pytań: tempo, humor, rozmowa, granice (po 2), styl życia i wartości (po 1). */
export const QUIZ: readonly QuizQuestion[] = [
  {
    id: 'tempo_poznawanie',
    dimension: 'tempo',
    question: 'W jakim tempie lubisz kogoś poznawać?',
    options: ['Bardzo powoli, bez presji', 'Spokojnie', 'Zależy od osoby', 'Raczej szybko', 'Szybko – czuję albo nie'],
  },
  {
    id: 'tempo_spotkanie',
    dimension: 'tempo',
    question: 'Kiedy chcesz się spotkać na żywo?',
    options: ['Po kilku tygodniach rozmów', 'Po dwóch, trzech tygodniach', 'Po tygodniu', 'Po kilku dniach', 'Najlepiej od razu'],
  },
  {
    id: 'humor_ilosc',
    dimension: 'humor',
    question: 'Ile żartu jest w Twojej codzienności?',
    options: ['Niewiele, jestem raczej poważny/a', 'Trochę', 'W sam raz', 'Sporo', 'Wszystko obracam w żart'],
  },
  {
    id: 'humor_rodzaj',
    dimension: 'humor',
    question: 'Bliżej Ci do…',
    options: ['Subtelnej ironii', 'Ciętej riposty', 'Wszystkiego po trochu', 'Memów i gier słownych', 'Kompletnego absurdu'],
  },
  {
    id: 'rozmowa_forma',
    dimension: 'rozmowa',
    question: 'Jak lubisz pisać?',
    options: ['Krótko i konkretnie', 'Raczej krótko', 'Różnie', 'Raczej dłużej', 'Długie, przemyślane wiadomości'],
  },
  {
    id: 'rozmowa_tematy',
    dimension: 'rozmowa',
    question: 'O czym najchętniej rozmawiasz na początku?',
    options: ['O lekkich, codziennych sprawach', 'O pasjach', 'O wszystkim', 'O tym, co nas ukształtowało', 'Od razu o sprawach głębokich'],
  },
  {
    id: 'granice_przestrzen',
    dimension: 'granice',
    question: 'Ile przestrzeni dla siebie potrzebujesz w relacji?',
    options: ['Bardzo dużo', 'Sporo', 'Umiarkowanie', 'Niewiele', 'Lubię być razem prawie zawsze'],
  },
  {
    id: 'granice_prywatnosc',
    dimension: 'granice',
    question: 'Jak szybko dzielisz się prywatnymi sprawami?',
    options: ['Dopiero gdy w pełni zaufam', 'Powoli', 'Stopniowo', 'Dość szybko', 'Jestem otwartą księgą'],
  },
  {
    id: 'styl_weekend',
    dimension: 'styl',
    question: 'Idealny weekend to…',
    options: ['Dom, koc, książka', 'Spokojny spacer', 'Trochę tego, trochę tego', 'Wyjście ze znajomymi', 'Wyjazd, ruch, nowe miejsca'],
  },
  {
    id: 'wartosci_relacja',
    dimension: 'wartosci',
    question: 'Związek to dla Ciebie przede wszystkim…',
    options: ['Stabilność i spokój', 'Wspólne plany', 'Równowaga', 'Wspólny rozwój', 'Przygoda i zmiana'],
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
