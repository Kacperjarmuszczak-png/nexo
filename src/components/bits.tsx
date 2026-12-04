import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { t } from '../i18n';

/** Mały napis nad treścią: „POZNAJMY TWÓJ TYP”. */
export function Eyebrow({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <T variant="label">{children}</T>
      {right}
    </View>
  );
}

/** Cienki pasek postępu z opisem po prawej: „Pytanie 4 z 10”. */
export function ProgressRow({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={styles.progressRow} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}>
      <View style={[styles.track, { flex: 1 }]}>
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      <T variant="small" style={{ color: colors.textMuted }}>{label}</T>
    </View>
  );
}

/** Pasek dopasowania pod imieniem na karcie. */
export function SparkBar({ score, width = 190 }: { score: number; width?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: space.sm }} accessible accessibilityLabel={t('Dopasowanie: {score} procent', { score })}>
      <View style={[styles.track, { width, height: 5 }]}>
        <View style={[styles.fill, { width: `${score}%`, height: 5 }]} />
      </View>
      <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 15 }}>{t('{score}% dopasowania', { score })}</T>
    </View>
  );
}

export function IconCircle({ name, active, size = 44, color }: { name: IconName; active?: boolean; size?: number; color?: string }) {
  return (
    <View style={[styles.iconCircle, { width: size, height: size, borderRadius: size / 2 }, active && { backgroundColor: colors.glassStrong }]}>
      <Icon name={name} size={size * 0.45} color={color ?? colors.accent} />
    </View>
  );
}

/** Wiersz menu: ikona w kółku, tytuł, podpis, opcjonalny licznik. */
export function IconRow({ icon, title, subtitle, onPress, active, badge, style, subtitleColor }: {
  icon: IconName; title: string; subtitle?: string; onPress?: () => void; active?: boolean; badge?: number; style?: StyleProp<ViewStyle>;
  /** Jaśniejszy podpis na szkle nad zdjęciem (czytelność). */
  subtitleColor?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.iconRow, active && styles.iconRowActive, pressed && { opacity: 0.8 }, style]}
    >
      <IconCircle name={icon} active={active} />
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: font.semibold, fontSize: 17 }}>{title}</T>
        {subtitle ? <T variant="small" style={subtitleColor ? { color: subtitleColor } : null}>{subtitle}</T> : null}
      </View>
      {badge ? (
        <View style={styles.badge}>
          <T style={{ color: colors.textOnAccent, fontFamily: font.bold, fontSize: 13 }}>{badge}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Okrągły przycisk z ikoną (✕ / ♡ / wyślij). */
export function RoundButton({ icon, label, onPress, variant = 'glass', size = 48 }: { icon: IconName; label: string; onPress: () => void; variant?: 'glass' | 'accent'; size?: number }) {
  const accent = variant === 'accent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        accent ? { backgroundColor: colors.accent } : { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <Icon name={icon} size={size * 0.42} color={accent ? colors.textOnAccent : colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
  iconCircle: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: MIN_TOUCH + 20, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md },
  iconRowActive: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  badge: { minWidth: 28, height: 24, borderRadius: 12, paddingHorizontal: 8, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
