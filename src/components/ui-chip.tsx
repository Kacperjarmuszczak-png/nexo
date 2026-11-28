import { Pressable, StyleSheet } from 'react-native';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { T } from './Text';

/** Pigułka/chip. Z onPress działa jak przełącznik; bez – jako etykieta. */
export function Chip({ label, selected, onPress, disabled, small }: { label: string; selected: boolean; onPress?: () => void; disabled?: boolean; small?: boolean }) {
  const interactive = !!onPress;
  return (
    <Pressable
      accessibilityRole={interactive ? 'checkbox' : 'text'}
      accessibilityState={interactive ? { checked: selected, disabled } : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || !interactive}
      style={[styles.chip, small && styles.small, selected && styles.on, disabled && { opacity: 0.45 }]}
    >
      <T style={{ color: colors.text, fontFamily: selected ? font.semibold : font.medium, fontSize: small ? 14 : 15 }}>{label}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: MIN_TOUCH, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glass, justifyContent: 'center', alignItems: 'center',
  },
  small: { minHeight: 36, paddingHorizontal: space.md },
  on: { borderColor: colors.accent, borderWidth: 1.5, backgroundColor: 'rgba(255,125,176,0.16)' },
});
