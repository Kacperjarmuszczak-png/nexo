import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { radius, space } from '../theme/tokens';

/**
 * Warstwy „płynnego szkła” w stylu iOS 26 do włożenia w dowolny kontener z overflow: hidden:
 * rozmycie tła z podbitym nasyceniem, połysk wpadający od góry i delikatne odbicie przy dolnej krawędzi.
 */
export function GlassFill({ intensity = 40, tint = 'rgba(20,10,14,0.22)' }: { intensity?: number; tint?: string }) {
  return (
    <>
      <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.06)']}
        locations={[0, 0.32, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
    </>
  );
}

/** Ramka szkła: jaśniejsza u góry (światło), ciemniejsza po bokach, lekkie odbicie na dole. */
export const glassRim = {
  borderWidth: 1,
  borderTopColor: 'rgba(255,255,255,0.38)',
  borderLeftColor: 'rgba(255,255,255,0.16)',
  borderRightColor: 'rgba(255,255,255,0.16)',
  borderBottomColor: 'rgba(255,255,255,0.24)',
} as const;

/** Szklany element w stylu iOS 26: przezroczysty, rozmyty, z połyskiem i jasną krawędzią. */
export function GlassCard({ style, children, padded = true, intensity, tint, ...rest }: ViewProps & { padded?: boolean; intensity?: number; tint?: string }) {
  return (
    <View {...rest} style={[styles.card, padded && styles.padded, style]}>
      <GlassFill intensity={intensity} tint={tint} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden', ...glassRim },
  padded: { padding: space.lg },
});
