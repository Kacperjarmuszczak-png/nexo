/**
 * Tokeny wyglądu Nexo. Każda para tekst/tło jest sprawdzana testem kontrastu (≥ 4,5:1).
 * 30.11.2026: tło czarne, szarości neutralne (bez bordowych i fioletowych odcieni) – różowy został tylko jako akcent.
 */
export const colors = {
  bgTop: '#000000',
  bgBottom: '#000000',
  glow: '#FF7DB0',
  accent: '#FF7DB0',
  accent2: '#FFB38A',
  text: '#FFFFFF',
  /** Napisy drugorzędne (12.12.2026: jaśniejsze, czytelne na różowym tle). */
  textMuted: '#DDD7DE',
  textOnAccent: '#000000',
  /**
   * Płaskie szkło (bez rozmycia): od 12.12.2026 przyciemnione śliwkowo zamiast bieli – na jasnym zachodzie słońca
   * biały tekst stoi na ciemniejszym tle. Do kontrastu liczymy kolor wynikowy z zapasem (glassSolid).
   */
  glass: 'rgba(22,7,16,0.30)',
  glassStrong: 'rgba(22,7,16,0.46)',
  glassSolid: '#1F1F21',
  /** Krawędź szkła – neutralna, jak w iOS 26. */
  glassBorder: 'rgba(255,255,255,0.2)',
  track: 'rgba(255,255,255,0.14)',
  danger: '#FF6B6B',
  success: '#5EE6A0',
  /** Narożniki karty: lewy „nie mój typ”, prawy „mój typ”. */
  cornerNo: '#F2546A',
  cornerYes: '#3FD07F',
  sun: '#FFC15E',
  tabBar: 'rgba(18,18,18,0.82)',
} as const;

export const radius = { sm: 12, md: 18, lg: 26, pill: 999 } as const;
/** Odstępy – tylko te sześć wartości (12.12.2026, punkt 7 z propozycji wyglądu). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/**
 * Skala pisma (12.12.2026, punkt 7 z propozycji wyglądu): pięć rozmiarów zamiast 27 wpisywanych ręcznie.
 * Wyjątki: `MICRO` (11 – znaczki, etykiety pigułek) i duże napisy powyżej 28 (logo, imię na karcie, procent, ekran „Do zobaczenia!”),
 * a także wyspa (`HeaderPill`), pasek zakładek, tor `LaunchTrain` i animacja „¡Es un match!”, które mają własną, dopasowaną geometrię.
 */
export const type = {
  /** Podpis, etykieta, godzina, „Przeczytane”. */
  caption: { fontSize: 13, lineHeight: 18 },
  /** Drobny tekst, opisy pod tytułami. */
  small: { fontSize: 15, lineHeight: 21 },
  /** Zwykły tekst, odpowiedzi, przyciski. */
  body: { fontSize: 17, lineHeight: 24 },
  /** Tytuł karty, okienka. */
  title: { fontSize: 22, lineHeight: 28 },
  /** Nagłówek ekranu. */
  screen: { fontSize: 28, lineHeight: 34 },
} as const;
export const MICRO = 11;
export const MIN_TOUCH = 44;

/** Krój „edytorialny”: Plus Jakarta Sans (najgrubszy wariant to ExtraBold 800). */
export const font = {
  thin: 'PlusJakartaSans_200ExtraLight',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  black: 'PlusJakartaSans_800ExtraBold',
} as const;

/** Pary (tekst, tło), które występują w UI. */
export const CONTRAST_PAIRS: [keyof typeof colors, keyof typeof colors][] = [
  ['text', 'bgTop'],
  ['text', 'bgBottom'],
  ['text', 'glassSolid'],
  ['textMuted', 'bgTop'],
  ['textMuted', 'bgBottom'],
  ['textMuted', 'glassSolid'],
  ['accent', 'bgTop'],
  ['accent', 'glassSolid'],
  ['accent2', 'bgTop'],
  ['accent2', 'glassSolid'],
  ['textOnAccent', 'accent'],
  ['textOnAccent', 'accent2'],
  ['danger', 'glassSolid'],
  ['success', 'glassSolid'],
];

export function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const n = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [l1, l2] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}
