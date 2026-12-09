import { LinearGradient } from './Gradient';
import { View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { usePalette } from '../theme/palette';
import { font, radius, space } from '../theme/tokens';
import { T } from './Text';

/** Róż ze strony /o-nexo (dopasowanie). */
const PINK = '#F06AAE';
const PINK_DARK = '#2A0816';

/**
 * Wejście na /testy (6.12.2026, wariant B z artefaktu „Nexo – nowe wejście na /testy (A–C)”, z telefonem z wariantu C):
 * wizualizacja jak na /o-nexo – telefon wystający od dołu z kartą osoby i procentem dopasowania, wokół dymki
 * (wspólne zainteresowanie, cecha z quizu, „Dopasowanie!”), pod spodem nagłówek, trzy kroki i daty testów.
 * Postać na karcie to tylko ilustracja.
 */
export function TestyHero() {
  const colors = usePalette();
  return (
    <View style={{ gap: space.xl }}>
      <View
        accessibilityRole="image"
        accessibilityLabel="Ilustracja: telefon z kartą osoby i 93% dopasowania, obok dymki „wspólne: góry”, „Zaufanie · podobnie” i „Dopasowanie!”"
        style={{ height: 300, borderRadius: 28, overflow: 'hidden', backgroundColor: 'rgba(10,4,8,0.55)', borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'flex-end' }}
      >
        {/* poświata za telefonem */}
        <Svg width={340} height={240} style={{ position: 'absolute', bottom: -40, alignSelf: 'center' }} pointerEvents="none">
          <Defs>
            <RadialGradient id="testy-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={PINK} stopOpacity={0.32} />
              <Stop offset="0.55" stopColor={colors.accent} stopOpacity={0.14} />
              <Stop offset="1" stopColor="#0a0408" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={170} cy={120} rx={170} ry={120} fill="url(#testy-glow)" />
        </Svg>
        {/* telefon */}
        <View style={{ width: 180, height: 250, borderTopLeftRadius: 34, borderTopRightRadius: 34, backgroundColor: '#050505', paddingTop: 9, paddingHorizontal: 9, borderWidth: 1, borderBottomWidth: 0, borderColor: 'rgba(255,255,255,0.14)' }}>
          <LinearGradient
            colors={['#F4A58E', '#E8559C', PINK_DARK]}
            locations={[0, 0.6, 1]}
            start={{ x: 0.3, y: 0 }}
            end={{ x: 0.7, y: 1 }}
            style={{ flex: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, justifyContent: 'flex-end' }}
          >
            <View style={{ marginHorizontal: 9, marginBottom: 11, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.22)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T style={{ color: '#fff', fontFamily: font.bold, fontSize: 13 }}>Marta, 24</T>
              <T style={{ color: '#fff', fontFamily: font.bold, fontSize: 12 }}>93%</T>
            </View>
          </LinearGradient>
        </View>
        <Bubble text="✓ wspólne: góry" style={{ left: 14, top: 40 }} />
        <Bubble text="Zaufanie · podobnie" gold style={{ right: 14, top: 92 }} />
        <View style={{ position: 'absolute', right: 18, bottom: 36, paddingVertical: 7, paddingHorizontal: 11, borderRadius: 15, backgroundColor: PINK }}>
          <T style={{ color: PINK_DARK, fontFamily: font.bold, fontSize: 12 }}>Dopasowanie! ✦</T>
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <T accessibilityRole="header" style={{ fontFamily: font.bold, fontSize: 34, lineHeight: 38, letterSpacing: -1, color: colors.text }}>{'Ktoś, kto\nma podobnie.'}</T>
        <T style={{ fontSize: 16, lineHeight: 24, color: colors.textMuted }}>Nexo poznaje Twój charakter i podsuwa osoby, które w związku działają podobnie jak Ty. Przetestuj to przed premierą – dla osób 18–35, start 1 stycznia.</T>
      </View>

      <View style={{ gap: space.lg }}>
        <Step n={1} title="Pokazujesz, kim jesteś" text="10 pytań o zaufanie, konflikty, bliskość." />
        <Step n={2} title="Nexo szuka w tle" text="Osoby, które szukają właśnie kogoś takiego jak Ty." />
        <Step n={3} title="Dopasowanie i rozmowa" text="Widzisz, dlaczego pasujecie – i od czego zacząć." pink />
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Stat value="18–35" label="lat" />
        <Stat value="1.01" label="start testów" />
        <Stat value="1.04" label="premiera" />
      </View>
    </View>
  );
}

function Bubble({ text, gold = false, style }: { text: string; gold?: boolean; style: object }) {
  const colors = usePalette();
  return (
    <View style={[{ position: 'absolute', paddingVertical: 7, paddingHorizontal: 11, borderRadius: 15, backgroundColor: 'rgba(18,18,18,0.85)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }, style]}>
      <T style={{ fontFamily: font.semibold, fontSize: 12, color: gold ? colors.accent2 : colors.text }}>{text}</T>
    </View>
  );
}

function Step({ n, title, text, pink = false }: { n: number; title: string; text: string; pink?: boolean }) {
  const colors = usePalette();
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: pink ? 0 : 1, borderColor: colors.accent, backgroundColor: pink ? PINK : 'transparent' }}>
        <T style={{ fontFamily: font.bold, fontSize: 14, color: pink ? PINK_DARK : colors.accent }}>{String(n)}</T>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: font.bold, fontSize: 16, color: colors.text }}>{title}</T>
        <T style={{ fontSize: 14, lineHeight: 20, color: colors.textMuted }}>{text}</T>
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const colors = usePalette();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 14, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
      <T style={{ fontFamily: font.bold, fontSize: 22, color: colors.accent2 }}>{value}</T>
      <T style={{ fontSize: 12, color: colors.textMuted }}>{label}</T>
    </View>
  );
}
