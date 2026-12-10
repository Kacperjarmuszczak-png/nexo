import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { font } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { T } from './Text';

/**
 * Licznik w stylu kolei w dużej wyspie /testy i panelu (10.12.2026, prośba właściciela): stacje Zapisy → Testy → Premiera,
 * dzisiejsze miejsce na trasie i odliczanie do następnej stacji (co sekundę). Północ czasu polskiego: 1.01 (UTC+1), 1.04 (UTC+2).
 * Styl 1 „Metro” z 5 propozycji (wybór właściciela 10.12.2026): linia N, stacje jak na mapie metra, świecąca kropka = dziś.
 */
const SIGNUP_AT = Date.UTC(2026, 10, 30, 23);
const TESTS_AT = Date.UTC(2026, 11, 31, 23);
const LAUNCH_AT = Date.UTC(2027, 2, 31, 22);
const LABEL_W = 76;

export const LAUNCH_TRAIN_H = 62;

const frac = (t: number) => Math.min(1, Math.max(0, (t - SIGNUP_AT) / (LAUNCH_AT - SIGNUP_AT)));
const pad = (n: number) => String(n).padStart(2, '0');
const daysWord = (d: number) => (d === 1 ? 'dzień' : 'dni');
const STATIONS = [
  { at: SIGNUP_AT, label: '1.12', align: 'left' as const },
  { at: TESTS_AT, label: '1.01 Testy', align: 'center' as const },
  { at: LAUNCH_AT, label: '1.04 Premiera', align: 'right' as const },
];

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const next = now < TESTS_AT ? { at: TESTS_AT, name: 'Start testów', short: 'Testy', from: 'Zapisy', date: '1.01' } : now < LAUNCH_AT ? { at: LAUNCH_AT, name: 'Premiera', short: 'Premiera', from: 'Testy', date: '1.04' } : null;
  const s = next ? Math.max(0, Math.floor((next.at - now) / 1000)) : 0;
  const d = Math.floor(s / 86400);
  const hms = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return { now, next, d, hms, f: frac(now) };
}

export function LaunchTrain() {
  const c = useClock();
  const [w, setW] = useState(0);
  const a11y = c.next ? `Następna stacja: ${c.next.name}, za ${c.d} ${daysWord(c.d)}` : 'Nexo już działa';
  return (
    <View accessible accessibilityLabel={a11y} style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? <Metro c={c} w={w} /> : null}
    </View>
  );
}

type P = { c: ReturnType<typeof useClock>; w: number };

function Labels({ w, color }: { w: number; color: string }) {
  return (
    <View style={styles.labels}>
      {STATIONS.map((st) => {
        const pos = st.align === 'left' ? { left: 0 } : st.align === 'right' ? { right: 0 } : { left: Math.min(w - LABEL_W, Math.max(0, w * frac(st.at) - LABEL_W / 2)), width: LABEL_W };
        return <T key={st.label} style={[styles.label, pos, { color, textAlign: st.align }]} numberOfLines={1}>{st.label}</T>;
      })}
    </View>
  );
}

/** Linia metra: gruba linia, stacje jak na mapie metra, „tu jesteś” z poświatą. */
function Metro({ c, w }: P) {
  const p = usePalette();
  const x = (t: number) => Math.min(w - 7, Math.max(7, w * frac(t)));
  const fx = Math.min(w - 7, Math.max(7, w * c.f));
  return (
    <>
      <View style={styles.top}>
        <View style={styles.row}>
          <View style={[styles.lineBadge, { backgroundColor: p.accent }]}><T style={styles.lineBadgeT}>N</T></View>
          <T style={[styles.kicker, { color: p.textMuted }]} numberOfLines={1}>{c.next ? `kierunek ${c.next.short}` : 'Koniec trasy'}</T>
        </View>
        {c.next ? <T style={[styles.time, { color: p.text }]}>{c.d} {daysWord(c.d)} {c.hms}</T> : null}
      </View>
      <Svg width={w} height={22}>
        <Line x1={7} y1={11} x2={w - 7} y2={11} stroke="rgba(255,255,255,0.22)" strokeWidth={6} strokeLinecap="round" />
        <Line x1={7} y1={11} x2={fx} y2={11} stroke={p.accent} strokeWidth={6} strokeLinecap="round" />
        {STATIONS.map((st) => <Circle key={st.at} cx={x(st.at)} cy={11} r={6} fill="#fff" stroke={c.now >= st.at ? p.accent : 'rgba(120,120,130,1)'} strokeWidth={3} />)}
        <Circle cx={fx} cy={11} r={10} fill={p.accent} opacity={0.3} />
        <Circle cx={fx} cy={11} r={4.5} fill={p.text} stroke={p.accent} strokeWidth={2} />
      </Svg>
      <Labels w={w} color={p.textMuted} />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { height: LAUNCH_TRAIN_H, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  time: { fontFamily: font.bold, fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] },
  labels: { height: 14, position: 'relative' },
  label: { position: 'absolute', top: 0, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  lineBadge: { width: 16, height: 16, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  lineBadgeT: { fontFamily: font.black, fontSize: 11, color: '#fff' },
});
