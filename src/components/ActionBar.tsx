import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { font } from '../theme/tokens';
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

const BUTTON = 70;
const SMALL = 50;
const LABEL = 18;
/** Różowy „Tak” – serce i aktywna zakładka (Liquid Glass, 3.12.2026). */
export const YES_PINK = '#FF6BB5';

/** Wygląd jednego przycisku: obwódka, poświata (web: wprost w CSS, telefon: cień) i kolor ikony. */
interface Look {
  ring: string;
  glow: string;
  shadow: string;
  icon: string;
  /** Szkło przycisku (web: backdrop-filter). */
  blur: number;
  tint: string;
}

const NO: Look = {
  ring: 'rgba(255,92,92,0.9)',
  glow: '0 0 18px rgba(255, 92, 92, 0.55), inset 0 0 10px rgba(255, 92, 92, 0.25)',
  shadow: 'rgb(255,92,92)',
  icon: '#FFFFFF',
  blur: 22,
  tint: 'rgba(12,10,12,0.22)',
};
const YES: Look = {
  ring: 'rgba(255,105,180,0.9)',
  glow: '0 0 20px rgba(255, 105, 180, 0.6), inset 0 0 10px rgba(255, 105, 180, 0.25)',
  shadow: 'rgb(255,105,180)',
  icon: YES_PINK,
  blur: 22,
  tint: 'rgba(12,10,12,0.22)',
};
/** „Cofnij”: mniejsze i subtelniejsze szkło, złocisto-bursztynowy pierścień. */
const UNDO: Look = {
  ring: 'rgba(255,185,65,0.45)',
  glow: '0 0 12px rgba(255, 185, 65, 0.45), inset 0 0 8px rgba(255, 185, 65, 0.18)',
  shadow: 'rgb(255,185,65)',
  icon: '#FFD58A',
  blur: 16,
  tint: 'rgba(255,255,255,0.06)',
};

/** Wysokość rzędu przycisków (kółko + podpis + odstępy) – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = BUTTON + LABEL + 6 + 8;

/**
 * Decyzja pod kartą w stylu Liquid Glass (3.12.2026): dwa duże okrągłe szklane przyciski – „Nie” z koralowo-czerwoną
 * obwódką i poświatą (białe ✕), „Tak” z różowo-malinową (pełne różowe serce) – i mniejszy „Cofnij” pośrodku
 * z bursztynowym pierścieniem, osadzony niżej (cofa ostatnią decyzję). Pod każdym biały podpis z cieniem.
 */
export function ActionBar({ onNo, onYes, onUndo, canUndo = false, noLabel = 'Nie', yesLabel = 'Tak' }: Props) {
  return (
    <View style={styles.row}>
      <GlassButton look={NO} label={noLabel} a11y={`${noLabel} – pomiń tę osobę`} onPress={onNo} icon="x" />
      {onUndo ? (
        <GlassButton look={UNDO} label="Cofnij" a11y="Cofnij ostatnią decyzję" onPress={onUndo} icon="undo" size={SMALL} disabled={!canUndo} />
      ) : null}
      <GlassButton look={YES} label={yesLabel} a11y={`${yesLabel} – daj iskrę`} onPress={onYes} icon="heart" />
    </View>
  );
}

function GlassButton({ look, label, a11y, onPress, icon, size = BUTTON, disabled }: { look: Look; label: string; a11y: string; onPress: () => void; icon: 'x' | 'heart' | 'undo'; size?: number; disabled?: boolean }) {
  const small = size < BUTTON;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[styles.item, WEB_TOUCH, disabled && styles.disabled]}
    >
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.circle,
              { width: size, height: size, borderRadius: size / 2, borderColor: look.ring, borderWidth: small ? 1.5 : 2, shadowColor: look.shadow, shadowOpacity: small ? 0.5 : 0.75 },
              webGlow(look.glow),
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.clip, { borderRadius: size / 2 }]}>
              <GlassFill blur={look.blur} saturate={160} brightness={1} tint={look.tint} sheen={!small} />
            </View>
            <Icon
              name={icon}
              size={icon === 'heart' ? 30 : icon === 'undo' ? 21 : 26}
              color={look.icon}
              strokeWidth={icon === 'heart' ? 1.6 : 2.6}
              filled={icon === 'heart'}
            />
          </View>
          <T style={styles.label} numberOfLines={1}>{label}</T>
        </>
      )}
    </Pressable>
  );
}

/** Web: poświata wprost w CSS (na telefonie – cień w kolorze obwódki). */
function webGlow(glow: string): ViewStyle | null {
  if (Platform.OS !== 'web') return null;
  return { boxShadow: glow } as unknown as ViewStyle;
}

/** Web / Safari na iOS: płynne ugięcie, bez zaznaczania tekstu i bez szarego podświetlenia dotyku. */
const WEB_TOUCH = (Platform.OS === 'web'
  ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', WebkitTouchCallout: 'none', cursor: 'pointer' }
  : null) as unknown as ViewStyle;
const WEB_TRANSITION = (Platform.OS === 'web'
  ? { transitionProperty: 'transform, opacity, box-shadow', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' }
  : null) as unknown as ViewStyle;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 34, paddingVertical: 4, width: '100%' },
  item: { alignItems: 'center', gap: 6 },
  circle: {
    alignItems: 'center', justifyContent: 'center',
    shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 8,
    ...WEB_TRANSITION,
  },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  label: {
    fontFamily: font.semibold, fontSize: 13, lineHeight: LABEL, color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 },
  },
  disabled: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.95 }], opacity: 0.92 },
});
