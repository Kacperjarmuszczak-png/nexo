import { StyleSheet, View } from 'react-native';
import type { BubbleKey, IslandBubbles } from '../../shared/island';
import { t } from '../i18n';
import { WEEKDAYS } from '../lib/liveIsland';
import type { LiveStatus } from '../lib/api/types';
import { unreadLabel } from '../lib/unread';
import { colors, font } from '../theme/tokens';
import { GlassCard, GLASS_BLUR, LIGHT_TINT } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { TypeRing } from './TypeRing';
import { VerifiedRing } from './VerifiedBadge';

/**
 * Bańki obok pigułki (13.12.2026, opcja 6 z artefaktu „Nexo – kółka obok wyspy (1–5)”): jedna albo dwie, okrągłe albo
 * w kształcie zaokrąglonego prostokąta (dwie połączone pigułki). Każda pokazuje wybraną funkcję: Twój typ, Oczekujące,
 * nowe wiadomości, randkę, weryfikację albo odliczanie do testów / premiery. Dotknięcie otwiera wyspę (jak dotąd kółko).
 */
export const BUBBLE = 56;
export const BUBBLE_GAP = 8;
const RING = 46;
const LOGO_PILL = 108;

/** Szerokość jednej bańki: kula = średnica pigułki, jeden prostokąt = dwie kule z odstępem, dwa prostokąty – węższe. */
export function bubbleWidth(b: IslandBubbles, groupW: number): number {
  if (b.shape === 'ball') return BUBBLE;
  if (b.items.length < 2) return 112;
  // Dwa prostokąty: pigułce zostaje miejsce na samo logo (`LOGO_PILL`).
  return Math.max(BUBBLE + 16, Math.min(112, Math.floor((groupW - BUBBLE_GAP * 2 - LOGO_PILL) / 2)));
}
/** Ile miejsca obok pigułki zajmują wszystkie bańki (bez odstępu od pigułki). */
export const bubblesWidth = (b: IslandBubbles, groupW: number) => b.items.length * bubbleWidth(b, groupW) + (b.items.length - 1) * BUBBLE_GAP;
/** Przy dwóch prostokątach w pigułce mieści się samo logo. */
export const bubblesCrowd = (b: IslandBubbles) => b.shape === 'capsule' && b.items.length > 1;
/** Więcej niż jedna kula – pigułka ciaśniejsza (mniejsze marginesy i logo), żeby zmieścił się napis. */
export const bubblesTight = (b: IslandBubbles) => b.shape === 'capsule' || b.items.length > 1;
/** Domyślne kółko „Twój typ” – zostaje stara animacja pierścienia wlatującego w wyspę. */
export const isDefaultBubbles = (b: IslandBubbles) => b.shape === 'ball' && b.items.length === 1 && b.items[0] === 'typ';

/** Dane do baniek – wszystko, co już jest w wyspie (bez osobnych zapytań). */
export interface BubbleData { pct: number; live: LiveStatus | null; unread: number; verified: boolean; now?: number }

/** Północ w Polsce: 1.01.2027 (UTC+1) i 1.04.2027 (UTC+2) – jak `LaunchTrain`. */
const TESTS_AT = Date.UTC(2026, 11, 31, 23);
const LAUNCH_AT = Date.UTC(2027, 2, 31, 22);

interface Face { value: string; caption: string; icon?: IconName; label: string; dim?: boolean }

export function bubbleFace(key: BubbleKey, d: BubbleData): Face {
  const now = d.now ?? Date.now();
  switch (key) {
    case 'typ':
      return { value: `${d.pct}%`, caption: t('poznany'), label: t('Twój typ poznany w {pct}%', { pct: d.pct }) };
    case 'oczek': {
      const n = d.live?.pending ?? 0;
      return { value: String(n), caption: t('czeka'), icon: 'list', label: t('Oczekujące: {n}', { n }), dim: !n };
    }
    case 'nowe':
      return { value: d.unread ? unreadLabel(d.unread) : '0', caption: t('nowe'), icon: 'chat', label: t('Nowe wiadomości: {n}', { n: d.unread }), dim: !d.unread };
    case 'randka': {
      const date = d.live?.date;
      if (!date) return { value: '–', caption: t('randka'), icon: 'calendar', label: t('Brak umówionej randki'), dim: true };
      if (date.ask) return { value: '?', caption: t('Jak poszło?'), icon: 'heart', label: t('Jak poszło spotkanie?') };
      const at = new Date(date.at);
      const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
      const today = new Date(now).toDateString() === at.toDateString();
      const day = today ? t('dziś') : t(WEEKDAYS[at.getDay()]);
      return { value: time, caption: day, icon: 'heart', label: t('Randka {day} {time}', { day, time }) };
    }
    case 'ver':
      return d.verified
        ? { value: '✓', caption: t('zweryfikowane'), label: t('Zdjęcie zweryfikowane') }
        : { value: '–', caption: t('zweryfikuj'), icon: 'shield', label: t('Zdjęcie bez weryfikacji'), dim: true };
    case 'odlicz': {
      const target = now < TESTS_AT ? TESTS_AT : LAUNCH_AT;
      const days = Math.max(0, Math.ceil((target - now) / 864e5));
      const caption = target === TESTS_AT ? t('do testów') : t('do premiery');
      return { value: t('{n} dni', { n: days }), caption, icon: 'calendar', label: `${t('{n} dni', { n: days })} ${caption}` };
    }
  }
}

