import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View, type TextInputProps, type ViewStyle, type StyleProp } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlowBackground } from './GlowBackground';
import { HeaderPill } from './HeaderPill';
import { TAB_BAR_SPACE } from './TabBar';
export { Chip } from './ui-chip';
import { T } from './Text';

export const FOOTER_TEXT = '© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.';

export function Footer() {
  return <T variant="small" style={{ textAlign: 'center', marginTop: space.sm, fontSize: 12 }}>{FOOTER_TEXT}</T>;
}

/**
 * Ekran: tło z poświatą, górna pigułka „Nexo · widok”, treść (przewijana) i opcjonalna stopka
 * przypięta do dołu (np. „Dalej”). `tabBar` zostawia miejsce na pływający pasek zakładek.
 */
export function Screen({ children, header, menu = true, footer, scroll = true, style, tabBar = false }: {
  children: ReactNode; header?: string; menu?: boolean; footer?: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; tabBar?: boolean;
}) {
  const bottom = tabBar ? TAB_BAR_SPACE : 0;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <GlowBackground />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {header ? <View style={styles.header}><HeaderPill title={header} menu={menu} /></View> : null}
        {scroll ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.content, { paddingBottom: space.xl + (footer ? 0 : bottom) }, style]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, { flex: 1, paddingBottom: space.md + (footer ? 0 : bottom) }, style]}>{children}</View>
        )}
        {footer ? <View style={[styles.footer, { paddingBottom: (tabBar ? space.md : space.sm) + bottom }]}>{footer}</View> : null}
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
        <T style={{ fontSize: 17 }}>{label}</T>
        <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 17 }}>{value}%</T>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.max(2, Math.min(100, value))}%` }]} />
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
  header: { paddingTop: space.md, paddingBottom: space.sm, paddingHorizontal: space.lg },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg, width: '100%', maxWidth: 520, alignSelf: 'center' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: 520, alignSelf: 'center', gap: space.sm },
  input: {
    minHeight: MIN_TOUCH + 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    color: colors.text, paddingHorizontal: space.lg, paddingVertical: space.md, fontFamily: font.regular, fontSize: 16,
  },
  checkRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: space.xs },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: colors.accent },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 8 },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  stepBtn: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    alignItems: 'center', justifyContent: 'center',
  },
});
