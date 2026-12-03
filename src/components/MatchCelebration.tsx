import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { closeCelebration, measureIsland, onCelebrate, type IslandRect, type MatchInfo } from '../lib/celebrate';
import { openChat } from '../lib/nav';
import { useSession } from '../lib/session';
import { font, radius, space } from '../theme/tokens';
import { YES_PINK } from './ActionBar';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { Portrait } from './Portrait';
import { T } from './Text';
import { t } from '../i18n';

const native = Platform.OS !== 'web';
const AV = 100;
const DROP = 18;
const HEART = 40;

/**
 * Wyczuwalne „puknięcie” w chwili, gdy kropla się rozpryskuje: na iPhonie i Androidzie wibracja „sukces”,
 * w przeglądarce krótka wibracja tam, gdzie ją obsługuje (Android; Safari na iPhonie – nie).
 */
function buzz() {
  if (native) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    return;
  }
  try {
    (globalThis.navigator as Navigator | undefined)?.vibrate?.([30, 60, 40]);
  } catch {
    // przeglądarka bez wibracji
  }
}

/** Nasłuchuje `celebrateMatch`, mierzy wyspę u góry i pokazuje ekran nad aplikacją. */
export function MatchCelebrationHost() {
  const [state, setState] = useState<{ match: MatchInfo; island: IslandRect | null } | null>(null);
  useEffect(() => onCelebrate((m) => {
    if (!m) setState(null);
    else measureIsland((island) => setState({ match: m, island }));
  }), []);
  if (!state) return null;
  return <MatchCelebration key={state.match.matchId} match={state.match} island={state.island} />;
}

/**
 * Web: rozmycie tła przez CSS transition. Nie może leżeć pod rodzicem z animowaną przezroczystością –
 * Chrome wtedy niczego pod nim nie rozmywa.
 */
function webBackdrop(on: boolean) {
  const f = on ? 'blur(18px) saturate(140%)' : 'blur(0px) saturate(100%)';
  return { backdropFilter: f, WebkitBackdropFilter: f, transitionProperty: 'backdrop-filter, -webkit-backdrop-filter', transitionDuration: '600ms' } as unknown as ViewStyle;
}

/**
 * Wariant O „Kropla z wyspy” (3.12.2026): ekran pod spodem się rozmywa, wyspa u góry rozbłyska na różowo
 * i pokazuje „¡Es un match!”, spada z niej kropla, na środku rozpryskuje się (fala) i rozdziela na dwa zdjęcia
 * z bijącym sercem (w tej chwili telefon krótko wibruje); niżej napis, podpis i przyciski. Przy włączonym „Ogranicz ruch” bez animacji.
 */
