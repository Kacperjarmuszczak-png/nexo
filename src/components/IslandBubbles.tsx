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

/**
 * Bańki obok pigułki (13.12.2026, opcja 6 z artefaktu „Nexo – kółka obok wyspy (1–5)”): jedna albo dwie, okrągłe albo
 * w kształcie zaokrąglonego prostokąta (dwie połączone pigułki). Każda pokazuje wybraną funkcję: Twój typ, Oczekujące,
 * nowe wiadomości, randkę albo odliczanie do testów / premiery. Dotknięcie otwiera wyspę (jak dotąd kółko).
 */
export const BUBBLE = 56;
export const BUBBLE_GAP = 8;
const RING = 46;
const CAPSULE_W = BUBBLE * 2 + BUBBLE_GAP;

/**
 * Ile miejsca obok pigułki zajmują bańki: kula = średnica pigułki, dwie kule z odstępem, prostokąt (zawsze jeden, z 1 albo 2 funkcjami;
 * dwa prostokąty usunięte 13.12.2026) – tyle co dwie kule (120).
 */
export const bubblesWidth = (b: IslandBubbles) => (b.shape === 'capsule' ? CAPSULE_W : b.items.length * BUBBLE + (b.items.length - 1) * BUBBLE_GAP);
/** Więcej niż jedna kula – pigułka ciaśniejsza (mniejsze marginesy i logo), żeby zmieścił się napis. */
export const bubblesTight = (b: IslandBubbles) => b.shape === 'capsule' || b.items.length > 1;
/** Domyślne kółko „Twój typ” – zostaje stara animacja pierścienia wlatującego w wyspę. */
export const isDefaultBubbles = (b: IslandBubbles) => b.shape === 'ball' && b.items.length === 1 && b.items[0] === 'typ';

/** Dane do baniek – wszystko, co już jest w wyspie (bez osobnych zapytań). */
export interface BubbleData { pct: number; live: LiveStatus | null; unread: number; now?: number }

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
    case 'odlicz': {
      const target = now < TESTS_AT ? TESTS_AT : LAUNCH_AT;
      const days = Math.max(0, Math.ceil((target - now) / 864e5));
      const caption = target === TESTS_AT ? t('do testów') : t('do premiery');
      return { value: t('{n} dni', { n: days }), caption, icon: 'calendar', label: `${t('{n} dni', { n: days })} ${caption}` };
    }
  }
}

