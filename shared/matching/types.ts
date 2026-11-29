/**
 * Wspólne typy algorytmu dopasowania Nexo.
 * Ten katalog to CZYSTY TypeScript bez zależności – używa go aplikacja (Expo),
 * Edge Functions (Deno) i testy (Jest). Importy z rozszerzeniem .ts dla zgodności z Deno.
 */

/** Płeć – zapisujemy tylko to i to, kogo ktoś szuka. Bez etykiety orientacji (minimalizacja danych). */
export type Gender = 'kobieta' | 'mezczyzna' | 'niebinarna' | 'inna';
export const GENDERS: readonly Gender[] = ['kobieta', 'mezczyzna', 'niebinarna', 'inna'];

export type Dimension = 'tempo' | 'humor' | 'rozmowa' | 'granice' | 'styl' | 'wartosci';
/** Wymiary pokazywane na ekranie „Podobieństwo”. */
export const DISPLAY_DIMENSIONS = ['tempo', 'humor', 'rozmowa', 'granice'] as const;
export type DisplayDimension = (typeof DISPLAY_DIMENSIONS)[number];

export type ProfileStatus = 'onboarding' | 'active' | 'paused' | 'suspended' | 'banned';

/** Osoba widziana przez algorytm (po stronie serwera, dane z puli dopasowań). */
export interface MatchPerson {
  id: string;
  status: ProfileStatus;
  gender: Gender;
  seeking: Gender[];
  age: number;
  /** Kiedy założono konto (ISO). Brak = konto starsze niż okres karencji. */
  createdAt?: string;
  minAge: number;
  maxAge: number;
  /** Surowe odpowiedzi quizu: indeksy 0..4 dla każdego z 10 pytań. */
  answers: number[];
  tags: string[];
  /** Wygląd i styl życia (opcjonalnie). */
  looks?: Record<string, string>;
  /** Gust: co się podoba (opcjonalnie; brak = bez znaczenia). */
  lookPrefs?: Record<string, string[]>;
}

export interface PreferenceModel {
  /** Wektor docelowy w [0,1]^10 – „kogo szukam”. */
  target: number[];
  /** Waga każdego pytania (0.5–1.5). */
  weights: number[];
  likedTags: string[];
  /** 0..1 – jak dobrze Nexo zna już typ użytkownika. */
  confidence: number;
  samples: number;
}

/** Pojedynczy sygnał uczący: przesunięcie w treningu albo decyzja w Odkrywaj/Oczekujące. */
export interface LearningSignal {
  vector: number[];
  tags: string[];
  liked: boolean;
}

export interface SparkResult {
  /** 0..100 */
  score: number;
  breakdown: Record<DisplayDimension, number>;
  sharedTags: string[];
  /** Cechy drugiej osoby, które pasują do mojego gustu (np. „Oczy”, „Zarost”). */
  looksMatched: string[];
}

export type Tempo = 'powoli' | 'swobodnie' | 'szybko';
export type MeetWhen = 'szybko' | 'po_rozmowie' | 'bez_presji';
/**
 * Wspólne zasady rozmowy. Pola od „voice” są nowsze (29.11.2026) – w starszych zapisach mogą nie istnieć,
 * wtedy liczą się jako ostrożniejsza odpowiedź (normalizeRules).
 */
export interface ConversationRules {
  tempo: Tempo;
  photos: boolean;
  video: boolean;
  /** Wiadomości głosowe. */
  voice?: boolean;
  /** Wymiana Instagrama / innych profili. */
  socials?: boolean;
  /** Pisanie późnym wieczorem i w nocy. */
  night?: boolean;
  /** Rozmowy o byłych związkach. */
  exes?: boolean;
  /** Polityka i religia. */
  heavyTopics?: boolean;
  /** Kiedy spotkanie na żywo. */
  meet?: MeetWhen;
}
