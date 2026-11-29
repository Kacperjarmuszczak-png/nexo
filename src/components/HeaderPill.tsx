import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { describeType } from '../lib/matching';
import { useSession } from '../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { IconRow } from './bits';
import { GlassCard, GlassFill, glassRim } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';
import { TypeRing } from './TypeRing';
import { Wordmark } from './Wordmark';
import { Chip } from './ui-chip';

export type Section = 'Odkrywaj' | 'Oczekujące' | 'Podobieństwo' | 'Iskry' | 'Iskra' | 'Ty' | 'Granice i zgoda' | 'Ustawienia';

/** Pozycja pigułki na ekranie – punkt startowy animacji „wyspy”. */
/** Pozycja pigułki (bez bańki) i szerokość napisu z nazwą widoku – punkt startowy animacji. */
interface Rect { x: number; y: number; w: number; h: number; titleW: number }

/**
 * Górna pigułka: „Nexo  [widok] ⌄”. Po rejestracji dotknięcie rozwija ją jak wyspę w panel menu
 * (sprężyście rośnie z miejsca pigułki, zawartość pojawia się chwilę później): przełączanie widoków,
 * postęp poznawania typu, granice i zgoda, ustawienia. Zamknięcie zwija panel z powrotem do pigułki.
 */
