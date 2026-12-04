import { useEffect, useId, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { VERIFIED_GREEN } from './VerifiedBadge';
import { font } from '../theme/tokens';
import { T } from './Text';
import { WORDMARK_FROM, WORDMARK_TO } from './Wordmark';
import { t } from '../i18n';

/**
 * Pierścień „ile Nexo zna Twój typ”: ciemne koło, szary tor i różowo-brzoskwiniowy łuk od góry
 * zgodnie z ruchem wskazówek zegara; w środku liczba (opcjonalnie z „%”).
 * verified (4.12.2026, projekt V): na profilu osoby ze zweryfikowanym zdjęciem kółko co kilka sekund
 * przechodzi płynnie w zielony pełny pierścień z ✓ i z powrotem (przy „Ogranicz ruch” – bez przejścia).
 */
const SWAP_MS = 3000;
const FADE_MS = 450;
export function TypeRing({ pct, size = 46, stroke = 4, percentSign = true, verified = false }: { pct: number; size?: number; stroke?: number; percentSign?: boolean; verified?: boolean }) {
  const id = `typeRing${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const check = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!verified) {
      check.setValue(0);
      return;
    }
    let on = false;
    let reduce = false;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce = v; }).catch(() => undefined);
    const timer = setInterval(() => {
      on = !on;
      if (reduce) check.setValue(on ? 1 : 0);
      else Animated.timing(check, { toValue: on ? 1 : 0, duration: FADE_MS, useNativeDriver: true }).start();
    }, SWAP_MS);
    return () => clearInterval(timer);
  }, [verified, check]);

  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel={verified ? `${t('Twój typ poznany w {pct}%', { pct: value })}. ${t('Zweryfikowane zdjęcie')}` : t('Twój typ poznany w {pct}%', { pct: value })} accessibilityValue={{ min: 0, max: 100, now: value }}>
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
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <T style={[styles.num, { fontSize: size * (percentSign ? 0.26 : 0.32) }]} maxFontSizeMultiplier={1.1}>
          {value}
          {percentSign ? '%' : ''}
        </T>
      </View>
      {verified ? (
        // Drugi stan kółka: zielony pełny pierścień z ✓ (zweryfikowane zdjęcie oglądanej osoby).
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: check }]} pointerEvents="none">
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={r - stroke / 2} fill="rgba(24,24,26,0.96)" />
            <Circle cx={c} cy={c} r={r} fill="none" stroke={VERIFIED_GREEN} strokeWidth={stroke} />
            <Path
              d={`M${c - size * 0.17} ${c + size * 0.01} l${size * 0.11} ${size * 0.11} l${size * 0.22} ${-size * 0.24}`}
              fill="none" stroke={VERIFIED_GREEN} strokeWidth={size * 0.07} strokeLinecap="round" strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: font.black, color: '#fff', letterSpacing: -0.3 },
});
