import { LinearGradient } from 'expo-linear-gradient';
import { Children, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { font, space } from '../theme/tokens';
import { T } from './Text';

/**
 * Formularz w stylu A z artefaktu „Nexo – nowe wejście na /testy (A–C)” (6.12.2026): pola w zaokrąglonych grupach
 * jak w ustawieniach iPhone'a, przełącznik segmentowy, suwaki i złoty przycisk z gradientem. Używa /testy.
 */

const ROW_H = 52;
const GROUP_BG = 'rgba(255,255,255,0.06)';
const GROUP_BORDER = 'rgba(255,255,255,0.09)';
const DIVIDER = 'rgba(255,255,255,0.07)';

/** Nagłówek grupy (wersaliki, szary) nad zaokrągloną grupą. */
export function GroupTitle({ children }: { children: string }) {
  return <T style={{ fontSize: 13, letterSpacing: 0.3, color: '#8e877c', paddingLeft: space.lg, textTransform: 'uppercase' }}>{children}</T>;
}

/** Podpowiedź pod grupą. */
export function GroupNote({ children, tone = 'muted' }: { children: string; tone?: 'muted' | 'ok' }) {
  return <T style={{ fontSize: 13, lineHeight: 18, color: tone === 'ok' ? colors.success : '#8e877c', paddingHorizontal: space.lg }}>{children}</T>;
}

/** Zaokrąglona grupa wierszy z cienkimi liniami między nimi. */
export function Group({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={{ borderRadius: 20, backgroundColor: GROUP_BG, borderWidth: 1, borderColor: GROUP_BORDER, overflow: 'hidden' }}>
      {rows.map((row, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: DIVIDER } : undefined}>{row}</View>
      ))}
    </View>
  );
}

/** Wiersz z etykietą po lewej i polem po prawej (multiline: etykieta nad polem). */
export function InputRow({ label, multiline, ...rest }: TextInputProps & { label: string }) {
  const input = (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor="#8e877c"
      multiline={multiline}
      numberOfLines={multiline ? 3 : undefined}
      {...rest}
      style={[{ flex: 1, color: colors.text, fontFamily: font.regular, fontSize: 16, paddingVertical: 0 }, multiline && { minHeight: 66, maxHeight: 110, textAlignVertical: 'top' }]}
    />
  );
  if (multiline) {
    return (
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: 6 }}>
        <T style={{ fontSize: 16, color: colors.text }}>{label}</T>
        {input}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, height: ROW_H }}>
      <T style={{ width: 88, fontSize: 16, color: colors.text }}>{label}</T>
      {input}
    </View>
  );
}

/** Przełącznik segmentowy (np. iPhone / Android / Przeglądarka). */
export function Segmented<K extends string>({ options, value, onChange, label }: { options: { id: K; label: string }[]; value: K | null; onChange: (id: K) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2, padding: 3, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.07)' }}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.id)}
            style={{ flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#3a3427' : 'transparent', shadowColor: '#000', shadowOpacity: on ? 0.35 : 0, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}
          >
            <T numberOfLines={1} style={{ fontSize: 14, fontFamily: on ? font.semibold : font.medium, color: on ? colors.text : colors.textMuted }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Wiersz z suwakiem jak w iOS (złoty, gdy włączony). */
export function SwitchRow({ value, onChange, label, children }: { value: boolean; onChange: (v: boolean) => void; label: string; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 10, minHeight: ROW_H }}
    >
      <View style={{ flex: 1 }}>{children}</View>
      <View style={{ width: 51, height: 31, borderRadius: 16, padding: 2, backgroundColor: value ? colors.accent : 'rgba(255,255,255,0.16)', alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }} />
      </View>
    </Pressable>
  );
}

/** Złoty przycisk z gradientem (główna akcja). */
export function GoldButton({ title, onPress, disabled, loading }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }} onPress={onPress} disabled={disabled || loading}
      style={{ opacity: disabled ? 0.45 : 1 }}>
      <LinearGradient colors={['#e2bd6f', '#c39340']} style={{ height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' }}>
        {loading ? <ActivityIndicator color="#1a1408" /> : <T style={{ fontFamily: font.bold, fontSize: 17, color: '#1a1408' }}>{title}</T>}
      </LinearGradient>
    </Pressable>
  );
}

/** Link tekstowy pod przyciskiem (złoty albo szary), wyśrodkowany. */
export function TextLink({ title, onPress, muted = false }: { title: string; onPress: () => void; muted?: boolean }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={title} onPress={onPress} hitSlop={8} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
      <T style={{ fontSize: 15, fontFamily: muted ? font.regular : font.semibold, color: muted ? colors.textMuted : colors.accent }}>{title}</T>
    </Pressable>
  );
}
