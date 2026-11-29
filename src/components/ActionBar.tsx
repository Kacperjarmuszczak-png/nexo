import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, radius, space } from '../theme/tokens';
import { GlassFill, glassRim } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';

interface Props {
  onNo: () => void;
  onYes: () => void;
  /** Cofnięcie ostatniej decyzji (tylko profile przykładowe) – mały okrągły przycisk z lewej. */
  onUndo?: () => void;
  noLabel?: string;
  yesLabel?: string;
}

const BUTTON_HEIGHT = 58;

/** Wysokość rzędu przycisków (z odstępami) – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = BUTTON_HEIGHT + 8;

/** Dwa szerokie przyciski pod kartą (styl edytorialny): „✕ Pomiń” (szkło) i „♥ Iskra” (różowo-brzoskwiniowy). */
export function ActionBar({ onNo, onYes, onUndo, noLabel = 'Pomiń', yesLabel = 'Iskra' }: Props) {
  return (
    <View style={styles.row}>
      {onUndo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cofnij"
          onPress={onUndo}
          hitSlop={4}
          style={({ pressed }) => [styles.undo, pressed && styles.pressed]}
        >
          <GlassFill blur={30} tint="rgba(150,140,145,0.14)" />
          <Icon name="undo" size={20} color={colors.text} strokeWidth={2} />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={noLabel}
        onPress={onNo}
        style={({ pressed }) => [styles.button, styles.no, pressed && styles.pressed]}
      >
        <GlassFill blur={30} tint="rgba(150,140,145,0.14)" />
        <Icon name="x" size={20} color={colors.text} strokeWidth={2.2} />
        <T style={styles.noText} numberOfLines={1}>{noLabel}</T>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={yesLabel}
        onPress={onYes}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <LinearGradient colors={[colors.accent, colors.accent2]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[StyleSheet.absoluteFill, styles.gradient]} />
        <Icon name="heart" size={20} color={colors.textOnAccent} strokeWidth={2.2} filled />
        <T style={styles.yesText} numberOfLines={1}>{yesLabel}</T>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.xs, width: '100%', maxWidth: 520, alignSelf: 'center' },
  button: {
    flex: 1, height: BUTTON_HEIGHT, borderRadius: radius.md, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
  },
  gradient: { borderRadius: radius.md },
  no: { ...glassRim },
  undo: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', ...glassRim,
  },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  noText: { fontFamily: font.bold, fontSize: 17, color: colors.text },
  yesText: { fontFamily: font.bold, fontSize: 17, color: colors.textOnAccent },
});