function MatchCelebration({ match, island }: { match: MatchInfo; island: IslandRect | null }) {
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [blurOn, setBlurOn] = useState(false);
  const [reduce, setReduce] = useState(false);
  const v = useMemo(() => ({
    bg: new Animated.Value(0), glow: new Animated.Value(0), chip: new Animated.Value(0), drop: new Animated.Value(0),
    ripple: new Animated.Value(0), split: new Animated.Value(0), heart: new Animated.Value(0), beat: new Animated.Value(0),
    title: new Animated.Value(0), sub: new Animated.Value(0), buttons: new Animated.Value(0),
  }), []);

  // Wyspa: zmierzona pigułka albo (gdy jej nie ma) miejsce, w którym zwykle stoi.
  const pillW = Math.min(W - space.xl * 2, 440);
  const pill = island ?? { x: (W - pillW) / 2, y: insets.top + space.sm, w: pillW, h: 56 };
  const cy = Math.max(pill.y + pill.h + 150, Math.round(H * 0.36));
  const dropTop = pill.y + pill.h - DROP / 2;
  const fall = cy - DROP / 2 - dropTop;

  useEffect(() => {
    let alive = true;
    const blurTimer = setTimeout(() => setBlurOn(true), 16);
    let buzzTimer: ReturnType<typeof setTimeout> | undefined;
    const ease = (value: Animated.Value, ms: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue: 1, duration: ms, delay, easing, useNativeDriver: native });
    const spring = (value: Animated.Value, delay = 0, friction = 5) =>
      Animated.sequence([Animated.delay(delay), Animated.spring(value, { toValue: 1, friction, tension: 80, useNativeDriver: native })]);
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((r) => {
      if (!alive) return;
      if (r) {
        setReduce(true);
        buzz();
        [v.bg, v.glow, v.chip, v.split, v.heart, v.title, v.sub, v.buttons].forEach((x) => x.setValue(1));
        return;
      }
      // Kropla dolatuje na środek po ok. 1,15 s (opóźnienie 0,45 s + 70% spadania).
      buzzTimer = setTimeout(buzz, 1150);
      Animated.parallel([
        ease(v.bg, 600),
        ease(v.glow, 1300, 100, Easing.linear),
        ease(v.chip, 300, 300),
        ease(v.drop, 1000, 450, Easing.bezier(0.5, 0, 0.3, 1)),
        ease(v.ripple, 1000, 1150),
        spring(v.split, 1150, 5),
        spring(v.heart, 1600, 4),
        spring(v.title, 1700, 5),
        ease(v.sub, 600, 2000),
        ease(v.buttons, 500, 2300),
      ]).start(() => {
        if (!alive) return;
        // Serce bije dalej, dopóki ekran jest otwarty.
        Animated.loop(Animated.sequence([
          Animated.timing(v.beat, { toValue: 1, duration: 180, useNativeDriver: native }),
          Animated.timing(v.beat, { toValue: 0, duration: 180, useNativeDriver: native }),
          Animated.timing(v.beat, { toValue: 0.6, duration: 160, useNativeDriver: native }),
          Animated.timing(v.beat, { toValue: 0, duration: 200, useNativeDriver: native }),
          Animated.delay(500),
        ])).start();
      });
    });
    AccessibilityInfo.announceForAccessibility?.(`¡Es un match! ${t('Ty i {name} wybraliście siebie nawzajem.', { name: match.name })}`);
    return () => { alive = false; clearTimeout(blurTimer); clearTimeout(buzzTimer); };
  }, [v, match.name]);

  const close = () => closeCelebration();
  const write = () => { closeCelebration(); openChat(match.matchId); };
  const split = (dir: 1 | -1) => ({
    opacity: v.split.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
    transform: [
      { translateX: v.split.interpolate({ inputRange: [0, 1], outputRange: [dir * (AV / 2 + 7), 0] }) },
      { scale: v.split.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
    ],
  });

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} accessibilityViewIsModal>
      {/* Rozmyte tło: to, co było na ekranie */}
      {native ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.bg }]}>
          <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : <View pointerEvents="none" style={[StyleSheet.absoluteFill, webBackdrop(blurOn)]} />}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tint, { opacity: v.bg }]} />

      {/* Wyspa: rozbłysk na różowo, w środku „¡Es un match!” */}
      <View pointerEvents="none" style={{ position: 'absolute', left: pill.x, top: pill.y, width: pill.w, height: pill.h }}>
        <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.pill]}>
          <Animated.View style={[styles.pillCenter, { opacity: v.chip, transform: [{ scale: v.chip.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
            <T style={styles.chip} numberOfLines={1}>¡Es un match!</T>
          </Animated.View>
        </GlassCard>
        {/* Obwódka nad szkłem (pod nim rozmycie szkła łapało poświatę w prostokąt) */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.glow, {
          opacity: v.glow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0.35] }),
        }]} />
      </View>

      {/* Kropla spada z wyspy i rozpryskuje się na środku */}
      {reduce ? null : (
        <>
          <Animated.View pointerEvents="none" style={[styles.drop, { left: W / 2 - DROP / 2, top: dropTop,
            opacity: v.drop.interpolate({ inputRange: [0, 0.02, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: v.drop.interpolate({ inputRange: [0, 0.55, 0.7, 1], outputRange: [0, fall * 0.9, fall, fall] }) },
              { scaleX: v.drop.interpolate({ inputRange: [0, 0.55, 0.7, 1], outputRange: [1, 1, 1.6, 9] }) },
              { scaleY: v.drop.interpolate({ inputRange: [0, 0.55, 0.7, 1], outputRange: [1.4, 1.5, 0.7, 9] }) },
            ] }]} />
          <Animated.View pointerEvents="none" style={[styles.ripple, { left: W / 2 - 90, top: cy - 90,
            opacity: v.ripple.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ scale: v.ripple.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1.6] }) }] }]} />
        </>
      )}

      {/* Dwa zdjęcia, serce, napis */}
      <View pointerEvents="none" style={[styles.center, { top: cy - AV / 2 }]}>
        <View style={styles.duo}>
          <Animated.View style={[styles.av, split(1)]}>
            <Portrait uri={me?.photoUrl ?? null} hue={330} seed={me?.id} style={styles.photo} />
          </Animated.View>
          <Animated.View style={[styles.av, split(-1)]}>
            <Portrait uri={match.photoUrl} hue={match.hue} seed={match.seed} style={styles.photo} />
          </Animated.View>
        </View>
        <Animated.View style={[styles.heart, { opacity: v.heart.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          transform: [{ scale: Animated.multiply(v.heart, v.beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] })) }] }]}>
          <Svg width={HEART} height={HEART} viewBox="0 0 100 100">
            <Path d="M50 88 C20 66 4 48 6 30 C8 12 30 4 50 24 C70 4 92 12 94 30 C96 48 80 66 50 88Z" fill={YES_PINK} stroke="#fff" strokeWidth={5} />
          </Svg>
        </Animated.View>
        <Animated.View style={{ opacity: v.title.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
          transform: [{ scale: v.title.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }, { rotate: v.title.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '0deg'] }) }] }}>
          <T accessibilityRole="header" style={styles.title}>¡Es un match!</T>
        </Animated.View>
        <Animated.View style={{ opacity: v.sub }}>
          <T style={styles.sub}>{t('Ty i {name} wybraliście siebie nawzajem.', { name: match.name })}</T>
        </Animated.View>
      </View>

      <Animated.View style={[styles.buttons, { paddingBottom: insets.bottom + space.xl, opacity: v.buttons,
        transform: [{ translateY: v.buttons.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
        <Button title={t('Napisz pierwszą wiadomość')} onPress={write} style={{ backgroundColor: YES_PINK }} />
        <Button title={t('Odkrywaj dalej')} variant="secondary" onPress={close} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 950 },
  tint: { backgroundColor: 'rgba(20,6,13,0.67)' },
  glow: { borderRadius: radius.pill, borderWidth: 2, borderColor: YES_PINK, shadowColor: YES_PINK, shadowOpacity: 0.85, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  pill: { borderRadius: radius.pill },
  pillCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  chip: { fontFamily: 'Pacifico_400Regular', fontSize: 19, lineHeight: 34, color: YES_PINK },
  drop: { position: 'absolute', width: DROP, height: DROP, borderRadius: DROP / 2, backgroundColor: YES_PINK,
    shadowColor: YES_PINK, shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  ripple: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 2, borderColor: YES_PINK },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  duo: { flexDirection: 'row', gap: 14 },
  av: { width: AV, height: AV, borderRadius: AV / 2, borderWidth: 3, borderColor: '#fff', overflow: 'hidden', backgroundColor: '#2a0d1b' },
  photo: { width: '100%', height: '100%', borderRadius: 0 },
  heart: { marginTop: -HEART / 2 - 4, width: HEART, height: HEART },
  title: { fontFamily: 'Pacifico_400Regular', fontSize: 38, lineHeight: 70, color: YES_PINK, textAlign: 'center', marginTop: space.sm,
    textShadowColor: 'rgba(255,107,181,0.6)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } },
  sub: { color: '#f0f0f0', fontFamily: font.regular, fontSize: 15, textAlign: 'center', paddingHorizontal: space.xl },
  buttons: { position: 'absolute', left: space.xl, right: space.xl, bottom: 0, gap: space.md },
});
