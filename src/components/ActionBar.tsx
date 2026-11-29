import { Pressable, StyleSheet, View } from 'react-native';
import { colors, space } from '../theme/tokens';
import { Icon, type IconName } from './Icon';

interface Props {
  onNo: () => void;
  onYes: () => void;
  onUndo?: () => void;
  onInfo?: () => void;
  noLabel?: string;
  yesLabel?: string;
}

/** Wysokość rzędu przycisków (największy przycisk + odstępy) – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = 66 + 8;

/** Rząd okrągłych przycisków pod kartą: cofnij · nie · podobieństwo · tak. */
export function ActionBar({ onNo, onYes, onUndo, onInfo, noLabel = 'Nie mój typ', yesLabel = 'Mój typ' }: Props) {
  return (
    <View style={styles.row}>
      <Round icon="undo" label="Cofnij" size={48} onPress={onUndo} color={colors.accent2} />
      <Round icon="x" label={noLabel} size={66} onPress={onNo} color={colors.text} big />
      <Round icon="star" label="Zobacz podobieństwo" size={48} onPress={onInfo} color={colors.accent2} />
      <Round icon="heart" label={yesLabel} size={66} onPress={onYes} color={colors.accent} big filled />
    </View>
  );
}

function Round({ icon, label, size, onPress, color, big, filled }: { icon: IconName; label: string; size: number; onPress?: () => void; color: string; big?: boolean; filled?: boolean }) {
  const disabled = !onPress;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        big && styles.big,
        disabled && { opacity: 0.35 },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}
    >
      <Icon name={icon} size={size * (big ? 0.42 : 0.4)} color={color} strokeWidth={big ? 2.6 : 2} filled={filled} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingVertical: space.xs },
  round: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,14,24,0.75)', borderWidth: 1, borderColor: colors.glassBorder },
  big: { backgroundColor: 'rgba(40,14,24,0.9)', borderColor: 'rgba(255,190,214,0.32)' },
});
