import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, space } from '../theme/tokens';
import { api } from '../lib/api';
import { GlassCard } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { T } from './Text';

export const TABS: { href: Href; path: string; label: string; icon: IconName }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: 'card' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: 'list' },
  { href: '/sparks', path: '/sparks', label: 'Iskry', icon: 'chat' },
  { href: '/me', path: '/me', label: 'Ty', icon: 'person' },
];

const BAR_HEIGHT = 66;

/** Odstęp paska od dołu ekranu: tuż nad paskiem „home” iPhone'a, a nie cały margines bezpieczeństwa wyżej. */
export function bottomOffset(insetBottom: number): number {
  return Math.max(insetBottom - 20, space.sm);
}

/** Ile miejsca treść ekranu musi zostawić wolnego nad pływającym paskiem. */
export function tabBarSpace(insetBottom: number): number {
  return bottomOffset(insetBottom) + BAR_HEIGHT + space.sm;
}

/** Wewnętrzny margines paska (odstęp kapsułki od krawędzi). */
const PAD = 5;
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

function activeIndex(pathname: string): number {
  const i = TABS.findIndex((t) => pathname === t.path || (t.path === '/discover' && pathname === '/train'));
  return i < 0 ? 0 : i;
}

/**
 * Pływający, szklany pasek zakładek w stylu iOS 26: zaznaczenie to szklana „soczewka”, którą można
 * przeciągać palcem po pasku (podczas przeciągania lekko rośnie i robi się przezroczysta), a po puszczeniu
 * dociąga sprężyście do najbliższej zakładki i ją otwiera. Dotknięcie zakładki przesuwa soczewkę płynnie.
 * Kropka przy „Iskry”, gdy jakaś iskra czeka na Twój ruch (ustalenie zasad).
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
      .then((list) => alive && setSparkDot(list.some((s) => s.status === 'rules_pending' && !s.myRulesSet)))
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

  const lensStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scaleX: 1 + drag.value * 0.14 }, { scaleY: 1 + drag.value * 0.2 }],
    // Aktywna kapsułka ciemniejsza od paska (jak w iOS 26); przy przeciąganiu robi się przezroczystą soczewką.
    backgroundColor: `rgba(10,6,8,${0.3 - drag.value * 0.28})`,
    borderTopColor: `rgba(255,255,255,${0.12 + drag.value * 0.6})`,
    borderBottomColor: `rgba(255,255,255,${0.06 + drag.value * 0.45})`,
    borderLeftColor: `rgba(255,255,255,${0.08 + drag.value * 0.45})`,
    borderRightColor: `rgba(255,255,255,${0.08 + drag.value * 0.45})`,
    shadowOpacity: drag.value * 0.35,
  }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(insets.bottom) }]}>
      <GestureDetector gesture={pan}>
        <View style={styles.bar} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <GlassCard padded={false} blur={30} tint="rgba(150,140,145,0.16)" style={[StyleSheet.absoluteFill, styles.glass]} />
          {tabW ? <Animated.View pointerEvents="none" style={[styles.lens, { width: tabW }, lensStyle]} /> : null}
          {TABS.map((t, i) => (
            <TabItem key={t.path} tab={t} index={i} active={i === current} x={x} tabW={tabW} dot={t.path === '/sparks' && sparkDot} onPress={() => tap(i)} />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

/**
 * Zakładka: biała ikona i podpis, a nad nimi różowa wersja, której widoczność zależy od tego, jak blisko
 * jest soczewka – kolor przechodzi płynnie przy przeciąganiu, bez przerenderowania paska (gest trwa dalej).
 */
function TabItem({ tab, index, active, x, tabW, dot, onPress }: {
  tab: (typeof TABS)[number]; index: number; active: boolean; x: SharedValue<number>; tabW: number; dot: boolean; onPress: () => void;
}) {
  const lit = useAnimatedStyle(() => ({
    opacity: tabW ? Math.max(0, 1 - Math.abs(x.value - index * tabW) / (tabW * 0.6)) : active ? 1 : 0,
  }));
  const content = (color: string, bold: boolean) => (
    <>
      <Icon name={tab.icon} size={22} color={color} strokeWidth={bold ? 2.2 : 1.8} />
      <T style={[styles.label, bold && styles.labelActive]} numberOfLines={1}>{tab.label}</T>
    </>
  );
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={tab.label} onPress={onPress} style={styles.tab}>
      <View style={styles.tabInner}>{content(colors.text, false)}</View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tabInner, lit]}>{content(colors.accent, true)}</Animated.View>
      {dot ? <View style={styles.dot} accessibilityLabel="Nowa iskra" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: PAD, width: '100%', maxWidth: 440 },
  // Przezroczyste szkło: zdjęcie karty widać pod paskiem.
  glass: { borderRadius: 32 },
  lens: {
    position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 27, borderWidth: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowRadius: 14,
  },
  tab: { flex: 1, minHeight: BAR_HEIGHT - PAD * 2, minWidth: MIN_TOUCH, borderRadius: 24 },
  tabInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
  labelActive: { color: colors.accent, fontFamily: font.bold },
  dot: { position: 'absolute', top: 8, left: '58%', width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: 'rgba(18,4,8,0.9)' },
});