export function HeaderPill({ title, menu = true }: { title: string; menu?: boolean }) {
  const { me } = useSession();
  const [rect, setRect] = useState<Rect | null>(null);
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const titleW = useRef(0);
  const enabled = menu && me?.onboardingStep === 'done' && me.status === 'active';
  // Szeroka pigułka: prawie cała szerokość ekranu (24 px marginesu), jak otwarta wyspa.
  const { width: screenW } = useWindowDimensions();
  const groupW = Math.min(screenW - space.xl * 2, 440);
  // Po rejestracji obok pigułki stoi osobna okrągła bańka z pierścieniem „ile Nexo zna Twój typ”.
  const pillW = enabled ? groupW - BUBBLE - BUBBLE_GAP : groupW;
  const pct = Math.round((me?.confidence ?? 0) * 100);
  const openMenu = () => {
    ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setRect({ x, y, w, h, titleW: titleW.current }));
  };
  return (
    <View style={styles.wrap}>
      {/* Wyspa rozrasta się z pigułki, a pierścień z bańki wlatuje do niej osobno. */}
      <View style={[styles.group, rect ? { opacity: 0 } : null]}>
        <View ref={ref} collapsable={false}>
        <Pressable
          accessibilityRole={enabled ? 'button' : 'header'}
          accessibilityLabel={enabled ? `Menu. Teraz: ${title}` : title}
          disabled={!enabled}
          onPress={openMenu}
          // Jak w iPhonie: pod palcem pigułka lekko się wciska.
          style={({ pressed }) => (pressed && enabled ? styles.pressed : null)}
        >
          <GlassCard padded={false} {...ISLAND_GLASS} style={[styles.pill, { width: pillW }]}>
            <Wordmark size={24} />
            <View style={styles.right} onLayout={(e) => (titleW.current = e.nativeEvent.layout.width)}>
              <T style={styles.section} numberOfLines={1}>{title}</T>
              {enabled ? <Icon name="chevron-down" size={16} color={colors.textMuted} /> : null}
            </View>
          </GlassCard>
        </Pressable>
        </View>
        {enabled ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Twój typ poznany w ${pct}%. Otwórz menu`} onPress={openMenu} style={({ pressed }) => (pressed ? styles.pressed : null)}>
            <GlassCard padded={false} {...ISLAND_GLASS} style={styles.bubble}>
              <TypeRing pct={pct} size={BUBBLE_RING} />
            </GlassCard>
          </Pressable>
        ) : null}
      </View>
      {enabled && rect ? <MenuIsland rect={rect} title={title} pct={pct} onClosed={() => setRect(null)} /> : null}
    </View>
  );
}

/**
 * Jedno szkło dla zamkniętej pigułki i otwartej wyspy – otwieranie wygląda jak rozrastanie się
 * tego samego elementu (bez przeskoku koloru), a napisy są czytelne także nad jasnym zdjęciem.
 */
const ISLAND_GLASS = { blur: 40, tint: 'rgba(24,20,22,0.5)' };

/** Okrągła bańka obok pigułki (średnica = wysokość pigułki) i odstęp między nimi. */
const BUBBLE = MIN_TOUCH + 12;
const BUBBLE_GAP = 8;
/** Pierścień w bańce i w nagłówku otwartej wyspy. */
const BUBBLE_RING = 46;
const HEAD_RING = 40;
/** Część animacji (0–1), w której pigułka zlewa się z bańką, zanim zacznie rosnąć w wyspę. */
const MERGE = 0.22;

/** Kolor podpisów na szklanej wyspie – jasny, czytelny nad zdjęciem. */
const ON_GLASS = 'rgba(255,255,255,0.86)';

/** Otwieranie: sprężyste, z lekkim przestrzeleniem (jak Dynamic Island). Zamykanie: szybkie, bez przestrzelenia. */
// Wolno, żeby było widać zlewanie się i sprężynowanie (otwieranie ok. 1 s). Tłumienie przeliczone
// tak, by charakter ruchu został ten sam (to samo przestrzelenie).
const OPEN = { damping: 8, stiffness: 45.7, mass: 1.1 };
const CLOSE = { damping: 13.9, stiffness: 81.5, mass: 0.9, overshootClamping: true };
const PANEL_RADIUS = 30;

function MenuIsland({ rect, title, pct, onClosed }: { rect: Rect; title: string; pct: number; onClosed: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { me } = useSession();
  const [pending, setPending] = useState(0);
  const [bodyH, setBodyH] = useState(0);
  const p = useSharedValue(0);

  const targetW = Math.min(W - space.lg * 2, 480);
  const targetX = (W - targetW) / 2;
  const maxH = H - rect.y - Math.max(insets.bottom, space.lg) - space.md;
  const targetH = Math.min(rect.h + (bodyH || 360), maxH);

  useEffect(() => {
    api.getPending().then((list) => setPending(list.length)).catch(() => setPending(0));
    p.value = withSpring(1, OPEN);
  }, [p]);

  const close = (after?: Href) => {
    if (after) router.push(after);
    p.value = withSpring(0, CLOSE, (done) => {
      if (done) scheduleOnRN(onClosed);
    });
  };

  // Dwie fazy: 1) pigułka zlewa się z bańką w jedną kapsułę (prawa krawędź dochodzi do bańki, szkło
  // bańki rozpływa się w tym samym czasie – bez nachodzenia warstw), 2) kapsuła rośnie w wyspę.
  const groupW = rect.w + BUBBLE_GAP + BUBBLE;
  // Zlewanie bez krawędzi: wspólna kapsuła (pigułka + szczelina + bańka) jest od początku pod spodem,
  // a jej szkło i ramka przenikają się ze szkłem pigułki i bańki – nic nie przesuwa się przez szkło.
  const island = useAnimatedStyle(() => {
    const k = p.value;
    // Ramka wspólnej kapsuły pojawia się dopiero w końcówce zlewania (gdy ramki pigułki i bańki już znikły).
    const m = Math.min(Math.max((k / MERGE - 0.6) / 0.4, 0), 1);
    const g = Math.max((k - MERGE) / (1 - MERGE), 0);
    return {
      top: rect.y,
      left: rect.x + (targetX - rect.x) * g,
      width: groupW + (targetW - groupW) * g,
      height: rect.h + (targetH - rect.h) * g,
      borderRadius: rect.h / 2 + (PANEL_RADIUS - rect.h / 2) * Math.min(g, 1),
      borderTopColor: `rgba(255,255,255,${0.55 * m})`,
      borderBottomColor: `rgba(255,255,255,${0.38 * m})`,
      borderLeftColor: `rgba(255,255,255,${0.28 * m})`,
      borderRightColor: `rgba(255,255,255,${0.28 * m})`,
    };
  });
  const islandGlass = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, MERGE], [0, 1], Extrapolation.CLAMP) }));
  const rimOut = (k: number) => {
    'worklet';
    return interpolate(k, [0, MERGE * 0.4], [1, 0], Extrapolation.CLAMP);
  };
  // Ramka pigułki znika szybciej niż jej szkło – podczas przenikania nie widać cienkich krawędzi.
  const pillGhost = useAnimatedStyle(() => {
    const r = rimOut(p.value);
    return {
      opacity: interpolate(p.value, [0, MERGE], [1, 0], Extrapolation.CLAMP),
      borderTopColor: `rgba(255,255,255,${0.55 * r})`,
      borderBottomColor: `rgba(255,255,255,${0.38 * r})`,
      borderLeftColor: `rgba(255,255,255,${0.28 * r})`,
      borderRightColor: `rgba(255,255,255,${0.28 * r})`,
    };
  });
  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0, 1], Extrapolation.CLAMP) }));
  const body = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.45, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(p.value, [0, 1], [-14, 0], Extrapolation.CLAMP) }, { scale: interpolate(p.value, [0, 1], [0.96, 1], Extrapolation.CLAMP) }],
  }));
  // Napis z nazwą widoku przesuwa się z prawej strony pigułki na środek nagłówka, strzałka obraca się w górę.
  const titleFrom = rect.w - space.xl - rect.titleW;
  const titleTo = (targetW - rect.titleW) / 2;
  const titleMove = useAnimatedStyle(() => ({ left: titleFrom + (titleTo - titleFrom) * Math.max((p.value - MERGE) / (1 - MERGE), 0) }));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(p.value, [0, 1], [0, 180], Extrapolation.CLAMP)}deg` }] }));
  // Pierścień wylatuje z bańki (obok pigułki) i wlatuje w prawy róg nagłówka wyspy, lekko się zmniejszając;
  // szkło bańki rozpływa się po drodze.
  const ringFrom = { x: rect.x + rect.w + BUBBLE_GAP + BUBBLE / 2, y: rect.y + rect.h / 2 };
  const ringTo = { x: targetX + targetW - space.lg - HEAD_RING / 2, y: rect.y + rect.h / 2 };
  const ringMove = useAnimatedStyle(() => {
    const k = Math.max((p.value - MERGE) / (1 - MERGE), 0);
    return {
      left: ringFrom.x + (ringTo.x - ringFrom.x) * k - BUBBLE / 2,
      top: ringFrom.y + (ringTo.y - ringFrom.y) * k - BUBBLE / 2,
      transform: [{ scale: 1 + (HEAD_RING / BUBBLE_RING - 1) * Math.min(k, 1) }],
    };
  });
  // Szkło bańki rozpływa się dokładnie wtedy, gdy pigułka do niej dochodzi.
  const bubbleGlass = useAnimatedStyle(() => {
    const m = interpolate(p.value, [0, MERGE], [0, 1], Extrapolation.CLAMP);
    const r = rimOut(p.value);
    return {
      opacity: interpolate(p.value, [0, MERGE], [1, 0], Extrapolation.CLAMP),
      borderTopColor: `rgba(255,255,255,${0.55 * r})`,
      borderBottomColor: `rgba(255,255,255,${0.38 * r})`,
      borderLeftColor: `rgba(255,255,255,${0.28 * r})`,
      borderRightColor: `rgba(255,255,255,${0.28 * r})`,
      transform: [{ translateX: -(BUBBLE_GAP + 10) * m }, { scaleX: 1 + 0.28 * m }, { scaleY: 1 - 0.08 * m }],
    };
  });

  const traits = me?.target ? describeType({ target: me.target, likedTags: me.likedTags }) : [];

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()}>
      <Animated.View style={[styles.backdrop, backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Zamknij menu" />
      </Animated.View>
      {/* Szkło zamkniętej pigułki – rozpływa się w szkle wspólnej kapsuły. */}
      <Animated.View pointerEvents="none" style={[styles.ghost, { left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: rect.h / 2 }, pillGhost]}>
        <GlassFill {...ISLAND_GLASS} />
      </Animated.View>
      <Animated.View style={[styles.island, island]}>
        <Animated.View style={[StyleSheet.absoluteFill, islandGlass]}>
          <GlassFill {...ISLAND_GLASS} />
        </Animated.View>
        <Pressable accessibilityRole="button" accessibilityLabel="Zamknij menu" onPress={() => close()} style={[styles.islandHead, { height: rect.h }]}>
          <Wordmark size={24} />
          <Animated.View style={[styles.right, styles.titleFly, titleMove]}>
            <T style={[styles.section, { flexShrink: 0 }]} numberOfLines={1}>{title}</T>
            <Animated.View style={chevron}>
              <Icon name="chevron-down" size={16} color={colors.textMuted} />
            </Animated.View>
          </Animated.View>
        </Pressable>
        <Animated.View style={[{ position: 'absolute', top: rect.h, width: targetW, alignSelf: 'center', height: targetH - rect.h }, body]}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
            <View onLayout={(e) => setBodyH(e.nativeEvent.layout.height + space.md)} style={{ gap: space.xs }}>
              <IconRow subtitleColor={ON_GLASS} icon="card" title="Odkrywaj" subtitle="Osoby, które mają podobnie" active={title === 'Odkrywaj'} onPress={() => close('/discover')} />
              <IconRow subtitleColor={ON_GLASS} icon="list" title="Oczekujące" subtitle="Do zatwierdzenia" badge={pending || undefined} active={title === 'Oczekujące'} onPress={() => close('/pending')} />
              <IconRow subtitleColor={ON_GLASS} icon="star" title="Podobieństwo" subtitle="Wyniki z Waszych dopasowań" active={title === 'Podobieństwo'} onPress={() => close('/results')} />
              <View style={styles.divider} />
              <View style={{ gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xs }}>
                <T variant="label" style={{ color: ON_GLASS }}>Twój typ · {pct}% poznany</T>
                {traits.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    {traits.map((t) => <Chip key={t} label={t} selected={false} small />)}
                  </View>
                ) : (
                  <T variant="small" style={{ color: ON_GLASS }}>Wybieraj w Odkrywaj i Oczekujących, a Nexo opisze, kogo szukasz.</T>
                )}
              </View>
              <View style={styles.divider} />
              <IconRow subtitleColor={ON_GLASS} icon="shield" title="Granice i zgoda" subtitle="Zasady rozmowy" active={title === 'Granice i zgoda'} onPress={() => close('/menu/boundaries')} />
              <IconRow subtitleColor={ON_GLASS} icon="settings" title="Ustawienia" subtitle="Konto i powiadomienia" active={title === 'Ustawienia'} onPress={() => close('/menu/settings')} />
            </View>
          </ScrollView>
        </Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.ringFly, ringMove]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.bubbleGlass, bubbleGlass]}>
          <GlassFill {...ISLAND_GLASS} />
        </Animated.View>
        <TypeRing pct={pct} size={BUBBLE_RING} />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  group: { flexDirection: 'row', gap: BUBBLE_GAP },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, minHeight: MIN_TOUCH + 12,
    paddingHorizontal: space.xl, borderRadius: radius.pill,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  section: { fontFamily: font.semibold, fontSize: 16, color: colors.text, opacity: 0.88 },
  // Bardzo lekkie, neutralne przyciemnienie – strona pod wyspą zostaje widoczna.
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)' },
  island: { position: 'absolute', overflow: 'hidden', borderWidth: 1 },
  ghost: { position: 'absolute', overflow: 'hidden', ...glassRim },
  islandHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xl },
  // Szerokość z treści (bez ucinania) – pozycję liczymy z szerokości zmierzonej w zamkniętej pigułce.
  titleFly: { position: 'absolute', top: 0, bottom: 0, flexShrink: 0 },
  pressed: { transform: [{ scale: 0.96 }] },
  ringFly: { position: 'absolute', width: BUBBLE, height: BUBBLE, alignItems: 'center', justifyContent: 'center' },
  bubbleGlass: { borderRadius: BUBBLE / 2, overflow: 'hidden', ...glassRim },
  divider: { height: 1, backgroundColor: 'rgba(255,214,228,0.14)', marginVertical: space.xs, marginHorizontal: space.sm },
});
