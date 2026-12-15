import { useRef } from 'react';
import { BlurView } from 'expo-blur';
import { LinearGradient as ExpoLinearGradient } from 'expo-linear-gradient';
import { LinearGradient } from './Gradient';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import { radius, space } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { RefractRim } from '../lib/refraction';
import '../lib/glassPrefs';

/**
 * „Liquid glass” (13.12.2026, prośba właściciela „Wdróż to w całej aplikacji” – z podglądu „Nexo – podgląd „liquid glass””):
 * jasne szkło z ukośnym gradientem bieli (25% → 5%), rozmycie 20 px z nasyceniem 180%, jasna ramka 35%,
 * wewnętrzne bliki (górny blik, dolne przyciemnienie, poświata) i cień pod spodem. Na webie w Chrome / Edge
 * tło pod szkłem dodatkowo faluje (filtr SVG `nexo-liquid` w backdrop-filter – Safari go nie obsługuje, tam samo rozmycie),
 * a na kartach (`GlassCard`) blik idzie za kursorem / palcem.
 * Zastąpiło ciemne śliwkowe szkło z 12.12.2026 („Czytelność”).
 */
/** Odcień szkła – znacznik „liquid glass” (GlassFill rysuje wtedy ukośny gradient `LIQUID_COLORS`). */
export const LIGHT_TINT = 'rgba(255,255,255,0.15)';
/** Ukośny gradient szkła: od lewego górnego rogu (25% bieli) do prawego dolnego (5%). */
export const LIQUID_COLORS = ['rgba(255,255,255,0.25)', 'rgba(255,255,255,0.05)'] as const;
/**
 * Jedno szkło w całej aplikacji (30.11.2026): pasek zakładek, przyciski, wyspa, pigułka, karty i komunikaty
 * mają to samo rozmycie i tę samą jasność. Nie nadpisuj tint/blur w pojedynczych miejscach.
 */
// Web 3 px (14.12.2026, „ma być takie jak na propozycjach” – szkło jest soczewką, wcześniej 10); natywnie jak dotąd.
// Na webie i tak rządzi zmienna `--nexo-glass-blur` z „Liquid Glass” (`glassPrefs`: Przezroczyste 6 px pod napisami, nad tłem i zdjęciami ostro w WebGL; Przyciemnione 10 px).
export const GLASS_BLUR = Platform.OS === 'web' ? 3 : 20;
/** Wewnętrzne bliki szkła (web, CSS box-shadow inset). */
const LIQUID_INSET = 'inset 0 2px 3px rgba(255,255,255,0.6), inset 0 -2px 4px rgba(0,0,0,0.2), inset 0 0 12px rgba(255,255,255,0.15)';
/** Cień pod szkłem (web) – do kontenera szkła (GlassCard ma go sam). */
export const LIQUID_SHADOW = (Platform.OS === 'web'
  ? { boxShadow: '0 8px 32px rgba(0,0,0,0.25)' }
  : { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }) as ViewStyle;
/**
 * Szkło na szkle (kafelki w szufladzie edytora wyspy) bez cienia (13.12.2026, ze zrzutu właściciela): cienie sąsiednich kafelków
 * zlewały się w ciemne plamy, a przewijana lista ucinała je w ciemny prostokąt.
 */
export const NO_SHADOW = (Platform.OS === 'web' ? { boxShadow: 'none' } : { shadowOpacity: 0, elevation: 0 }) as ViewStyle;

