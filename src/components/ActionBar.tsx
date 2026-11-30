import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, space } from '../theme/tokens';
import { GlassFill } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';

interface Props {
  onNo: () => void;
  onYes: () => void;
  /** Cofnięcie ostatniej decyzji – mały przycisk pośrodku (nieaktywny, gdy nie ma czego cofnąć). */
  onUndo?: () => void;
  canUndo?: boolean;
  noLabel?: string;
  yesLabel?: string;
}

const BUTTON = 62;
const SMALL = 46;
const LABEL = 18;
const NO = colors.danger;
const YES = colors.accent;
const UNDO = colors.sun;

/** Wysokość rzędu przycisków (kółko + podpis + odstępy) – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = BUTTON + LABEL + 6 + 8;

/**
 * Decyzja pod kartą (projekt 18 + neonowa ramka z 17, wybór właściciela 30.11.2026): dwa okrągłe szklane przyciski
 * (✕ czerwone, ♥ różowe) ze świecącą ramką i małym białym podpisem „Nie” / „Tak” pod spodem.
 * Pośrodku mniejszy przycisk „Cofnij” (bursztynowy) – cofa ostatnią decyzję.
 */
export function ActionBar({ onNo, onYes, onUndo, canUndo = false, noLabel = 'Nie', yesLabel = 'Tak' }: Props) {
  return (
    <View style={styles.row}>
      <NeonButton color={NO} label={noLabel} a11y={`${noLabel} – pomiń tę osobę`} onPress={onNo} icon="x" />
      {onUndo ? (
        <NeonButton color={UNDO} label="Cofnij" a11y="Cofnij ostatnią decyzję" onPress={onUndo} icon="undo" size={SMALL} disabled={!canUndo} />
      ) : null}
      <NeonButton color={YES} label={yesLabel} a11y={`${yesLabel} – daj iskrę`} onPress={onYes} icon="heart" />
    </View>
  );
}

function NeonButton({ color, label, a11y, onPress, icon, size = BUTTON, disabled }: { color: string; label: string; a11y: string; onPress: () => void; icon: 'x' | 'heart' | 'undo'; size?: number; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[styles.item, disabled && styles.disabled]}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, borderColor: color, shadowColor: color }, pressed && styles.pressed]}>
            <View style={[styles.clip, { borderRadius: size / 2 }]}>
              <GlassFill />
            </View>
            <Icon name={icon} size={icon === 'heart' ? 26 : icon === 'undo' ? 20 : 24} color={color} strokeWidth={2.4} filled={icon === 'heart'} />
          </View>
          <T style={styles.label} numberOfLines={1}>{label}</T>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 34, paddingVertical: 4, width: '100%' },
  item: { alignItems: 'center', gap: 6 },
  circle: {
    borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    // Neonowa poświata wokół obrysu.
    shadowOpacity: 0.9, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8,
  },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: LABEL, color: 'rgba(255,255,255,0.86)', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  disabled: { opacity: 0.35 },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.9 },
});
