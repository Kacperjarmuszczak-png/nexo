import { ActivityIndicator, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { T } from './Text';
import { usePalette } from '../theme/palette';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  variant?: Variant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Zaokrąglony przycisk; zawsze co najmniej 44 px wysokości. */
export function Button({ title, variant = 'primary', loading, disabled, style, ...rest }: Props) {
  const isDisabled = disabled || loading;
  const p = usePalette();
  const themed = variant === 'primary' ? { backgroundColor: p.accent } : variant === 'secondary' ? { backgroundColor: p.glass, borderColor: p.glassBorder } : variant === 'danger' ? { borderColor: p.danger } : null;
  const textColor = variant === 'primary' ? p.textOnAccent : variant === 'danger' ? p.danger : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      hitSlop={6}
      disabled={isDisabled}
      style={({ pressed }) => [styles.base, styles[variant], themed, pressed && styles.pressed, isDisabled && styles.disabled, style]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <T style={[styles.text, { color: textColor }]}>{title}</T>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: MIN_TOUCH + 8, minWidth: MIN_TOUCH, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.danger },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.5 },
  text: { fontFamily: font.semibold, fontSize: 16 },
});
