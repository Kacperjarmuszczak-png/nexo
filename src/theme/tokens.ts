/** Tokeny wyglądu Nexo. Każda para tekst/tło jest sprawdzana testem kontrastu (≥ 4,5:1). */
export const colors = {
  bgTop: '#120408',
  bgBottom: '#1d0810',
  glow: '#FF7DB0',
  accent: '#FF7DB0',
  accent2: '#FFB38A',
  text: '#FFF4F7',
  textMuted: '#D9B8C4',
  textOnAccent: '#120408',
  /** Szkło: 6% bieli na bordowym tle. Do kontrastu liczymy kolor wynikowy z zapasem na różową poświatę (glassSolid). */
  glass: 'rgba(255,255,255,0.06)',
  glassStrong: 'rgba(255,255,255,0.12)',
  glassSolid: '#3A1A28',
  /** Krawędź szkła – neutralna, jak w iOS 26. */
  glassBorder: 'rgba(255,255,255,0.2)',
  track: 'rgba(255,255,255,0.14)',
  danger: '#FF6B6B',
  success: '#5EE6A0',
  /** Narożniki karty: lewy „nie mój typ”, prawy „mój typ”. */
  cornerNo: '#F2546A',
  cornerYes: '#3FD07F',
  sun: '#FFC15E',
  tabBar: 'rgba(29,8,16,0.82)',
} as const;

export const radius = { sm: 12, md: 18, lg: 26, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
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
