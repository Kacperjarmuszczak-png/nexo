import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BlurView } from 'expo-blur';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { describeType, TRAINING_ROUND_SIZE } from '../lib/matching';
import { useSession } from '../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { IconRow, ProgressRow } from './bits';
import { GlassCard } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';
import { Chip } from './ui-chip';

export type Section = 'Odkrywaj' | 'Trening' | 'Oczekujące' | 'Podobieństwo' | 'Iskry' | 'Iskra' | 'Ty' | 'Granice i zgoda' | 'Ustawienia';

/** Pozycja pigułki na ekranie – punkt startowy animacji „wyspy”. */
interface Rect { x: number; y: number; w: number; h: number }

/**
 * Górna pigułka: „Nexo  [widok] ⌄”. Po rejestracji dotknięcie rozwija ją jak wyspę w panel menu
 * (sprężyście rośnie z miejsca pigułki, zawartość pojawia się chwilę później): przełączanie widoków,
 * postęp poznawania typu, granice i zgoda, ustawienia. Zamknięcie zwija panel z powrotem do pigułki.
 */
export function HeaderPill({ title, menu = true }: { title: string; menu?: boolean }) {
  const { me } = useSession();
  const [rect, setRect] = useState<Rect | null>(null);
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const enabled = menu && me?.onboardingStep === 'done' && me.status === 'active';
  const openMenu = () => {
    ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setRect({ x, y, w, h }));
  };
  return (
    <View style={styles.wrap}>
      <View ref={ref} collapsable={false} style={rect ? { opacity: 0 } : null}>
        <Pressable
          accessibilityRole={enabled ? 'button' : 'header'}
          accessibilityLabel={enabled ? `Menu. Teraz: ${title}` : title}
          disabled={!enabled}
          onPress={openMenu}
        >
          <GlassCard padded={false} style={styles.pill}>
            <T style={styles.brand}>Nexo</T>
            <View style={styles.right}>
              <T style={styles.section} numberOfLines={1}>{title}</T>
              {enabled ? <Icon name="chevron-down" size={16} color={colors.textMuted} /> : null}
            </View>
          </GlassCard>
        </Pressable>
      </View>
      {enabled && rect ? <MenuIsland rect={rect} title={title} onClosed={() => setRect(null)} /> : null}
    </View>
  );
}

const OPEN = { damping: 17, stiffness: 170, mass: 0.9 };
const PANEL_RADIUS = 30;

function MenuIsland({ rect, title, onClosed }: { rect: Rect; title: string; onClosed: () => void }) {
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
    p.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done) scheduleOnRN(onClosed);
    });
  };

  const island = useAnimatedStyle(() => {
    const k = p.value;
    const w = rect.w + (targetW - rect.w) * k;
    return {
      top: rect.y,
      left: rect.x + (targetX - rect.x) * k,
      width: w,
      height: Math.max(rect.h, rect.h + (targetH - rect.h) * k),
      borderRadius: rect.h / 2 + (PANEL_RADIUS - rect.h / 2) * Math.min(k, 1),
    };
  });
  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0, 1], Extrapolation.CLAMP) }));
  const body = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.45, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(p.value, [0, 1], [-14, 0], Extrapolation.CLAMP) }, { scale: interpolate(p.value, [0, 1], [0.96, 1], Extrapolation.CLAMP) }],
  }));
  const titleOut = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.4], [1, 0], Extrapolation.CLAMP) }));
  const titleIn = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0.4, 0.9], [0, 1], Extrapolation.CLAMP) }));

  const pct = Math.round((me?.confidence ?? 0) * 100);
  const traits = me?.target ? describeType({ target: me.target, likedTags: me.likedTags }) : [];
  const trained = (me?.trainingCount ?? 0) % TRAINING_ROUND_SIZE || (me?.trainingCount ? TRAINING_ROUND_SIZE : 0);

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()}>
      <Animated.View style={[styles.backdrop, backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Zamknij menu" />
      </Animated.View>
      <Animated.View style={[styles.island, island]}>
        <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, styles.islandTint]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Zamknij menu" onPress={() => close()} style={[styles.islandHead, { height: rect.h }]}>
          <T style={styles.brand}>Nexo</T>
          <View>
            <Animated.View style={[styles.right, titleOut]}>
              <T style={styles.section} numberOfLines={1}>{title}</T>
              <Icon name="chevron-down" size={16} color={colors.textMuted} />
            </Animated.View>
            <Animated.View style={[styles.right, styles.headSwap, titleIn]}>
              <T style={styles.closeLabel}>Zamknij</T>
              <Icon name="chevron-up" size={16} color={colors.textMuted} />
            </Animated.View>
          </View>
        </Pressable>
        <Animated.View style={[{ position: 'absolute', top: rect.h, width: targetW, alignSelf: 'center', height: targetH - rect.h }, body]}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
            <View onLayout={(e) => setBodyH(e.nativeEvent.layout.height + space.md)} style={{ gap: space.xs }}>
              <IconRow icon="card" title="Odkrywaj" subtitle="Osoby, które mają podobnie" active={title === 'Odkrywaj'} onPress={() => close('/discover')} />
              <IconRow icon="chat" title="Trening" subtitle={`Ucz Nexo swojego typu · ${trained}/${TRAINING_ROUND_SIZE}`} active={title === 'Trening'} onPress={() => close('/train')} />
              <IconRow icon="list" title="Oczekujące" subtitle="Do zatwierdzenia" badge={pending || undefined} active={title === 'Oczekujące'} onPress={() => close('/pending')} />
              <IconRow icon="star" title="Podobieństwo" subtitle="Wyniki z Waszych dopasowań" active={title === 'Podobieństwo'} onPress={() => close('/results')} />
              <View style={styles.divider} />
              <View style={{ gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xs }}>
                <T variant="label">Twój typ · {pct}% poznany</T>
                <ProgressRow value={pct / 100} label="" />
                {traits.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    {traits.map((t) => <Chip key={t} label={t} selected={false} small />)}
                  </View>
                ) : (
                  <T variant="small">Zrób trening, a Nexo opisze, kogo szukasz.</T>
                )}
              </View>
              <View style={styles.divider} />
              <IconRow icon="shield" title="Granice i zgoda" subtitle="Zasady rozmowy" active={title === 'Granice i zgoda'} onPress={() => close('/menu/boundaries')} />
              <IconRow icon="settings" title="Ustawienia" subtitle="Konto i powiadomienia" active={title === 'Ustawienia'} onPress={() => close('/menu/settings')} />
            </View>
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, minWidth: 236, maxWidth: 320, minHeight: MIN_TOUCH + 12,
    paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: 'rgba(122,58,82,0.5)', borderColor: 'rgba(255,214,228,0.22)',
  },
  brand: { fontFamily: font.black, fontSize: 22, letterSpacing: -0.4, color: colors.text },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  section: { fontFamily: font.semibold, fontSize: 16, color: colors.text, opacity: 0.88 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,2,5,0.72)' },
  island: { position: 'absolute', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,214,228,0.24)' },
  islandTint: { backgroundColor: 'rgba(58,22,36,0.88)' },
  islandHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xl },
  headSwap: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  closeLabel: { fontFamily: font.bold, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', color: colors.text },
  divider: { height: 1, backgroundColor: 'rgba(255,214,228,0.14)', marginVertical: space.xs, marginHorizontal: space.sm },
});
