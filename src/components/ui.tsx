import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View, type TextInputProps, type ViewStyle, type StyleProp } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlowBackground } from './GlowBackground';
import { T } from './Text';

export const FOOTER_TEXT = '© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.';

export function Footer() {
  return <T variant="small" style={{ textAlign: 'center', marginTop: space.xl }}>{FOOTER_TEXT}</T>;
}

/** Ekran z tłem, bezpiecznymi marginesami i opcjonalnym przewijaniem. */
export function Screen({ children, scroll = true, style, bottomInset = 0 }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; bottomInset?: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <GlowBackground />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {scroll ? (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space.xxl + bottomInset }, style]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, { flex: 1, paddingBottom: space.lg + bottomInset }, style]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

export function Field({ label, hint, ...rest }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <T variant="label">{label}</T>
      <TextInput
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        accessibilityHint={hint}
        {...rest}
        style={[styles.input, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, rest.style]}
      />
      {hint ? <T variant="small">{hint}</T> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, disabled }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipOn, disabled && { opacity: 0.45 }]}
    >
      <T style={{ color: selected ? colors.textOnAccent : colors.text, fontFamily: font.medium }}>{label}</T>
    </Pressable>
  );
}

export function Checkbox({ checked, onChange, children, label }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} onPress={() => onChange(!checked)} style={styles.checkRow}>
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <T style={{ color: colors.textOnAccent, fontFamily: font.bold }}>✓</T> : null}</View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function ToggleRow({ label, description, value, onChange, disabled }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <T>{label}</T>
        {description ? <T variant="small">{description}</T> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: '#5a3442' }}
        thumbColor={colors.text}
      />
    </View>
  );
}

export function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ gap: space.xs }} accessible accessibilityLabel={`${label}: ${value} procent`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T>{label}</T>
        <T style={{ color: colors.accent2, fontFamily: font.semibold }}>{value}%</T>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.max(2, Math.min(100, value))}%` }]} />
      </View>
    </View>
  );
}

export function ProgressCounter({ current, total, label }: { current: number; total: number; label?: string }) {
  return (
    <View style={{ gap: space.xs }} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: current }} accessibilityLabel={label ?? 'Postęp'}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T variant="label">{label ?? 'Postęp'}</T>
        <T style={{ fontFamily: font.semibold }}>{current} / {total}</T>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${(current / total) * 100}%` }]} />
      </View>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <T accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ color: colors.danger }}>{children}</T>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', gap: space.md, alignItems: 'center' }, style]}>{children}</View>;
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <T variant="label">{label}</T>
      <Row style={{ gap: space.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: mniej`} onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn}>
          <T variant="heading">−</T>
        </Pressable>
        <T variant="heading" style={{ minWidth: 36, textAlign: 'center' }} accessibilityLabel={`${label}: ${value}`}>{value}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: więcej`} onPress={() => onChange(Math.min(max, value + 1))} style={styles.stepBtn}>
          <T variant="heading">+</T>
        </Pressable>
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  input: {
    minHeight: MIN_TOUCH + 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    color: colors.text, paddingHorizontal: space.lg, paddingVertical: space.md, fontFamily: font.regular, fontSize: 16,
  },
  chip: {
    minHeight: MIN_TOUCH, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glass, justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: space.xs },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: colors.accent },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 8 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  stepBtn: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    alignItems: 'center', justifyContent: 'center',
  },
});
