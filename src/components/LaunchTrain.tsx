import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { font } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { T } from './Text';

/**
 * Licznik w stylu pociągu w dużej wyspie /testy i panelu (10.12.2026, prośba właściciela, styl J z artefaktu
 * „Nexo – licznik do testów i premiery”): tor ze stacjami Zapisy → Testy → Premiera, pociąg w dzisiejszym miejscu
 * trasy i odliczanie do następnej stacji (co sekundę). Północ czasu polskiego: 1.01 (UTC+1), 1.04 (UTC+2).
 */
const SIGNUP_AT = Date.UTC(2026, 10, 30, 23);
const TESTS_AT = Date.UTC(2026, 11, 31, 23);
const LAUNCH_AT = Date.UTC(2027, 2, 31, 22);
const TRAIN_W = 30;
const DOT = 10;
const LABEL_W = 76;

export const LAUNCH_TRAIN_H = 62;

const frac = (t: number) => Math.min(1, Math.max(0, (t - SIGNUP_AT) / (LAUNCH_AT - SIGNUP_AT)));
const pad = (n: number) => String(n).padStart(2, '0');
const daysWord = (d: number) => (d === 1 ? 'dzień' : 'dni');

export function LaunchTrain() {
  const p = usePalette();
  const [now, setNow] = useState(Date.now());
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const next = now < TESTS_AT ? { at: TESTS_AT, name: 'Start testów' } : now < LAUNCH_AT ? { at: LAUNCH_AT, name: 'Premiera' } : null;
  const s = next ? Math.max(0, Math.floor((next.at - now) / 1000)) : 0;
  const d = Math.floor(s / 86400);
  const left = next ? `${d} ${daysWord(d)} ${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : '';
  const a11y = next ? `Następna stacja: ${next.name}, za ${d} ${daysWord(d)}` : 'Nexo już działa';
  const stations = [
    { at: SIGNUP_AT, label: '1.12', align: 'left' as const },
    { at: TESTS_AT, label: '1.01 Testy', align: 'center' as const },
    { at: LAUNCH_AT, label: '1.04 Premiera', align: 'right' as const },
  ];
  const trainX = Math.min(Math.max(0, w * frac(now) - TRAIN_W / 2), Math.max(0, w - TRAIN_W));

  return (
    <View accessible accessibilityLabel={a11y} style={styles.wrap}>
      <View style={styles.top}>
        <T style={[styles.kicker, { color: p.textMuted }]} numberOfLines={1}>{next ? `Następna stacja: ${next.name}` : 'Wszystkie stacje za nami'}</T>
        {next ? <T style={[styles.left, { color: p.text }]} numberOfLines={1}>{left}</T> : null}
      </View>
      <View style={styles.track} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={[styles.rail, { backgroundColor: 'rgba(255,255,255,0.22)' }]} />
        <View style={[styles.railFill, { width: w * frac(now), backgroundColor: p.accent }]} />
        {w > 0 ? stations.map((st) => (
          <View key={st.label} style={[styles.dot, { left: Math.min(w - DOT, Math.max(0, w * frac(st.at) - DOT / 2)), borderColor: now >= st.at ? p.accent : 'rgba(255,255,255,0.6)', backgroundColor: now >= st.at ? p.accent : p.bgTop }]} />
        )) : null}
        {w > 0 ? (
          <View style={[styles.train, { left: trainX }]}>
            <Svg width={TRAIN_W} height={18} viewBox="0 0 30 18">
              <Rect x={1} y={2} width={24} height={12} rx={4} fill={p.accent} />
              <Path d="M25 5h2a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2z" fill={p.accent2} />
              <Rect x={5} y={5} width={5} height={4} rx={1} fill={p.bgTop} />
              <Rect x={13} y={5} width={5} height={4} rx={1} fill={p.bgTop} />
              <Circle cx={7} cy={16} r={2} fill={p.text} />
              <Circle cx={20} cy={16} r={2} fill={p.text} />
            </Svg>
          </View>
        ) : null}
      </View>
      <View style={styles.labels}>
        {w > 0 ? stations.map((st) => {
          // Podpis pod swoją stacją: skrajne przy brzegach, środkowy wyśrodkowany pod kropką.
          const pos = st.align === 'left' ? { left: 0 } : st.align === 'right' ? { right: 0 } : { left: Math.min(w - LABEL_W, Math.max(0, w * frac(st.at) - LABEL_W / 2)), width: LABEL_W };
          return <T key={st.label} style={[styles.label, pos, { color: p.textMuted, textAlign: st.align }]} numberOfLines={1}>{st.label}</T>;
        }) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: LAUNCH_TRAIN_H, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  kicker: { fontFamily: font.semibold, fontSize: 12, flexShrink: 1 },
  left: { fontFamily: font.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  track: { height: 20, position: 'relative' },
  rail: { position: 'absolute', left: 0, right: 0, top: 9, height: 2, borderRadius: 1 },
  railFill: { position: 'absolute', left: 0, top: 9, height: 2, borderRadius: 1 },
  dot: { position: 'absolute', top: 5, width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2 },
  train: { position: 'absolute', top: -2 },
  labels: { height: 14, position: 'relative' },
  label: { position: 'absolute', top: 0, fontFamily: font.medium, fontSize: 11 },
});
