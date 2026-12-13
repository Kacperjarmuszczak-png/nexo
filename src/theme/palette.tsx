import { createContext, useContext, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { colors } from './tokens';

/**
 * Motyw ekranu: te same klucze co `colors` + kilka dodatków. Wspólne elementy (tekst, przyciski, pola, karty,
 * nagłówek, tło) biorą kolory z motywu, więc pojedyncze ekrany mogą mieć inny wygląd niż reszta aplikacji.
 */
export type Palette = { [K in keyof typeof colors]: string } & {
  /** Logotyp „nexo” w nagłówku: gradient od → do. */
  wordmarkFrom: string;
  wordmarkTo: string;
  /** Delikatna poświata u góry tła (pusta = bez). */
  topGlow: string;
  /** Obraz tła na cały ekran (null = sam gradient bgTop → bgBottom) i kolor pod nim, zanim się narysuje. */
  backdrop: number | null;
  backdropBase: string;
  /** Krój dużych nagłówków (pusty = krój aplikacji). */
  headingFont: string;
  /** Tło zaznaczonego elementu (chip, kafelek). */
  accentSoft: string;
  /** Ramka i podbarwienie szkła. */
  glassRim: string;
  glassTint: string;
};

export const DEFAULT_PALETTE: Palette = {
  ...colors,
  wordmarkFrom: '#F095AC',
  wordmarkTo: '#F3AF9D',
  topGlow: '',
  // Tło „Zachód słońca z gwiazdami” (wybór właściciela 7.12.2026, wariant B z PDF „Serce na zachodzie słońca” – bez serca):
  // śliwka u góry, malinowy róż, pomarańcz na dole (przyciemniony pod paskiem zakładek), drobne gwiazdy.
  // Zastąpiło Z8 „Zachód nieba” (łuna u góry, niżej czerń).
  backdrop: require('../../assets/bg/zachod-gwiazdy.jpg'),
  backdropBase: '#3a1020',
  headingFont: '',
  accentSoft: 'rgba(255,125,176,0.16)',
  // „Liquid glass” (13.12.2026): ramka 35% i ukośny gradient bieli – wartość LIGHT_TINT z GlassCard.tsx.
  glassRim: 'rgba(255,255,255,0.35)',
  glassTint: 'rgba(255,255,255,0.15)',
};

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' }) as string;

/**
 * Styl 6 „Grafit i złoto” (wybór właściciela 29.11.2026) – panel. Nabór (/testy) i zgłoszenia od 7.12.2026 w DEFAULT_PALETTE.
 * Pary tekst/tło mają kontrast ≥ 4,5:1 (tests/contrast.test.ts).
 */
export const GOLD_PALETTE: Palette = {
  ...DEFAULT_PALETTE,
  bgTop: '#121212',
  bgBottom: '#0c0c0c',
  glow: '#d4a857',
  accent: '#d4a857',
  accent2: '#e2bd6f',
  text: '#f2ede4',
  textMuted: '#c4bdb1',
  textOnAccent: '#1a1408',
  glass: 'rgba(255,255,255,0.045)',
  glassStrong: 'rgba(255,255,255,0.08)',
  glassSolid: '#1d1c1a',
  glassBorder: 'rgba(212,168,87,0.22)',
  track: 'rgba(255,255,255,0.12)',
  danger: '#ff7a6b',
  success: '#9fd3a8',
  tabBar: 'rgba(18,18,18,0.86)',
  wordmarkFrom: '#e2bd6f',
  wordmarkTo: '#c39340',
  topGlow: 'rgba(212,168,87,0.13)',
  // Od 7.12.2026 (prośba właściciela) panel też na tle „Zachód słońca z gwiazdami”, akcenty zostają złote.
  backdrop: require('../../assets/bg/zachod-gwiazdy.jpg'),
  backdropBase: '#3a1020',
  accentSoft: 'rgba(212,168,87,0.14)',
  headingFont: SERIF,
  glassRim: 'rgba(212,168,87,0.35)',
  // Panel też w „liquid glass” (13.12.2026), ramka zostaje złota.
  glassTint: 'rgba(255,255,255,0.15)',
};

/**
 * Nabór (/testy) i zgłoszenia (7.12.2026): kolory aplikacji (różowy akcent, tło „Zachód słońca z gwiazdami”),
 * ale nagłówki tą samą szeryfową czcionką co wcześniej i w panelu (prośba właściciela).
 */
export const TESTY_PALETTE: Palette = { ...DEFAULT_PALETTE, headingFont: SERIF };

const PaletteContext = createContext<Palette>(DEFAULT_PALETTE);

export function PaletteProvider({ value, children }: { value: Palette; children: ReactNode }) {
  return <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>;
}

export const usePalette = () => useContext(PaletteContext);
