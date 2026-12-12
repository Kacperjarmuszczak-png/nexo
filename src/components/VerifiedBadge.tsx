import { Icon } from './Icon';
import { useEffect, useState, useRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { font } from '../theme/tokens';
import { T } from './Text';
import { t } from '../i18n';

/** Zieleń znaczka – odróżnia go od różu (dopasowanie, nieprzeczytane). */
export const VERIFIED_GREEN = '#2FBF71';

/**
 * Znaczek „✓ Zweryfikowane” (projekt N, 4.12.2026): zielona pigułka z ptaszkiem w kółku.
 * Zdjęcie potwierdzone selfie i sprawdzone przez moderatora. small – na liście czatów i w rozmowie.
 */
export function VerifiedBadge({ small }: { small?: boolean }) {
  const dot = small ? 15 : 18;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('Zweryfikowane zdjęcie')}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: small ? 4 : 5,
        paddingLeft: small ? 4 : 6, paddingRight: small ? 8 : 11, paddingVertical: small ? 3 : 5,
        borderRadius: 999, backgroundColor: 'rgba(47,191,113,0.18)', borderWidth: 1, borderColor: 'rgba(61,220,132,0.6)',
      }}
    >
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: VERIFIED_GREEN, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={dot * 0.66} height={dot * 0.66} viewBox="0 0 24 24">
          <Path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <T style={{ color: '#9FF0C4', fontFamily: font.bold, fontSize: small ? 11 : 13, lineHeight: small ? 14 : 16 }}>{t('Zweryfikowane')}</T>
    </View>
  );
}

/**
 * Zielone kółko z ✓ (projekt V bez strzałek, 4.12.2026): w profilu osoby ze zweryfikowanym zdjęciem stoi
 * w osobnej bańce obok kółka z procentem – dwa małe koła w prawym górnym rogu.
 * drawDelay (efekt E): po tylu ms pierścień rysuje się dookoła, a na końcu ptaszek; przy „Ogranicz ruch” od razu cały.
 */
const DRAW_MS = 600;
/** Cofanie ✓ i okręgu przy wyjściu z ekranu (szybciej niż rysowanie – przejście na nie czeka). */
export const ERASE_MS = 380;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export function VerifiedRing({ size = 46, stroke = 4, drawDelay, erase = false, ringOnly = false }: {
  size?: number; stroke?: number; drawDelay?: number;
  /** 7.12.2026 (czat): sam zielony okrąg bez tła i ptaszka – wokół zdjęcia osoby, zdjęcie zostaje widoczne. */
  ringOnly?: boolean;
  /** 6.12.2026: przy wyjściu z ekranu ✓ i okrąg cofają się płynnie (odwrotność rysowania), zamiast znikać naraz. */
  erase?: boolean;
}) {
  const [k, setK] = useState(drawDelay === undefined ? 1 : 0);
  const kRef = useRef(k);
  kRef.current = k;
  useEffect(() => {
    if (!erase) return undefined;
    const from = kRef.current;
    let raf = 0;
    let start = 0;
    let alive = true;
    const step = (now: number) => {
      if (!alive) return;
      if (!start) start = now;
      const v = Math.max(0, from * (1 - (now - start) / ERASE_MS));
      setK(v);
      if (v > 0) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [erase]);
  useEffect(() => {
    if (drawDelay === undefined || erase) return undefined;
    let raf = 0;
    let start = 0;
    let alive = true;
    const step = (now: number) => {
      if (!alive) return;
      if (!start) start = now;
      const v = Math.min(1, Math.max(0, (now - start - drawDelay) / DRAW_MS));
      setK(v);
      if (v < 1) raf = requestAnimationFrame(step);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!alive) return;
        if (reduce) setK(1);
        else raf = requestAnimationFrame(step);
      })
      .catch(() => setK(1));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [drawDelay]);
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const tick = size * 0.49;
  const ringK = ease(Math.min(1, ringOnly ? k : k / 0.65));
  const tickK = ease(Math.max(0, (k - 0.6) / 0.4));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('Zweryfikowane zdjęcie')} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {ringOnly ? null : <Circle cx={c} cy={c} r={r - stroke / 2} fill="rgba(24,24,26,0.96)" />}
        <Circle
          cx={c} cy={c} r={r} fill="none" stroke={VERIFIED_GREEN} strokeWidth={stroke}
          strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - ringK)} transform={`rotate(-90 ${c} ${c})`}
        />
        <Path
          d={`M${c - size * 0.17} ${c + size * 0.01} l${size * 0.11} ${size * 0.11} l${size * 0.22} ${-size * 0.24}`}
          fill="none" stroke={VERIFIED_GREEN} strokeWidth={size * 0.07} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={`${tick} ${tick}`} strokeDashoffset={tick * (1 - tickK)} opacity={!ringOnly && tickK > 0 ? 1 : 0}
        />
      </Svg>
    </View>
  );
}

/**
 * „🤝 Nie znika bez słowa” (10.12.2026): osoba odpowiada albo kończy rozmowy z szacunkiem (`respectful` z serwera –
 * co najmniej 2 rozmowy i żadnej porzuconej na dłużej niż 7 dni). Ciepła, szklana pigułka – inna niż zielone ✓.
 */
export function RespectBadge({ small }: { small?: boolean }) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('Nie znika bez słowa – odpowiada albo kończy rozmowy z szacunkiem')}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4,
        paddingHorizontal: small ? 8 : 10, paddingVertical: small ? 3 : 4,
        borderRadius: 999, backgroundColor: 'rgba(255,179,138,0.16)', borderWidth: 1, borderColor: 'rgba(255,179,138,0.55)',
      }}
    >
      <Icon name="hand" size={small ? 13 : 15} color="#FFD3B8" />
      <T style={{ color: '#FFD3B8', fontFamily: font.bold, fontSize: small ? 11 : 13, lineHeight: small ? 14 : 16 }}>{t('Nie znika bez słowa')}</T>
    </View>
  );
}
