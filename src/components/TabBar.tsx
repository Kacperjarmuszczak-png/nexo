import { usePathname, useRouter, type Href } from 'expo-router';
import { leaveThen } from '../lib/nav';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, space } from '../theme/tokens';
import { refreshUnread, unreadLabel, useUnread } from '../lib/unread';
import { GlassCard } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { t } from '../i18n';

export const TABS: { href: Href; path: string; label: string; icon: IconName }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: 'card' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: 'list' },
  { href: '/sparks', path: '/sparks', label: 'Czaty', icon: 'chat' },
  { href: '/me', path: '/me', label: 'Ty', icon: 'person' },
];

const BAR_HEIGHT = 66;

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
/**
 * Szerokość paska z poprzedniego pokazania (7.12.2026, z nagrania właściciela): pasek montuje się od nowa po powrocie
 * z czatu czy profilu – dawniej soczewka startowała z „Odkrywaj” i dopiero dojeżdżała. Teraz od pierwszej klatki stoi
 * na aktywnej zakładce.
 */
let lastWidth = 0;
/** Pas przy lewej krawędzi ekranu – tam zaczyna się gest „wstecz” iPhone'a, nie przeciąganie soczewki. */
const EDGE = 28;

/** Aktywna zakładka; -1 na ekranie spoza paska (np. dawny adres Podobieństwa) – wtedy soczewka jest schowana. */
function activeIndex(pathname: string): number {
  return TABS.findIndex((tab) => pathname === tab.path);
}

/**
 * Pływający, szklany pasek zakładek w stylu iOS 26: zaznaczenie to szklana „soczewka”, którą można
 * przeciągać palcem po pasku (podczas przeciągania lekko rośnie i robi się przezroczysta), a po puszczeniu
 * dociąga sprężyście do najbliższej zakładki i ją otwiera. Dotknięcie zakładki przesuwa soczewkę płynnie.
 * Przy „Czaty” różowy licznik nieprzeczytanych wiadomości i nowych par (`useUnread`).
 */
