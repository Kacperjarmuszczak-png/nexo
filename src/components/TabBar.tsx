import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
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

  // Pigułka jedzie za palcem; przy przeciąganiu rośnie (jednakowo w obu osiach, żeby powiększenie nie zniekształcało)
  // i z ciemnej robi się przejrzystą soczewką.
  // Do pierwszego ustawienia na aktywnej zakładce obie niewidoczne – bez mignięcia na „Odkrywaj” po powrocie z czatu.
  const move = () => {
    'worklet';
    return [{ translateX: x.value }, { scale: 1 + drag.value * (LENS_ZOOM - 1) }];
  };
  const pillStyle = useAnimatedStyle(() => ({ transform: move(), opacity: placed.value ? 1 - drag.value : 0 }));
  const lensStyle = useAnimatedStyle(() => ({ transform: move(), opacity: placed.value ? drag.value : 0 }));
  // Powiększona kopia zakładek w soczewce – przesunięta tak, by pod soczewką była ta sama zakładka co na pasku.
  const zoomRow = useAnimatedStyle(() => ({ transform: [{ translateX: -x.value }] }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(insets.bottom) }]}>
      <GestureDetector gesture={pan}>
        <View style={styles.bar} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glass, WEB_BAR]}>
            <GlassFill blur={28} saturate={170} brightness={1.05} tint={BAR_TINT} />
          </View>
          {tabW ? (
            <Animated.View pointerEvents="none" style={[styles.pill, { width: tabW }, pillStyle]} />
          ) : null}
          {TABS.map((t, i) => (
            <TabItem key={t.path} tab={t} index={i} active={i === current} x={x} tabW={tabW} dot={t.path === '/sparks' && sparkDot} onPress={() => tap(i)} />
          ))}
          {tabW ? (
            <Animated.View pointerEvents="none" style={[styles.lens, { width: tabW }, lensStyle]}>
              <View style={[StyleSheet.absoluteFill, styles.lensClip]}>
                <GlassFill blur={6} saturate={140} brightness={1.15} tint="rgba(255,255,255,0.08)" />
                <Animated.View style={[styles.zoomRow, { width: tabW * TABS.length }, zoomRow]}>
                  {TABS.map((t) => (
                    <View key={t.path} style={[styles.tabInner, { width: tabW }]}><TabContent tab={t} bold /></View>
                  ))}
                </Animated.View>
              </View>
              <View style={[StyleSheet.absoluteFill, styles.lensRim, WEB_PRISM]} />
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

function TabContent({ tab, bold }: { tab: (typeof TABS)[number]; bold: boolean }) {
  return (
    <>
      <View style={ICON_SHADOW}>
        <Icon name={tab.icon} size={23} color="#FFFFFF" strokeWidth={bold ? 2.3 : 1.9} />
      </View>
      <T style={[styles.label, bold && styles.labelActive]} numberOfLines={1}>{tab.label}</T>
    </>
  );
}

/**
 * Zakładka: biała ikona i podpis, a nad nimi pogrubiona wersja, której widoczność zależy od tego, jak blisko
 * jest pigułka – przechodzi płynnie przy przeciąganiu, bez przerenderowania paska (gest trwa dalej).
 */
function TabItem({ tab, index, active, x, tabW, dot, onPress }: {
  tab: (typeof TABS)[number]; index: number; active: boolean; x: SharedValue<number>; tabW: number; dot: boolean; onPress: () => void;
}) {
  const lit = useAnimatedStyle(() => ({
    opacity: tabW ? Math.max(0, 1 - Math.abs(x.value - index * tabW) / (tabW * 0.6)) : active ? 1 : 0,
  }));
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={tab.label} onPress={onPress} style={[styles.tab, WEB_TOUCH]}>
      {({ pressed }) => (
        <View style={[styles.tabPress, pressed && styles.pressed]}>
          <View style={styles.tabInner}><TabContent tab={tab} bold={false} /></View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tabInner, lit]}><TabContent tab={tab} bold /></Animated.View>
          {dot ? <View style={styles.dot} accessibilityLabel="Nowa iskra" /> : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Szkło kapsuły w stylu Liquid Glass z iOS 26 (wzór właściciela 3.12.2026): neutralne, szare, przejrzyste –
 * zdjęcie prześwituje rozmyte; aktywna zakładka w ciemnej pigułce, biała i pogrubiona.
 */
const BAR_TINT = 'rgba(128,128,128,0.16)';
/** Powiększenie soczewki przy przeciąganiu (wychodzi nad i pod pasek). */
const LENS_ZOOM = 1.32;
const DOT = '#FF6BB5';

const web = <T,>(style: object): T => (Platform.OS === 'web' ? style : null) as unknown as T;
/** Web / Safari na iOS: bez zaznaczania tekstu i szarego podświetlenia dotyku. */
const WEB_TOUCH = web<ViewStyle>({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent', WebkitTouchCallout: 'none', cursor: 'pointer' });
/** Cień pod białą ikoną – czytelna na jasnym zdjęciu. */
const ICON_SHADOW = web<ViewStyle>({ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))' });
/** Krawędź kapsuły: jasne światło u góry, ciemny obrys i cień pod spodem. */
const WEB_BAR = web<ViewStyle>({
  boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.26), inset 0 -1px 1px rgba(255,255,255,0.08), 0 0 0 0.5px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.3)',
});
/** Brzeg soczewki: rozszczepione światło (róż, błękit, żółć) jak w szklanej kropli. */
const WEB_PRISM = web<ViewStyle>({
  boxShadow: [
    'inset 3px 0 4px -1px rgba(255,80,200,0.55)', 'inset -3px 0 4px -1px rgba(60,200,255,0.55)',
    'inset 0 3px 4px -1px rgba(255,240,140,0.5)', 'inset 0 -3px 4px -1px rgba(120,255,200,0.4)',
    'inset 0 0 0 1px rgba(255,255,255,0.55)', '0 6px 18px rgba(0,0,0,0.35)',
  ].join(', '),
});
const LABEL_SHADOW: TextStyle = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } };

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: PAD, width: '100%', maxWidth: 440 },
  // Kapsuła z neutralnego szkła: zdjęcie karty prześwituje rozmyte.
  glass: { borderRadius: 9999, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)' },
  // Aktywna zakładka: ciemna, przydymiona pigułka.
  pill: {
    position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 9999,
    backgroundColor: 'rgba(0,0,0,0.34)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.10)',
  },
  // Soczewka przy przeciąganiu: przejrzysta kropla z powiększoną kopią zakładek.
  lens: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 9999 },
  lensClip: { borderRadius: 9999, overflow: 'hidden' },
  lensRim: { borderRadius: 9999, borderWidth: Platform.OS === 'web' ? 0 : 1, borderColor: 'rgba(255,255,255,0.6)' },
  zoomRow: { position: 'absolute', top: 0, bottom: 0, left: 0, flexDirection: 'row' },
  tab: { flex: 1, minHeight: BAR_HEIGHT - PAD * 2, minWidth: MIN_TOUCH, borderRadius: 24 },
  tabPress: { flex: 1, ...web<ViewStyle>({ transitionProperty: 'transform', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' }) },
  pressed: { transform: [{ scale: 0.95 }] },
  tabInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: font.semibold, fontSize: 12.5, color: '#FFFFFF', ...LABEL_SHADOW },
  labelActive: { fontFamily: font.bold },
  dot: { position: 'absolute', top: 8, left: '58%', width: 9, height: 9, borderRadius: 5, backgroundColor: DOT, borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.9)' },
});