/** Kółko z obrazkiem: pierścień typu, ✓ albo ikona (wspólne dla kuli i lewej części prostokąta). */
function Visual({ k, face, size, d, number = true }: { k: BubbleKey; face: Face; size: number; d: BubbleData; number?: boolean }) {
  if (k === 'typ') return <TypeRing pct={d.pct} size={size} number={number} stroke={number ? 4 : 3.5} />;
  if (k === 'ver' && d.verified) return <VerifiedRing size={size} />;
  return (
    <View style={[styles.iconDot, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={face.icon ?? 'star'} size={size * 0.46} color={face.dim ? colors.textMuted : colors.text} />
    </View>
  );
}

/** Środek kuli: liczba albo godzina nad krótkim podpisem (typ i ✓ – sam obrazek). */
function BallFace({ k, face, d }: { k: BubbleKey; face: Face; d: BubbleData }) {
  if (k === 'typ' || (k === 'ver' && d.verified)) return <Visual k={k} face={face} size={RING} d={d} />;
  if (k === 'ver') return <Icon name="shield" size={24} color={colors.textMuted} />;
  return (
    <View style={{ alignItems: 'center', maxWidth: BUBBLE - 6 }}>
      <T style={[styles.ballValue, face.dim ? { color: colors.textMuted } : null, face.value.length > 4 ? { fontSize: 13 } : null]} maxFontSizeMultiplier={1.1} numberOfLines={1}>{face.value}</T>
      <T style={styles.ballCaption} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{face.caption}</T>
    </View>
  );
}

/** Prostokąt: obrazek po lewej, wartość i podpis po prawej. */
function CapsuleFace({ k, face, d, compact }: { k: BubbleKey; face: Face; d: BubbleData; compact: boolean }) {
  const size = compact ? 28 : 36;
  return (
    <View style={[styles.capsuleRow, { paddingHorizontal: compact ? 8 : 10, gap: compact ? 5 : 8 }]}>
      <Visual k={k} face={face} size={size} d={d} number={false} />
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <T style={[styles.capValue, face.dim ? { color: colors.textMuted } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>{face.value}</T>
        <T style={styles.capCaption} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>{face.caption}</T>
      </View>
    </View>
  );
}

/** Jedna bańka: szkło jak pigułka i środek według kształtu. `glass={false}` – sama treść (kopia w animacji wyspy). */
export function BubbleView({ k, shape, width, d, compact = false, glass = true }: { k: BubbleKey; shape: IslandBubbles['shape']; width: number; d: BubbleData; compact?: boolean; glass?: boolean }) {
  const face = bubbleFace(k, d);
  const inner = shape === 'ball' ? <BallFace k={k} face={face} d={d} /> : <CapsuleFace k={k} face={face} d={d} compact={compact} />;
  const box = [styles.box, { width, borderRadius: BUBBLE / 2 }, shape === 'ball' ? styles.center : null];
  if (!glass) return <View style={box}>{inner}</View>;
  return (
    <GlassCard padded={false} blur={GLASS_BLUR} tint={LIGHT_TINT} style={box}>
      {inner}
    </GlassCard>
  );
}

/** Podpis dostępności całej grupy (bańki otwierają wyspę). */
export function bubblesLabel(b: IslandBubbles, d: BubbleData): string {
  return b.items.map((k) => bubbleFace(k, d).label).join(' · ');
}

const styles = StyleSheet.create({
  box: { height: BUBBLE, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  capsuleRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  iconDot: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  ballValue: { fontFamily: font.black, fontSize: 17, lineHeight: 19, color: colors.accent, letterSpacing: -0.3 },
  ballCaption: { fontFamily: font.semibold, fontSize: 10, lineHeight: 12, color: colors.text, opacity: 0.85 },
  capValue: { fontFamily: font.black, fontSize: 15, lineHeight: 18, color: colors.text, letterSpacing: -0.2 },
  capCaption: { fontFamily: font.semibold, fontSize: 11, lineHeight: 13, color: colors.textMuted },
});
