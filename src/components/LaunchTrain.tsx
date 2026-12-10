import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { font } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { T } from './Text';

/**
 * Licznik w stylu kolei w dużej wyspie /testy i panelu (10.12.2026, prośba właściciela): stacje Zapisy → Testy → Premiera,
 * dzisiejsze miejsce na trasie i odliczanie do następnej stacji (co sekundę). Północ czasu polskiego: 1.01 (UTC+1), 1.04 (UTC+2).
 * PODGLĄD: 5 stylów (1 Metro, 2 Tablica, 3 Bilet, 4 Tory, 5 Wagony) – na webie `?pociag=N`.
 */
const SIGNUP_AT = Date.UTC(2026, 10, 30, 23);
const TESTS_AT = Date.UTC(2026, 11, 31, 23);
const LAUNCH_AT = Date.UTC(2027, 2, 31, 22);
const LABEL_W = 76;
const WEEK = 7 * 86400000;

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

function previewVariant(): number {
  if (Platform.OS !== 'web' || typeof location === 'undefined') return 1;
  const n = Number(new URLSearchParams(location.search).get('pociag'));
  return n >= 1 && n <= 5 ? n : 1;
}

export function LaunchTrain({ variant = previewVariant() }: { variant?: number }) {
  const c = useClock();
  const [w, setW] = useState(0);
  const a11y = c.next ? `Następna stacja: ${c.next.name}, za ${c.d} ${daysWord(c.d)}` : 'Nexo już działa';
  const Body = [Metro, Board, Ticket, Rails, Wagons][variant - 1];
  return (
    <View accessible accessibilityLabel={a11y} style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? <Body c={c} w={w} /> : null}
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

/** 1 · Linia metra: gruba linia, stacje jak na mapie metra, „tu jesteś” z poświatą. */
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

/** 2 · Tablica odjazdów: klapki jak na dworcu – nazwa stacji i odliczanie. */
function Board({ c }: P) {
  const p = usePalette();
  const name = (c.next?.short ?? 'NEXO').toUpperCase();
  const parts = [String(c.d).padStart(2, '0'), ...c.hms.split(':')];
  const Flap = ({ ch }: { ch: string }) => (
    <View style={styles.flap}>
      <T style={[styles.flapT, { color: p.accent2 }]}>{ch}</T>
      <View style={styles.flapLine} />
    </View>
  );
  return (
    <>
      <View style={styles.top}>
        <T style={[styles.tiny, { color: p.textMuted }]}>ODJAZD · KIERUNEK</T>
        <T style={[styles.tiny, { color: p.textMuted }]}>D  ·  GODZ  ·  MIN  ·  S</T>
      </View>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <View style={styles.flaps}>{name.split('').map((ch, i) => <Flap key={i} ch={ch} />)}</View>
        <View style={[styles.flaps, { gap: 4 }]}>
          {parts.map((g, i) => <View key={i} style={styles.flaps}>{g.split('').map((ch, j) => <Flap key={j} ch={ch} />)}</View>)}
        </View>
      </View>
      <T style={[styles.tiny, { color: p.textMuted, letterSpacing: 0.4 }]} numberOfLines={1}>
        {c.next ? `Peron 1 · ${c.next.date} o północy · dalej: ${c.now < TESTS_AT ? 'Premiera 1.04' : 'koniec trasy'}` : 'Wszystkie stacje za nami'}
      </T>
    </>
  );
}

/** 3 · Bilet: skąd → dokąd, perforacja i odjazd za… */
function Ticket({ c }: P) {
  const p = usePalette();
  return (
    <View style={[styles.ticket, { borderColor: 'rgba(255,255,255,0.35)' }]}>
      <View style={styles.ticketMain}>
        <T style={[styles.tiny, { color: p.textMuted }]}>BILET · NEXO · KLASA BETA</T>
        <T style={[styles.route, { color: p.text }]} numberOfLines={1}>{c.next ? `${c.next.from}  →  ${c.next.short}` : 'Premiera'}</T>
        <T style={[styles.tiny, { color: p.textMuted, letterSpacing: 0.4 }]} numberOfLines={1}>{c.now < TESTS_AT ? '1.12 → 1.01 · dalej Premiera 1.04' : '1.01 → 1.04 · bez przesiadek'}</T>
      </View>
      <View style={styles.perf}>
        <View style={[styles.notch, { top: -7 }]} />
        <View style={styles.perfLine} />
        <View style={[styles.notch, { bottom: -7 }]} />
      </View>
      <View style={styles.stub}>
        <T style={[styles.tiny, { color: p.textMuted }]}>ODJAZD ZA</T>
        <T style={[styles.stubDays, { color: p.accent }]}>{c.d} {daysWord(c.d)}</T>
        <T style={[styles.time, { color: p.text, fontSize: 12, lineHeight: 15 }]}>{c.hms}</T>
      </View>
    </View>
  );
}

/** 4 · Tory z podkładami: tabliczki stacji na słupkach, lokomotywa z dymkiem. */
function Rails({ c, w }: P) {
  const p = usePalette();
  const fx = w * c.f;
  const sleepers = Array.from({ length: Math.floor(w / 9) + 1 }, (_, i) => i * 9 + 2);
  const lx = Math.min(w - 28, Math.max(0, fx - 14));
  const boards = [{ at: TESTS_AT, t: 'Testy 1.01' }, { at: LAUNCH_AT, t: 'Premiera 1.04' }];
  return (
    <>
      <View style={{ height: 30 }}>
        <Svg width={w} height={30} style={StyleSheet.absoluteFill as object}>
          {sleepers.map((sx) => <Rect key={sx} x={sx} y={20} width={3} height={9} rx={1} fill={sx < fx ? p.accent : 'rgba(255,255,255,0.18)'} opacity={sx < fx ? 0.55 : 1} />)}
          <Line x1={0} y1={22} x2={w} y2={22} stroke="rgba(255,255,255,0.45)" strokeWidth={1.5} />
          <Line x1={0} y1={27} x2={w} y2={27} stroke="rgba(255,255,255,0.45)" strokeWidth={1.5} />
          <Line x1={0} y1={22} x2={fx} y2={22} stroke={p.accent} strokeWidth={1.5} />
          <Line x1={0} y1={27} x2={fx} y2={27} stroke={p.accent} strokeWidth={1.5} />
          {boards.map((b) => { const bx = Math.min(w - 2, w * frac(b.at)); return <Line key={b.at} x1={bx} y1={6} x2={bx} y2={21} stroke="rgba(255,255,255,0.6)" strokeWidth={1.5} />; })}
          <Circle cx={lx + 4} cy={4} r={2.2} fill="rgba(255,255,255,0.35)" />
          <Circle cx={lx - 1} cy={1.5} r={1.6} fill="rgba(255,255,255,0.22)" />
          <Rect x={lx + 2} y={6} width={4} height={5} fill={p.accent2} />
          <Rect x={lx} y={10} width={22} height={9} rx={2} fill={p.accent} />
          <Rect x={lx + 13} y={6} width={9} height={6} rx={1.5} fill={p.accent} />
          <Rect x={lx + 15} y={7.5} width={5} height={3} rx={0.5} fill={p.bgTop} />
          <Path d={`M${lx + 22} 13 l5 6 h-5 z`} fill={p.accent2} />
          <Circle cx={lx + 5} cy={19.5} r={2.4} fill={p.text} />
          <Circle cx={lx + 16} cy={19.5} r={2.4} fill={p.text} />
        </Svg>
        {boards.map((b) => {
          const bx = Math.min(w - 2, w * frac(b.at));
          const reached = c.now >= b.at;
          const pos = b.at === LAUNCH_AT ? { right: 0 } : { left: Math.max(0, bx - 26) };
          return (
            <View key={b.at} style={[styles.boardSign, pos, { borderColor: reached ? p.accent : 'rgba(255,255,255,0.55)', backgroundColor: 'rgba(0,0,0,0.35)' }]}>
              <T style={[styles.boardSignT, { color: p.text }]} numberOfLines={1}>{b.t}</T>
            </View>
          );
        })}
      </View>
      <View style={[styles.row, { justifyContent: 'center', gap: 6, marginTop: 6 }]}>
        <T style={[styles.kicker, { color: p.textMuted }]}>{c.next ? `Do stacji ${c.next.short}:` : 'Wszystkie stacje za nami'}</T>
        {c.next ? <T style={[styles.time, { color: p.text }]}>{c.d} {daysWord(c.d)} {c.hms}</T> : null}
      </View>
    </>
  );
}

/** 5 · Wagony: każdy wagon to tydzień trasy, przejechane świecą, lokomotywa w bieżącym. */
function Wagons({ c, w }: P) {
  const p = usePalette();
  const LEFT = 92;
  const sw = w - LEFT;
  const n = Math.ceil((LAUNCH_AT - SIGNUP_AT) / WEEK);
  const gap = 2.5;
  const ww = (sw - gap * (n - 1)) / n;
  const cur = Math.min(n - 1, Math.floor((c.now - SIGNUP_AT) / WEEK));
  const tx = sw * frac(TESTS_AT);
  return (
    <View style={[styles.row, { height: LAUNCH_TRAIN_H, gap: 0 }]}>
      <View style={{ width: LEFT }}>
        <T style={[styles.tiny, { color: p.textMuted }]}>{c.next ? `DO: ${c.next.short.toUpperCase()}` : 'NEXO'}</T>
        <T style={[styles.bigDays, { color: p.text }]}>{c.d} {daysWord(c.d)}</T>
        <T style={[styles.time, { color: p.accent, fontSize: 12, lineHeight: 15 }]}>{c.hms}</T>
      </View>
      <View style={{ width: sw }}>
        <Svg width={sw} height={34}>
          {Array.from({ length: n }, (_, i) => {
            const x = i * (ww + gap);
            const done = i < cur;
            const now = i === cur;
            return (
              <G key={i}>
                <Rect x={x} y={10} width={ww} height={12} rx={2} fill={done ? p.accent : now ? p.accent2 : 'transparent'} stroke={done || now ? 'none' : 'rgba(255,255,255,0.4)'} strokeWidth={1} opacity={done ? 0.85 : 1} />
                <Circle cx={x + ww * 0.28} cy={25} r={1.3} fill="rgba(255,255,255,0.6)" />
                <Circle cx={x + ww * 0.72} cy={25} r={1.3} fill="rgba(255,255,255,0.6)" />
              </G>
            );
          })}
          <Line x1={0} y1={27.5} x2={sw} y2={27.5} stroke="rgba(255,255,255,0.3)" strokeWidth={1} />
          <Line x1={tx} y1={4} x2={tx} y2={32} stroke={p.text} strokeWidth={1.5} strokeDasharray="2 2" />
          <Line x1={sw - 0.75} y1={4} x2={sw - 0.75} y2={32} stroke={p.text} strokeWidth={1.5} strokeDasharray="2 2" />
        </Svg>
        <View style={{ height: 14 }}>
          <T style={[styles.label, { left: Math.max(0, tx - 24), color: p.textMuted }]}>1.01 Testy</T>
          <T style={[styles.label, { right: 0, color: p.textMuted }]}>1.04</T>
        </View>
        <T style={[styles.tiny, { color: p.textMuted, letterSpacing: 0.3 }]} numberOfLines={1}>wagon = tydzień · jesteś w {cur + 1}. z {n}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: LAUNCH_TRAIN_H, gap: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  time: { fontFamily: font.bold, fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] },
  tiny: { fontFamily: font.semibold, fontSize: 9, lineHeight: 12, letterSpacing: 1.4 },
  labels: { height: 14, position: 'relative' },
  label: { position: 'absolute', top: 0, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  lineBadge: { width: 16, height: 16, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  lineBadgeT: { fontFamily: font.black, fontSize: 11, color: '#fff' },
  flaps: { flexDirection: 'row', gap: 1.5 },
  flap: { width: 13, height: 22, borderRadius: 2.5, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  flapT: { fontFamily: font.bold, fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
  flapLine: { position: 'absolute', left: 0, right: 0, top: 10.5, height: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
  ticket: { flex: 1, flexDirection: 'row', borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, overflow: 'hidden' },
  ticketMain: { flex: 1, paddingHorizontal: 10, justifyContent: 'center', gap: 1 },
  route: { fontFamily: font.black, fontSize: 16, lineHeight: 21 },
  perf: { width: 1, position: 'relative' },
  perfLine: { flex: 1, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.35)' },
  notch: { position: 'absolute', left: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(0,0,0,0.35)' },
  stub: { width: 88, alignItems: 'center', justifyContent: 'center', gap: 0 },
  stubDays: { fontFamily: font.black, fontSize: 17, lineHeight: 21 },
  boardSign: { position: 'absolute', top: 0, borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, height: 14, justifyContent: 'center' },
  boardSignT: { fontFamily: font.bold, fontSize: 9, lineHeight: 12 },
  bigDays: { fontFamily: font.black, fontSize: 20, lineHeight: 25 },
});
