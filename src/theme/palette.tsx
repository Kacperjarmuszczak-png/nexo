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
  /** Łuna u góry tła: kolory od góry w dół i ich położenie (0–1). Pusta lista = bez. */
  sky: readonly { color: string; at: number }[];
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
  // Tło Z8 „Zachód nieba” (wybór właściciela 30.11.2026): różowo-brzoskwiniowa łuna u góry, niżej czerń.
  sky: [
    { color: 'rgba(255,120,160,0.55)', at: 0 },
    { color: 'rgba(255,160,120,0.35)', at: 0.18 },
    { color: 'rgba(255,90,140,0.12)', at: 0.38 },
    { color: 'rgba(0,0,0,0)', at: 0.6 },
  ],
  headingFont: '',
  accentSoft: 'rgba(255,125,176,0.16)',
  glassRim: 'rgba(255,255,255,0.34)',
  glassTint: 'rgba(255,255,255,0.09)',
};

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' }) as string;

/**
 * Styl 6 „Grafit i złoto” (wybór właściciela 29.11.2026) – nabór testerów, zgłoszenia i panel.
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
  textMuted: '#a39c90',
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
  sky: [],
  accentSoft: 'rgba(212,168,87,0.14)',
  headingFont: SERIF,
  glassRim: 'rgba(212,168,87,0.24)',
  glassTint: 'rgba(255,255,255,0.03)',
};

const PaletteContext = createContext<Palette>(DEFAULT_PALETTE);

export function PaletteProvider({ value, children }: { value: Palette; children: ReactNode }) {
  return <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>;
}

export const usePalette = () => useContext(PaletteContext);