/** Kółko z obrazkiem: pierścień typu albo ikona (wspólne dla kuli i lewej części prostokąta). */
function Visual({ k, face, size, d, number = true }: { k: BubbleKey; face: Face; size: number; d: BubbleData; number?: boolean }) {
  if (k === 'typ') return <TypeRing pct={d.pct} size={size} number={number} stroke={number ? 4 : 3.5} />;
  return (
    <View style={[styles.iconDot, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={face.icon ?? 'star'} size={size * 0.46} color={face.dim ? colors.textMuted : colors.text} />
    </View>
  );
}

/** Środek kuli: liczba albo godzina nad krótkim podpisem (typ – sam pierścień). */
function BallFace({ k, face, d }: { k: BubbleKey; face: Face; d: BubbleData }) {
  if (k === 'typ') return <Visual k={k} face={face} size={RING} d={d} />;
  return (
    <View style={{ alignItems: 'center', maxWidth: BUBBLE - 6 }}>
      <T style={[styles.ballValue, face.dim ? { color: colors.textMuted } : null, face.value.length > 4 ? { fontSize: 13 } : null]} maxFontSizeMultiplier={1.1} numberOfLines={1}>{face.value}</T>
      <T style={styles.ballCaption} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{face.caption}</T>
    </View>
  );
}

/** Prostokąt: obrazek po lewej, wartość i podpis po prawej. */
function CapsuleFace({ k, face, d }: { k: BubbleKey; face: Face; d: BubbleData }) {
  const size = 30;
  return (
    <View style={[styles.capsuleRow, { paddingHorizontal: 10, gap: 7 }]}>
      <Visual k={k} face={face} size={size} d={d} number={false} />
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <T style={[styles.capValue, face.dim ? { color: colors.textMuted } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>{face.value}</T>
        <T style={styles.capCaption} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>{face.caption}</T>
      </View>
    </View>
  );
}

/** Szkło jak pigułka (`glass={false}` – sama treść w tym samym kształcie, do animacji wyspy). */
function Glass({ width, center, glass = true, children }: { width: number; center?: boolean; glass?: boolean; children: React.ReactNode }) {
  if (!glass) return <View style={[styles.box, { width }, center ? styles.center : null]}>{children}</View>;
  return (
    <GlassCard padded={false} blur={GLASS_BLUR} tint={LIGHT_TINT} style={[styles.box, { width, borderRadius: BUBBLE / 2 }, center ? styles.center : null]}>
      {children}
    </GlassCard>
  );
}

/**
 * Wszystkie bańki obok pigułki: jedna albo dwie kule, prostokąt z jedną funkcją (obrazek, wartość, podpis)
 * albo prostokąt z dwiema – jak dwie połączone kule pod jednym szkłem, rozdzielone cienką kreską (13.12.2026).
 */
export function BubbleGroup({ b, d, glass = true, content = true }: { b: IslandBubbles; d: BubbleData; glass?: boolean; content?: boolean }) {
  // Samo szkło bez treści (13.12.2026): kopia, która przy otwieraniu / zamykaniu wyspy rozpływa się w pigułce – treść leci osobno,
  // więc w kopii szkła jej nie ma (inaczej napisy dublowały się przy zamykaniu).
  if (!content) {
    return (
      <View style={styles.row}>
        {(b.shape === 'ball' ? b.items : [b.items.join()]).map((k) => <Glass key={k} width={b.shape === 'ball' ? BUBBLE : CAPSULE_W}>{null}</Glass>)}
      </View>
    );
  }
  if (b.shape === 'ball') {
    return (
      <View style={styles.row}>
        {b.items.map((k) => <Glass key={k} width={BUBBLE} center glass={glass}><BallFace k={k} face={bubbleFace(k, d)} d={d} /></Glass>)}
      </View>
    );
  }
  if (b.items.length < 2) {
    const k = b.items[0];
    return <Glass width={CAPSULE_W} glass={glass}><CapsuleFace k={k} face={bubbleFace(k, d)} d={d} /></Glass>;
  }
  return (
    <Glass width={CAPSULE_W} glass={glass}>
      <View style={styles.split}>
        {b.items.map((k, i) => (
          <View key={k} style={[styles.half, i ? styles.halfLine : null]}>
            <BallFace k={k} face={bubbleFace(k, d)} d={d} />
          </View>
        ))}
      </View>
    </Glass>
  );
}

/** Podpis dostępności całej grupy (bańki otwierają wyspę). */
export function bubblesLabel(b: IslandBubbles, d: BubbleData): string {
  return b.items.map((k) => bubbleFace(k, d).label).join(' · ');
}

const styles = StyleSheet.create({
  box: { height: BUBBLE, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: BUBBLE_GAP },
  split: { flex: 1, flexDirection: 'row' },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halfLine: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.22)', marginVertical: 10 },
  capsuleRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  iconDot: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  ballValue: { fontFamily: font.black, fontSize: 17, lineHeight: 19, color: colors.accent, letterSpacing: -0.3 },
  ballCaption: { fontFamily: font.semibold, fontSize: 10, lineHeight: 12, color: colors.text, opacity: 0.85 },
  capValue: { fontFamily: font.black, fontSize: 15, lineHeight: 18, color: colors.text, letterSpacing: -0.2 },
  capCaption: { fontFamily: font.semibold, fontSize: 11, lineHeight: 13, color: colors.textMuted },
});
