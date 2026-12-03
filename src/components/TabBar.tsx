import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, MIN_TOUCH, space } from '../theme/tokens';
import { api } from '../lib/api';
import { GlassFill } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { T } from './Text';

export const TABS: { href: Href; path: string; label: string; icon: IconName }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: 'card' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: 'list' },
  { href: '/sparks', path: '/sparks', label: 'Czaty', icon: 'chat' },
  { href: '/me', path: '/me', label: 'Ty', icon: 'person' },
];

const BAR_HEIGHT = 64;

/**
 * Odstęp paska od dołu ekranu. Kreska „home” iPhone'a leży ok. 8–14 pt od dołu, a margines bezpieczeństwa to 34 pt.
 * Pasek kończy się 12 pt poniżej marginesu (ok. 22 pt od dołu), więc kreska jest dokładnie pośrodku między paskiem
 * a dolną krawędzią ekranu – tyle samo miejsca nad nią i pod nią. Bez marginesu (komputer) – mały odstęp.
 */
export function bottomOffset(insetBottom: number): number {
  return insetBottom > 0 ? Math.max(insetBottom - 12, space.sm) : space.sm;
}

/** Ile miejsca treść ekranu musi zostawić wolnego nad pływającym paskiem. */
export function tabBarSpace(insetBottom: number): number {
  return bottomOffset(insetBottom) + BAR_HEIGHT + space.sm;
}

/** Wewnętrzny margines paska (odstęp kapsułki od krawędzi). */
const PAD = 5;
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

function activeIndex(pathname: string): number {
  const i = TABS.findIndex((t) => pathname === t.path);
  return i < 0 ? 0 : i;
}

/**
 * Pływający, szklany pasek zakładek w stylu iOS 26: zaznaczenie to szklana „soczewka”, którą można
 * przeciągać palcem po pasku (podczas przeciągania lekko rośnie i robi się przezroczysta), a po puszczeniu
 * dociąga sprężyście do najbliższej zakładki i ją otwiera. Dotknięcie zakładki przesuwa soczewkę płynnie.
 * Kropka przy „Czaty”, gdy jakaś iskra czeka na Twój ruch (ustalenie zasad).
 */
