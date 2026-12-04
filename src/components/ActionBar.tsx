import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { GlassFill } from './GlassCard';
import { Icon } from './Icon';
import { t } from '../i18n';

interface Props {
  onNo: () => void;
  onYes: () => void;
  /** Cofnięcie ostatniej decyzji – mały przycisk pośrodku (wyszarzona ikona, gdy nie ma czego cofnąć). */
  onUndo?: () => void;
  canUndo?: boolean;
  noLabel?: string;
  yesLabel?: string;
}

const BUTTON = 66;
const SMALL = 50;
/** Różowe serce „Tak” (Liquid Glass, 3.12.2026). */
export const YES_PINK = '#FF6BB5';

/** Wysokość rzędu przycisków – do układania opisu nad nim. */
export const ACTION_BAR_HEIGHT = BUTTON + 8;

/**
 * Decyzja pod kartą w stylu Liquid Glass z iOS 26 (wzór właściciela 3.12.2026): okrągłe, neutralne szklane
 * przyciski bez neonu – rozmyte zdjęcie pod spodem, cienka jasna krawędź i połysk od góry. Pełne ikony:
 * grube białe ✕, różowe serce. Pośrodku mniejszy „Cofnij” (ikona szara, gdy nie ma czego cofnąć). Bez podpisów –
 * nazwy są w etykietach dostępności.
 */
export function ActionBar({ onNo, onYes, onUndo, canUndo = false, noLabel, yesLabel }: Props) {
  return (
    <View style={styles.row}>
      <GlassButton a11y={t('{label} – pomiń tę osobę', { label: noLabel ?? t('Nie') })} onPress={onNo}>
        <Icon name="x" size={30} color="#FFFFFF" strokeWidth={4} />
      </GlassButton>
      {onUndo ? (
        <GlassButton a11y={t('Cofnij ostatnią decyzję')} onPress={onUndo} size={SMALL} disabled={!canUndo}>
          <Icon name="undo" size={22} color={canUndo ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.32)'} strokeWidth={2.8} />
        </GlassButton>
      ) : null}
      <GlassButton a11y={t('{label} – jest dopasowanie', { label: yesLabel ?? t('Tak') })} onPress={onYes}>
        <Icon name="heart" size={32} color={YES_PINK} strokeWidth={1.2} filled />
      </GlassButton>
    </View>
  );
}

function GlassButton({ a11y, onPress, size = BUTTON, disabled, children }: { a11y: string; onPress: () => void; size?: number; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={WEB_TOUCH}
    >
      {({ pressed }) => (
        <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, WEB_GLASS, pressed && styles.pressed]}>
          <View style={[styles.clip, { borderRadius: size / 2 }]}>
            <GlassFill blur={22} saturate={160} brightness={1.05} tint="rgba(255,255,255,0.10)" />
          </View>
          {children}
        </View>
      )}
    </Pressable>
  );
}

const web = <S,>(style: object): S => (Platform.OS === 'web' ? style : null) as unknown as S;
/** Web / Safari na iOS: bez zaznaczania tekstu i szarego podświetlenia dotyku. */
const WEB_TOUCH = web<ViewStyle>({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', WebkitTouchCallout: 'none', cursor: 'pointer' });
/** Krawędź szkła: jasne światło u góry, ciemny obrys na zewnątrz i miękki cień pod spodem. */
const WEB_GLASS = web<ViewStyle>({
  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.28), inset 0 -1px 1px rgba(255,255,255,0.06), 0 0 0 0.5px rgba(0,0,0,0.55), 0 6px 18px rgba(0,0,0,0.28)',
  transitionProperty: 'transform', transitionDuration: '160ms', transitionTimingFunction: 'ease-out',
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, paddingVertical: 4, width: '100%' },
  circle: {
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.30)',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 6,
  },
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  pressed: { transform: [{ scale: 0.95 }] },
});
