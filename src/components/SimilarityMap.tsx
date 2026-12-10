import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { SHAPE_DIMENSIONS, SHAPE_LABELS } from '../lib/matching';
import { colors, font, space } from '../theme/tokens';
import { t } from '../i18n';

const H = 250;
const R = 78;
const LABEL_W = 104;

/** Punkt na osi `i` (od góry, zgodnie z ruchem wskazówek) w odległości `v` (0–1) od środka. */
function point(cx: number, cy: number, i: number, v: number, n: number) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const r = R * Math.max(0.08, v);
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
const poly = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * Mapa podobieństwa (10.12.2026): dwa nałożone kształty – Ty (biały obrys) i ta osoba (akcent) – na 6 wymiarach quizu.
 * Im dalej od środka, tym bardziej cecha z podpisu osi. Wartości zaokrąglone do ćwiartek (serwer), bez liczb na wykresie.
 */
export function SimilarityMap({ shape, name }: { shape?: { me: number[]; them: number[] }; name: string }) {
  const [w, setW] = useState(0);
  if (!shape || shape.me.length !== SHAPE_DIMENSIONS.length || shape.them.length !== SHAPE_DIMENSIONS.length) return null;
  const n = SHAPE_DIMENSIONS.length;
  const cx = w / 2;
  const cy = H / 2;
  // Wspólne cechy: osie, na których oboje jesteście blisko (różnica ≤ 0,25) – do opisu dla czytników ekranu i podpisu pod wykresem.
  const close = SHAPE_DIMENSIONS.filter((_, i) => Math.abs(shape.me[i] - shape.them[i]) <= 0.25).map((d) => t(SHAPE_LABELS[d]));
  const summary = close.length
    ? t('Najbliżej siebie jesteście w: {list}.', { list: close.slice(0, 3).join(', ').toLowerCase() })
    : t('Różnicie się w wielu rzeczach – czasem tak się uzupełnia.');
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="small">{t('Mapa podobieństwa')}</T>
      <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={`${t('Mapa podobieństwa')}. ${summary}`}>
        {w > 0 ? (
          <>
            <Svg width={w} height={H}>
              {[0.25, 0.5, 0.75, 1].map((lvl) => (
                <Polygon key={lvl} points={poly(SHAPE_DIMENSIONS.map((_, i) => point(cx, cy, i, lvl, n)))} fill="none" stroke={colors.glassBorder} strokeWidth={1} />
              ))}
              {SHAPE_DIMENSIONS.map((d, i) => {
                const p = point(cx, cy, i, 1, n);
                return <Line key={d} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={colors.glassBorder} strokeWidth={1} />;
              })}
              <Polygon points={poly(shape.them.map((v, i) => point(cx, cy, i, v, n)))} fill={colors.accent} fillOpacity={0.32} stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" />
              <Polygon points={poly(shape.me.map((v, i) => point(cx, cy, i, v, n)))} fill={colors.text} fillOpacity={0.1} stroke={colors.text} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
              {shape.them.map((v, i) => { const p = point(cx, cy, i, v, n); return <Circle key={`t${i}`} cx={p.x} cy={p.y} r={3.5} fill={colors.accent} />; })}
            </Svg>
            {SHAPE_DIMENSIONS.map((d, i) => {
              const p = point(cx, cy, i, 1.22, n);
              const side = Math.abs(p.x - cx) < 4 ? 'center' : p.x > cx ? 'left' : 'right';
              const left = side === 'center' ? p.x - LABEL_W / 2 : side === 'left' ? p.x - 6 : p.x - LABEL_W + 6;
              return (
                <T key={d} numberOfLines={2} style={{ position: 'absolute', width: LABEL_W, left, top: p.y - (side === 'center' ? (p.y < cy ? 18 : 0) : 9), textAlign: side, fontSize: 11.5, lineHeight: 14, fontFamily: font.semibold, color: colors.textMuted }}>
                  {t(SHAPE_LABELS[d])}
                </T>
              );
            })}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.lg }}>
        <Legend dashed label={t('Ty')} />
        <Legend label={name} />
      </View>
      <T variant="small" style={{ textAlign: 'center' }}>{summary}</T>
    </GlassCard>
  );
}

function Legend({ label, dashed }: { label: string; dashed?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 18, height: 0, borderTopWidth: 2, borderStyle: dashed ? 'dashed' : 'solid', borderColor: dashed ? colors.text : colors.accent }} />
      <T variant="small" style={{ fontFamily: font.semibold }}>{label}</T>
    </View>
  );
}