export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [sparkDot, setSparkDot] = useState(false);
  const [width, setWidth] = useState(0);
  const current = activeIndex(pathname);
  const tabW = width > 0 ? (width - PAD * 2) / TABS.length : 0;

  const x = useSharedValue(0);
  const drag = useSharedValue(0);
  const startX = useSharedValue(0);

  useEffect(() => {
    let alive = true;
    api.listSparks()
      .then(async (list) => {
        // Kropka: nowa para, w której jeszcze nikt nie napisał.
        for (const s of list.filter((x) => x.status === 'active')) {
          if ((await api.listMessages(s.matchId).catch(() => [1])).length === 0) return alive && setSparkDot(true);
        }
        if (alive) setSparkDot(false);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);

  // Soczewka jedzie do aktywnej zakładki (pierwszy pomiar – bez animacji).
  const placed = useSharedValue(false);
  useEffect(() => {
    if (!tabW) return;
    const target = current * tabW;
    if (placed.value) x.value = withSpring(target, SPRING);
    else {
      x.value = target;
      placed.value = true;
    }
  }, [current, tabW, x, placed]);

  const go = (i: number) => {
    if (i !== activeIndex(pathname)) router.replace(TABS[i].href);
  };
  // Po przeciągnięciu soczewki przeglądarka/system zgłasza jeszcze „dotknięcie” zakładki, na której
  // zaczął się ruch – ignorujemy je chwilę, żeby nie cofało wyboru.
  const dragged = useRef(false);
  const markDrag = () => {
    dragged.current = true;
  };
  const endDrag = (i: number) => {
    go(i);
    setTimeout(() => {
      dragged.current = false;
    }, 400);
  };
  const tap = (i: number) => {
    if (!dragged.current) go(i);
  };

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    onActivate: () => {
      'worklet';
      startX.value = x.value;
      drag.value = withSpring(1, SPRING);
      scheduleOnRN(markDrag);
    },
    onUpdate: (e) => {
      'worklet';
      if (!tabW) return;
      const nx = Math.min(Math.max(startX.value + e.translationX, -PAD), tabW * (TABS.length - 1) + PAD);
      x.value = nx;
    },
    onDeactivate: () => {
      'worklet';
      drag.value = withSpring(0, SPRING);
      if (!tabW) return;
      const idx = Math.round(Math.min(Math.max(x.value / tabW, 0), TABS.length - 1));
      x.value = withSpring(idx * tabW, SPRING);
      scheduleOnRN(endDrag, idx);
    },
  });

  // Kropla jedzie za palcem (przy przeciąganiu lekko rośnie), a za nią z opóźnieniem jej poświata – widać ją tylko
  // w ruchu, jak smugę szkła. Do pierwszego ustawienia niewidoczne – bez mignięcia na „Odkrywaj” po powrocie z czatu.
  // Wartości wprost w każdym stylu (nie przez pomocniczą funkcję) – na webie animacja śledzi tylko te, które widzi.
  const trail = useSharedValue(0);
  useAnimatedReaction(
    () => x.value,
    (v, prev) => {
      trail.value = prev === null ? v : withSpring(v, TRAIL_SPRING);
    },
  );
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scale: 1 + drag.value * 0.06 }],
    opacity: placed.value ? 1 : 0,
  }));
  const trailStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: trail.value }],
    opacity: placed.value && tabW ? Math.min(0.75, Math.abs(x.value - trail.value) / (tabW * 0.35)) : 0,
  }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(insets.bottom) }]}>
      <GestureDetector gesture={pan}>
        <View style={styles.bar} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glass, WEB_BAR]}>
            <GlassFill blur={28} saturate={170} brightness={1} tint={BAR_TINT} />
          </View>
          {tabW ? <Animated.View pointerEvents="none" style={[styles.thumb, styles.trail, WEB_TRAIL, { width: tabW + THUMB_OUT * 2 }, trailStyle]} /> : null}
          {tabW ? <Animated.View pointerEvents="none" style={[styles.thumb, WEB_THUMB, { width: tabW + THUMB_OUT * 2 }, thumbStyle]} /> : null}
          {TABS.map((t, i) => (
            <TabItem key={t.path} tab={t} index={i} active={i === current} x={x} tabW={tabW} dot={t.path === '/sparks' && sparkDot} onPress={() => tap(i)} />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

/** Zakładka: przygaszona biała ikona i podpis; wybrana – w kolorze akcentu i pogrubiona. */
function TabContent({ tab, lit }: { tab: (typeof TABS)[number]; lit: boolean }) {
  const color = lit ? ACCENT : MUTED;
  return (
    <>
      <View style={lit ? ICON_GLOW : ICON_SHADOW}>
        <Icon name={tab.icon} size={23} color={color} strokeWidth={lit ? 2.2 : 1.9} />
      </View>
      <T style={[styles.label, { color }, lit && styles.labelActive]} numberOfLines={1}>{tab.label}</T>
    </>
  );
}

/**
 * Zakładka: przygaszona wersja, a nad nią wybrana (akcent), której widoczność zależy od tego, jak blisko jest
 * kropla – kolor przechodzi płynnie, gdy kropla dojeżdża, bez przerenderowania paska (gest trwa dalej).
 */
function TabItem({ tab, index, active, x, tabW, dot, onPress }: {
  tab: (typeof TABS)[number]; index: number; active: boolean; x: SharedValue<number>; tabW: number; dot: boolean; onPress: () => void;
}) {
  const lit = useAnimatedStyle(() => ({
    opacity: tabW ? Math.max(0, 1 - Math.abs(x.value - index * tabW) / (tabW * 0.5)) : active ? 1 : 0,
  }));
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={tab.label} onPress={onPress} style={[styles.tab, WEB_TOUCH]}>
      {({ pressed }) => (
        <View style={[styles.tabPress, pressed && styles.pressed]}>
          <View style={styles.tabInner}><TabContent tab={tab} lit={false} /></View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tabInner, lit]}><TabContent tab={tab} lit /></Animated.View>
          {dot ? <View style={styles.dot} accessibilityLabel="Nowa iskra" /> : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Pasek jak szklany przełącznik z kroplą (wzór właściciela – nagranie, 3.12.2026): ciemny szklany tor z połyskiem u góry,
 * wybrana zakładka pod przejrzystą kroplą wyższą od toru (jasna obwódka, z lewej chłodna, z prawej ciepła),
 * za kroplą w ruchu ciągnie się jej poświata; wybrany podpis w kolorze akcentu, pozostałe przygaszone.
 */
const BAR_TINT = 'rgba(20,22,24,0.42)';
const ACCENT = '#FF6BB5';
const MUTED = 'rgba(255,255,255,0.62)';
/** O ile kropla wystaje poza tor (z każdej strony). */
const THUMB_OUT = 3;
/** Poświata goni kroplę miękką sprężyną – w ruchu zostaje chwilę z tyłu. */
const TRAIL_SPRING = { damping: 16, stiffness: 120, mass: 0.9 };
const DOT = '#FF6BB5';

const web = <T,>(style: object): T => (Platform.OS === 'web' ? style : null) as unknown as T;
/** Web / Safari na iOS: bez zaznaczania tekstu i szarego podświetlenia dotyku. */
const WEB_TOUCH = web<ViewStyle>({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', WebkitTouchCallout: 'none', cursor: 'pointer' });
/** Cień pod ikoną – czytelna na jasnym zdjęciu; wybrana z delikatną poświatą w kolorze akcentu. */
const ICON_SHADOW = web<ViewStyle>({ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))' });
const ICON_GLOW = web<ViewStyle>({ filter: 'drop-shadow(0 0 4px rgba(255,107,181,0.45))' });
/** Tor: połysk u góry, cień wewnątrz u dołu, cienki jasny brzeg, cień pod spodem. */
const WEB_BAR = web<ViewStyle>({
  boxShadow: [
    'inset 0 1px 0.5px rgba(255,255,255,0.35)', 'inset 0 -1px 0.5px rgba(255,255,255,0.10)',
    'inset 0 10px 14px -8px rgba(255,255,255,0.10)', 'inset 0 -10px 14px -8px rgba(0,0,0,0.35)',
    '0 0 0 0.5px rgba(0,0,0,0.55)', '0 10px 26px rgba(0,0,0,0.35)',
  ].join(', '),
});
/** Kropla: przejrzyste szkło z połyskiem, obwódka chłodna z lewej i ciepła z prawej, miękki cień. */
const WEB_THUMB = web<ViewStyle>({
  backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 45%, rgba(255,255,255,0.02) 70%, rgba(255,255,255,0.08) 100%)',
  boxShadow: [
    'inset 0 0 0 1px rgba(255,255,255,0.38)', 'inset 0 1.5px 1px rgba(255,255,255,0.55)',
    'inset 4px 0 6px -3px rgba(150,205,255,0.55)', 'inset -4px 0 6px -3px rgba(255,205,160,0.55)',
    '0 4px 12px rgba(0,0,0,0.35)',
  ].join(', '),
});
/** Poświata w ruchu: sama obwódka kropli, chłodna i ciepła. */
const WEB_TRAIL = web<ViewStyle>({
  boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.3), inset 4px 0 6px -3px rgba(150,205,255,0.45), inset -4px 0 6px -3px rgba(255,205,160,0.5)',
});
const LABEL_SHADOW: TextStyle = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } };

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: PAD, width: '100%', maxWidth: 440 },
  // Ciemny szklany tor: zdjęcie karty prześwituje rozmyte.
  glass: { borderRadius: 9999, overflow: 'hidden', borderWidth: Platform.OS === 'web' ? 0 : StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)' },
  // Kropla: wyższa od toru (wystaje u góry i u dołu), przejrzysta.
  thumb: {
    position: 'absolute', left: PAD - THUMB_OUT, top: -THUMB_OUT, bottom: -THUMB_OUT, borderRadius: 9999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: Platform.OS === 'web' ? 0 : 1, borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  trail: { backgroundColor: 'transparent', shadowOpacity: 0 },
  tab: { flex: 1, minHeight: BAR_HEIGHT - PAD * 2, minWidth: MIN_TOUCH, borderRadius: 24 },
  tabPress: { flex: 1, ...web<ViewStyle>({ transitionProperty: 'transform', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' }) },
  pressed: { transform: [{ scale: 0.95 }] },
  tabInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: font.semibold, fontSize: 12.5, ...LABEL_SHADOW },
  labelActive: { fontFamily: font.bold },
  dot: { position: 'absolute', top: 8, left: '58%', width: 9, height: 9, borderRadius: 5, backgroundColor: DOT, borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.9)' },
});