export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const [width, setWidth] = useState(lastWidth);
  const current = activeIndex(pathname);
  const off = current < 0;
  const tabW = width > 0 ? (width - PAD * 2) / TABS.length : 0;

  const x = useSharedValue(tabW ? Math.max(current, 0) * tabW : 0);
  const drag = useSharedValue(0);
  const startX = useSharedValue(0);
  const ignore = useSharedValue(false);

  useEffect(() => {
    void refreshUnread();
  }, [pathname]);

  // Soczewka jedzie do aktywnej zakładki; pierwsze ustawienie i zmiana szerokości (obrót) – bez animacji.
  const placed = useSharedValue(tabW > 0);
  const placedW = useRef(tabW);
  useEffect(() => {
    if (!tabW) return;
    // Poza zakładkami (czat, profil, menu – pasek czeka pod spodem) soczewka zostaje na ostatniej zakładce:
    // dawniej jechała na „Odkrywaj”, a po powrocie z powrotem (7.12.2026, z nagrania właściciela).
    if (current < 0 && placed.value && placedW.current === tabW) return;
    const target = Math.max(current, 0) * tabW;
    if (placed.value && placedW.current === tabW) {
      if (Math.abs(x.value - target) > 0.5) x.value = withSpring(target, SPRING);
    } else {
      x.value = target;
      placed.value = true;
    }
    placedW.current = tabW;
  }, [current, tabW, x, placed]);

  const go = (i: number) => {
    if (i !== activeIndex(pathname)) leaveThen(() => router.replace(TABS[i].href));
  };
  // Po przeciągnięciu soczewki przeglądarka/system zgłasza jeszcze „dotknięcie” zakładki, na której
  // zaczął się ruch – ignorujemy je chwilę, żeby nie cofało wyboru.
  // 6.12.2026 (z nagrania właściciela): dawniej flaga „przeciągano” zostawała włączona na stałe, gdy system przerwał
  // przeciąganie (iPhone) – wtedy żadne dotknięcie zakładki już nie działało. Teraz liczy się czas ostatniego przeciągania.
  const draggedAt = useRef(0);
  const markDrag = () => {
    draggedAt.current = Date.now();
  };
  const endDrag = (i: number) => {
    draggedAt.current = Date.now();
    go(i);
  };
  const tap = (i: number) => {
    if (Date.now() - draggedAt.current > 400) go(i);
  };
  // Przerwane przeciąganie: soczewka wraca na aktywną zakładkę.
  const snapBack = () => {
    draggedAt.current = Date.now();
    if (tabW) x.value = withSpring(Math.max(activeIndex(pathname), 0) * tabW, SPRING);
  };

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    onActivate: (e) => {
      'worklet';
      // Ruch od samej krawędzi ekranu to gest „wstecz” systemu – soczewka zostaje na miejscu.
      ignore.value = e.absoluteX - e.translationX < EDGE;
      if (ignore.value) return;
      startX.value = x.value;
      drag.value = withSpring(1, SPRING);
      scheduleOnRN(markDrag);
    },
    onUpdate: (e) => {
      'worklet';
      if (!tabW || ignore.value) return;
      const nx = Math.min(Math.max(startX.value + e.translationX, -PAD), tabW * (TABS.length - 1) + PAD);
      x.value = nx;
    },
    onDeactivate: (e) => {
      'worklet';
      if (ignore.value) {
        ignore.value = false;
        return;
      }
      drag.value = withSpring(0, SPRING);
      if (e.canceled) {
        scheduleOnRN(snapBack);
        return;
      }
      if (!tabW) return;
      const idx = Math.round(Math.min(Math.max(x.value / tabW, 0), TABS.length - 1));
      x.value = withSpring(idx * tabW, SPRING);
      scheduleOnRN(endDrag, idx);
    },
  });

  const lensStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scaleX: 1 + drag.value * 0.14 }, { scaleY: 1 + drag.value * 0.2 }],
    // Do pierwszego ustawienia na aktywnej zakładce niewidoczna – bez mignięcia na „Odkrywaj” po powrocie z czatu.
    // Na ekranie spoza paska widoczna tylko w czasie przeciągania.
    opacity: placed.value ? 1 : 0,
    // Aktywna kapsułka: przejrzysta soczewka z jasną krawędzią; przy przeciąganiu jeszcze jaśniejsza krawędź.
    backgroundColor: `rgba(255,255,255,${0.12 - drag.value * 0.08})`,
    // Jednolita ramka dookoła; przy przeciąganiu jaśniejsza.
    borderColor: `rgba(255,255,255,${0.34 + drag.value * 0.4})`,
  }));

  // Poza zakładkami soczewka widoczna tylko przy przeciąganiu. Przełączane zwykłym stylem (od razu w tej samej klatce):
  // w stylu animowanym stara wartość `off` trzymała się jeszcze klatkę po powrocie z czatu – soczewka mrugała (7.12.2026).
  const dragOnly = useAnimatedStyle(() => ({ opacity: drag.value }));
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(insets.bottom) }]}>
      <GestureDetector gesture={pan}>
        <View style={styles.bar} accessibilityRole="tablist" onLayout={(e) => {
          // Ukryty pasek (pod czatem / profilem) zgłasza szerokość 0 – nie zapamiętujemy jej, inaczej po powrocie
          // soczewka znikała na kilka klatek i pojawiała się dopiero po nowym pomiarze (mrugnięcie, 7.12.2026).
          const w = e.nativeEvent.layout.width;
          if (w > 0) { lastWidth = w; setWidth(w); }
        }}>
          <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.glass]} />
          {tabW ? (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, off ? dragOnly : { opacity: 1 }]}>
              <Animated.View style={[styles.lens, { width: tabW }, lensStyle]} />
            </Animated.View>
          ) : null}
          {TABS.map((tab, i) => (
            <TabItem key={tab.path} tab={tab} index={i} active={i === current} off={off} x={x} drag={drag} tabW={tabW} badge={tab.path === '/sparks' ? unread : 0} onPress={() => tap(i)} />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

/**
 * Zakładka: biała ikona i podpis, a nad nimi różowa wersja, której widoczność zależy od tego, jak blisko
 * jest soczewka – kolor przechodzi płynnie przy przeciąganiu, bez przerenderowania paska (gest trwa dalej).
 * Biała wersja gaśnie w tym samym tempie, w jakim zapala się różowa (bez białej obwódki pod aktywną zakładką).
 */
function TabItem({ tab, index, active, off, x, drag, tabW, badge, onPress }: {
  tab: (typeof TABS)[number]; index: number; active: boolean; off: boolean; x: SharedValue<number>; drag: SharedValue<number>; tabW: number; badge: number; onPress: () => void;
}) {
  // Na ekranie spoza paska żadna zakładka nie świeci – tylko w czasie przeciągania soczewki.
  // 7.12.2026: wartości soczewki czytane wprost w stylach – na webie styl liczony przez osobną funkcję nie śledził
  // przesunięcia soczewki i różowa była zawsze poprzednia zakładka.
  const lit = useAnimatedStyle(() => {
    const near = tabW ? Math.max(0, 1 - Math.abs(x.value - index * tabW) / (tabW * 0.6)) : active ? 1 : 0;
    return { opacity: off ? near * drag.value : near };
  });
  // 6.12.2026: biała wersja gaśnie, gdy zapala się różowa – inaczej spod grubszej różowej ikony i podpisu wystawały białe brzegi
  const dim = useAnimatedStyle(() => {
    const near = tabW ? Math.max(0, 1 - Math.abs(x.value - index * tabW) / (tabW * 0.6)) : active ? 1 : 0;
    return { opacity: 1 - (off ? near * drag.value : near) };
  });
  const content = (color: string, bold: boolean) => (
    <>
      <Icon name={tab.icon} size={22} color={color} strokeWidth={bold ? 2.2 : 1.8} />
      <T style={[styles.label, bold && styles.labelActive]} numberOfLines={1}>{t(tab.label)}</T>
    </>
  );
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={badge ? t('{tab}, nieprzeczytane: {n}', { tab: t(tab.label), n: badge }) : t(tab.label)} onPress={onPress} style={styles.tab}>
      <Animated.View style={[styles.tabInner, dim]}>{content(colors.text, false)}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tabInner, lit]}>{content(colors.accent, true)}</Animated.View>
      {badge ? (
        <View style={styles.badge} pointerEvents="none">
          <T style={styles.badgeText}>{unreadLabel(badge)}</T>
        </View>
      ) : null}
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
  },
  tab: { flex: 1, minHeight: BAR_HEIGHT - PAD * 2, minWidth: MIN_TOUCH, borderRadius: 24 },
  tabInner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
  labelActive: { color: colors.accent, fontFamily: font.bold },
  badge: { position: 'absolute', top: 4, left: '54%', minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.9)' },
  badgeText: { fontFamily: font.bold, fontSize: 11, lineHeight: 13, color: '#1a0610' },
});
