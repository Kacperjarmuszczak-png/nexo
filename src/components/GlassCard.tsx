import { BlurView } from 'expo-blur';
import { LinearGradient } from './Gradient';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import { radius, space } from '../theme/tokens';
import { usePalette } from '../theme/palette';

/**
 * Warstwy „płynnego szkła” w stylu iOS 26 do włożenia w dowolny kontener z overflow: hidden:
 * rozmycie tła z podbitym nasyceniem, połysk wpadający od góry i delikatne odbicie przy dolnej krawędzi.
 */
/**
 * Odcień szkła. Od 12.12.2026 („Czytelność”) ciemne śliwkowe zamiast 9% bieli – na jasnym zachodzie słońca
 * biały tekst i szare podpisy były słabo czytelne. Nazwa została, żeby nie zmieniać importów.
 */
export const LIGHT_TINT = 'rgba(26,10,20,0.42)';
/**
 * Jedno szkło w całej aplikacji (30.11.2026): pasek zakładek, przyciski, wyspa, pigułka, karty i komunikaty
 * mają to samo rozmycie i tę samą jasność. Nie nadpisuj tint/blur w pojedynczych miejscach.
 */
export const GLASS_BLUR = 30;

export function GlassFill({ intensity = 40, tint = LIGHT_TINT, blur = GLASS_BLUR, saturate = 160, brightness = 0.95, sheen = true }: {
  intensity?: number; tint?: string; blur?: number;
  /** Tylko web: nasycenie i jasność tła pod szkłem (CSS backdrop-filter). */
  saturate?: number; brightness?: number;
  /** Połysk od góry i odbicie przy dolnej krawędzi. */
  sheen?: boolean;
}) {
  return (
    <>
      {Platform.OS === 'web' && blur ? (
        // Na webie BlurView rozmywa najwyżej o 20 px – mocniejsze rozmycie (jak w pasku iOS 26) wprost w CSS.
        <View style={[StyleSheet.absoluteFill, webBlur(blur, saturate, brightness)]} />
      ) : (
        <BlurView intensity={blur ? Math.min(100, blur * 5) : intensity} tint="dark" style={StyleSheet.absoluteFill} />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      {sheen ? <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.05)']}
        locations={[0, 0.32, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      /> : null}
    </>
  );
}

function webBlur(px: number, saturate: number, brightness: number) {
  const filter = `blur(${px}px) saturate(${saturate}%)${brightness !== 1 ? ` brightness(${brightness})` : ''}`;
  return { backdropFilter: filter, WebkitBackdropFilter: filter } as unknown as ViewStyle;
}

/** Przezroczystość jednolitej ramki szkła (ta sama dookoła – góra, dół i boki). */
export const RIM_ALPHA = 0.34;

/** Ramka szkła: jeden jednolity, jasny kolor dookoła. */
export const glassRim = {
  borderWidth: 1,
  borderColor: `rgba(255,255,255,${RIM_ALPHA})`,
} as const;

/** Szklany element w stylu iOS 26: przezroczysty, rozmyty, z połyskiem i jasną krawędzią. */
export function GlassCard({ style, children, padded = true, intensity, tint, blur, ...rest }: ViewProps & { padded?: boolean; intensity?: number; tint?: string; blur?: number }) {
  const p = usePalette();
  return (
    <View {...rest} style={[styles.card, { borderColor: p.glassRim }, padded && styles.padded, style]}>
      <GlassFill intensity={intensity} tint={tint ?? p.glassTint} blur={blur} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden', ...glassRim },
  padded: { padding: space.lg },
});
