import { BlurView } from 'expo-blur';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, space } from '../theme/tokens';

/** Szklany element: półprzezroczysty, rozmyty, z cienką różową ramką. */
export function GlassCard({ style, children, padded = true, ...rest }: ViewProps & { padded?: boolean }) {
  return (
    <View {...rest} style={[styles.card, padded && styles.padded, style]}>
      <BlurView intensity={24} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' },
  padded: { padding: space.lg },
});