/** Wypełnienie szkła: dla LIGHT_TINT ukośny gradient bieli, inaczej jednolity kolor. */
export function GlassTint({ tint = LIGHT_TINT }: { tint?: string }) {
  if (tint !== LIGHT_TINT) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />;
  if (Platform.OS === 'web') {
    // 14.12.2026: przy brzegu prawdziwe załamanie tła (`RefractRim`, WebGL) – nie samo rozmycie
    return (
      <>
        <RefractRim />
        {/* „Przyciemnione” z „Liquid Glass” (`--nexo-glass-dim`, przy „Przezroczyste” przezroczyste) pod ukośnym gradientem bieli */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(135deg, var(--nexo-glass-hi, ${LIQUID_COLORS[0]}) 0%, var(--nexo-glass-lo, ${LIQUID_COLORS[1]}) 100%), linear-gradient(var(--nexo-glass-dim, transparent), var(--nexo-glass-dim, transparent))`, borderRadius: 'inherit' } as object]} />
      </>
    );
  }
  return <ExpoLinearGradient pointerEvents="none" colors={LIQUID_COLORS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}

export function GlassFill({ intensity = 40, tint = LIGHT_TINT, blur = GLASS_BLUR, saturate = 180, brightness = 1, sheen = true }: {
  intensity?: number; tint?: string; blur?: number;
  /** Tylko web: nasycenie i jasność tła pod szkłem (CSS backdrop-filter). */
  saturate?: number; brightness?: number;
  /** Wewnętrzne bliki (górny blik, dolne przyciemnienie, poświata). */
  sheen?: boolean;
}) {
  return (
    <>
      {Platform.OS === 'web' && blur ? (
        // Na webie BlurView rozmywa najwyżej o 20 px – rozmycie wprost w CSS (z falowaniem w Chrome).
        // borderRadius: 'inherit' (13.12.2026, ze zrzutu właściciela): w Chrome warstwa z backdrop-filter (z falowaniem SVG) nie była
        // przycinana zaokrągleniem rodzica – przy rogach kafelków widać było ciemne, kwadratowe kontury.
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, webBlur(blur, saturate, brightness), { borderRadius: 'inherit' } as object]} />
      ) : (
        <BlurView intensity={blur ? Math.min(100, blur * 5) : intensity} tint="dark" style={StyleSheet.absoluteFill} />
      )}
      <GlassTint tint={tint} />
      {sheen ? (Platform.OS === 'web' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { boxShadow: LIQUID_INSET, borderRadius: 'inherit' } as object]} />
      ) : (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.10)']}
            locations={[0, 0.08, 0.85, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View pointerEvents="none" style={styles.nativeTopGlint} />
        </>
      )) : null}
    </>
  );
}

/** Chrome / Edge / Samsung Internet (Blink) – tylko one załamują tło filtrem SVG w backdrop-filter. */
const BLINK = Platform.OS === 'web' && typeof navigator !== 'undefined'
  && /Chrome\/|Chromium\/|SamsungBrowser\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
const REFRACTION_ID = 'nexo-liquid';

/** Wstawia raz do strony ukryty filtr SVG falowania tła (feTurbulence + feDisplacementMap). */
function ensureRefraction(): boolean {
  if (!BLINK || typeof document === 'undefined') return false;
  if (document.getElementById(REFRACTION_ID)) return true;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML = `<filter id="${REFRACTION_ID}"><feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="2" result="noise"/>`
    + '<feDisplacementMap in="SourceGraphic" in2="noise" scale="12" xChannelSelector="R" yChannelSelector="G"/></filter>';
  (document.body ?? document.documentElement).appendChild(svg);
  return true;
}

function webBlur(px: number, saturate: number, brightness: number) {
  // wspólne szkło: rozmycie z „Liquid Glass” (zmienna CSS ustawiana w `glassPrefs`, zmiana bez przerysowania)
  const blur = px === GLASS_BLUR ? `var(--nexo-glass-blur, ${px}px)` : `${px}px`;
  // nasycenie wspólnego szkła też z „Liquid Glass” (15.12.2026: przy 180% pasek zakładek nad pomarańczowym dołem tła był jaskrawo pomarańczowy)
  const sat = px === GLASS_BLUR && saturate === 180 ? 'var(--nexo-glass-sat, 180%)' : `${saturate}%`;
  const filter = `blur(${blur}) saturate(${sat})${brightness !== 1 ? ` brightness(${brightness})` : ''}`;
  // -webkit- (Safari) bez filtra SVG – inaczej Safari mógłby nie rozmyć wcale.
  const refract = ensureRefraction() ? ` url(#${REFRACTION_ID})` : '';
  return { backdropFilter: filter + refract, WebkitBackdropFilter: filter } as unknown as ViewStyle;
}

/** Przezroczystość jednolitej ramki szkła (ta sama dookoła – góra, dół i boki). */
export const RIM_ALPHA = 0.35;

/** Ramka szkła: jeden jednolity, jasny kolor dookoła. */
export const glassRim = {
  borderWidth: 1,
  borderColor: `rgba(255,255,255,${RIM_ALPHA})`,
} as const;

/** Blik za kursorem / palcem na karcie (web): radialna poświata w miejscu wskaźnika, poza nim gaśnie. */
function usePointerGlint() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  if (Platform.OS !== 'web') return { handlers: {} as Partial<ViewProps>, glint: null };
  const el = () => ref.current as HTMLElement | null;
  const handlers = {
    onPointerMove: (e: { nativeEvent: { clientX: number; clientY: number }; currentTarget: unknown }) => {
      const node = el();
      const host = e.currentTarget as unknown as HTMLElement;
      if (!node || !host?.getBoundingClientRect) return;
      const r = host.getBoundingClientRect();
      const x = e.nativeEvent.clientX - r.left;
      const y = e.nativeEvent.clientY - r.top;
      node.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.05) 60%)`;
      node.style.opacity = '1';
    },
    onPointerLeave: () => { const node = el(); if (node) node.style.opacity = '0'; },
    onPointerUp: (e: { nativeEvent: { pointerType?: string } }) => {
      if (e.nativeEvent.pointerType !== 'mouse') { const node = el(); if (node) node.style.opacity = '0'; }
    },
  } as unknown as Partial<ViewProps>;
  const glint = <View ref={ref} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0, transition: 'opacity 0.25s ease' } as object]} />;
  return { handlers, glint };
}

/** Szklany element w stylu iOS 26: przezroczysty, rozmyty, z połyskiem i jasną krawędzią. */
export function GlassCard({ style, children, padded = true, intensity, tint, blur, ...rest }: ViewProps & { padded?: boolean; intensity?: number; tint?: string; blur?: number }) {
  const p = usePalette();
  const { handlers, glint } = usePointerGlint();
  return (
    <View {...handlers} {...rest} style={[styles.card, { borderColor: p.glassRim }, padded && styles.padded, style]}>
      <GlassFill intensity={intensity} tint={tint ?? p.glassTint} blur={blur} />
      {glint}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden', ...glassRim, ...LIQUID_SHADOW },
  nativeTopGlint: { position: 'absolute', top: 0, left: 12, right: 12, height: 1, backgroundColor: 'rgba(255,255,255,0.6)' },
  padded: { padding: space.lg },
});
