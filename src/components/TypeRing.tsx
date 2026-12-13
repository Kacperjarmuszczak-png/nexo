import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { font } from '../theme/tokens';
import { T } from './Text';
import { WORDMARK_FROM, WORDMARK_TO } from './Wordmark';
import { t } from '../i18n';

/**
 * Pierścień „ile Nexo zna Twój typ”: ciemne koło, szary tor i różowo-brzoskwiniowy łuk od góry
 * zgodnie z ruchem wskazówek zegara; w środku liczba (opcjonalnie z „%”).
 */
export function TypeRing({ pct, size = 46, stroke = 4, percentSign = true, number = true }: { pct: number; size?: number; stroke?: number; percentSign?: boolean; /** false – sam pierścień (liczba stoi obok, np. bańka-prostokąt). */ number?: boolean }) {
  const id = `typeRing${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel={t('Twój typ poznany w {pct}%', { pct: value })} accessibilityValue={{ min: 0, max: 100, now: value }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={WORDMARK_FROM} />
            <Stop offset="1" stopColor={WORDMARK_TO} />
          </LinearGradient>
        </Defs>
        <Circle cx={c} cy={c} r={r - stroke / 2} fill="rgba(24,24,26,0.85)" />
        <Circle cx={c} cy={c} r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} />
        {value > 0 ? (
          <Circle
            cx={c}
            cy={c}
            r={r}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(circ * value) / 100} ${circ}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
      {number ? <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <T style={[styles.num, { fontSize: size * (percentSign ? 0.26 : 0.32) }]} maxFontSizeMultiplier={1.1}>
          {value}
          {percentSign ? '%' : ''}
        </T>
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: font.black, color: '#fff', letterSpacing: -0.3 },
});
