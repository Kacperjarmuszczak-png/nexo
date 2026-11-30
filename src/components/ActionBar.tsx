import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, space } from '../theme/tokens';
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

const BUTTON = 62;
const LABEL = 18;
const NO = colors.danger;
const YES = colors.accent;

/** Wysokość rzędu przycisków (kółko + podpis + odstępy) – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = BUTTON + LABEL + 6 + 8;

/**
 * Decyzja pod kartą (projekt 18 + neonowa ramka z 17, wybór właściciela 30.11.2026): dwa okrągłe szklane przyciski
 * (✕ czerwone, ♥ różowe) ze świecącą ramką i małym białym podpisem „Nie” / „Tak” pod spodem.
 */
export function ActionBar({ onNo, onYes, onUndo, noLabel = 'Nie', yesLabel = 'Tak' }: Props) {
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
          <GlassFill />
          <Icon name="undo" size={20} color={colors.text} strokeWidth={2} />
        </Pressable>
      ) : null}
      <NeonButton color={NO} label={noLabel} a11y={`${noLabel} – pomiń tę osobę`} onPress={onNo} icon="x" />
      <NeonButton color={YES} label={yesLabel} a11y={`${yesLabel} – daj iskrę`} onPress={onYes} icon="heart" />
    </View>
  );
}

function NeonButton({ color, label, a11y, onPress, icon }: { color: string; label: string; a11y: string; onPress: () => void; icon: 'x' | 'heart' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} hitSlop={6} style={styles.item}>
      {({ pressed }) => (
        <>
          <View style={[styles.circle, { borderColor: color, shadowColor: color }, pressed && styles.pressed]}>
            <View style={styles.clip}>
              <GlassFill />
            </View>
            <Icon name={icon} size={icon === 'heart' ? 26 : 24} color={color} strokeWidth={2.4} filled={icon === 'heart'} />
          </View>
          <T style={styles.label} numberOfLines={1}>{label}</T>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 60, paddingVertical: 4, width: '100%' },
  item: { alignItems: 'center', gap: 6 },
  circle: {
    width: BUTTON, height: BUTTON, borderRadius: BUTTON / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    // Neonowa poświata wokół obrysu.
    shadowOpacity: 0.9, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8,
  },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: BUTTON / 2, overflow: 'hidden' },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: LABEL, color: 'rgba(255,255,255,0.86)', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  undo: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', ...glassRim,
  },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.9 },
});
