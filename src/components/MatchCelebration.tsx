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
const HEART = 40;
const PULSE_H = 80;
const HEART_PATH = 'M50 88 C20 66 4 48 6 30 C8 12 30 4 50 24 C70 4 92 12 94 30 C96 48 80 66 50 88Z';
/** Chwila, w której linia pulsu dochodzi do środka (skok) – wtedy zdjęcia, fala i wibracja. */
const HIT = 1250;
const GAP = 8;
/** Prostokąt z jedną funkcją: serduszko i „match!” (odstęp od brzegu i wielkość serduszka – stąd wypada serce). */
const CAP_PAD = 16;
const CAP_HEART = 24;

/** Okrągłe zdjęcie w bańce (2 kule, 2 w prostokącie): Ty i druga osoba. */
function Face({ uri, hue, seed, size }: { uri: string | null; hue: number; seed?: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 2, borderColor: '#fff', backgroundColor: '#2a0d1b' }}>
      <Portrait uri={uri} hue={hue} seed={seed} style={styles.photo} />
    </View>
  );
}

/** Ruch po punktach (względem startu) – serce spada łukiem. */
function along(val: Animated.Value, pts: [number, number][]) {
  const inputRange = pts.map((_, i) => i / (pts.length - 1));
  return [
    { translateX: val.interpolate({ inputRange, outputRange: pts.map((q) => q[0]) }) },
    { translateY: val.interpolate({ inputRange, outputRange: pts.map((q) => q[1]) }) },
  ];
}
/** Kwadratowa krzywa Béziera od (0,0) przez punkt kontrolny c do e. */
function curve(c: [number, number], e: [number, number], n = 12): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    return [2 * (1 - k) * k * c[0] + k * k * e[0], 2 * (1 - k) * k * c[1] + k * k * e[1]];
  });
}

/**
 * Wyczuwalne „puknięcie” w chwili skoku pulsu (pojawiają się zdjęcia): na iPhonie i Androidzie wibracja „sukces”,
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
 * Wariant I „Puls” (wybór właściciela 3.12.2026): ekran pod spodem się rozmywa, wyspa rozbłyska różową ramką i pokazuje „¡Es un match!”,
 * a bańki obok niej rozbłyskują w ustawionym kształcie (kula – różowy pierścień, 2 kule i 2 w prostokącie – Twoje zdjęcie i drugiej osoby,
 * prostokąt – serduszko i „match!”). Z nich wypada serce i łukiem spada do prawego brzegu,
 * stamtąd przez ekran biegnie linia pulsu (jak EKG) – na jej skoku pośrodku pojawiają się dwa zdjęcia z bijącym sercem
 * (w tej chwili telefon krótko wibruje); niżej napis, podpis i przyciski. Przy włączonym „Ogranicz ruch” bez animacji.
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
    // Linia pulsu zmienia szerokość i położenie – to animuje JS, nie sterownik natywny (osobna wartość).
    pulse: new Animated.Value(0),
  }), []);

  // Wyspa: zmierzona pigułka albo (gdy jej nie ma) miejsce, w którym zwykle stoi.
  const pillW = Math.min(W - space.xl * 2, 440);
  const pill = island ?? { x: (W - pillW) / 2, y: insets.top + space.sm, w: pillW, h: 56 };
  const cy = Math.max(pill.y + pill.h + 150, Math.round(H * 0.36));
  // Bańki obok pigułki (13.12.2026): animacja rozbłyskuje w tym, co ktoś ustawił – kula, prostokąt, 2 kule, 2 w prostokącie.
  // Bez baniek (np. przed końcem rejestracji) pigułka zajmuje całą szerokość – wtedy serce wypada ze środka pigułki.
  const spec = island?.bubbles ?? null;
  const S = pill.h;
  const bx = pill.x + pill.w + GAP;
  const shapeW = !spec ? 0 : spec.shape === 'capsule' ? S * 2 + GAP : spec.n * S + (spec.n - 1) * GAP;
  const hasBubble = !!spec && bx + shapeW <= W + 1;
  // Skąd wypada serce: kula – jej środek, 2 kule – szczelina między nimi, prostokąt – serduszko w nim, 2 w prostokącie – kreska pośrodku.
  const fromX = !hasBubble ? W / 2 : spec!.shape === 'ball' ? (spec!.n === 1 ? bx + S / 2 : bx + S + GAP / 2)
    : spec!.n === 1 ? bx + CAP_PAD + CAP_HEART / 2 : bx + shapeW / 2;
  const bub = { x: fromX - S / 2, y: pill.y, s: S };
  const bcx = bub.x + bub.s / 2;
  const bcy = bub.y + bub.s / 2;
  const heartPath = curve([-10, (cy - bcy) * 0.2], [W - 22 - bcx, cy - bcy]);
  const ekg = `M0 ${PULSE_H / 2} L${W * 0.18} 40 L${W * 0.21} 33 L${W * 0.24} 40 L${W / 2 - 30} 40 L${W / 2 - 18} 52 L${W / 2 - 6} 4 L${W / 2 + 6} 76 L${W / 2 + 16} 40 L${W * 0.76} 40 L${W * 0.79} 33 L${W * 0.82} 40 L${W} 40`;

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
        v.ripple.setValue(1);
        return;
      }
      // Serce spada 0,3–0,85 s, linia pulsu biegnie od prawej 0,85–1,6 s i mija środek po ok. 1,25 s.
      buzzTimer = setTimeout(buzz, HIT);
      Animated.timing(v.pulse, { toValue: 1, duration: 750, delay: 850, easing: Easing.linear, useNativeDriver: false }).start();
      Animated.parallel([
        ease(v.bg, 600),
        ease(v.glow, 1300, 100, Easing.linear),
        ease(v.chip, 300, 300),
        ease(v.drop, 550, 300, Easing.in(Easing.quad)),
        ease(v.ripple, 1000, HIT),
        spring(v.split, HIT, 5),
        spring(v.heart, HIT + 450, 4),
        spring(v.title, HIT + 550, 5),
        ease(v.sub, 600, HIT + 850),
        ease(v.buttons, 500, HIT + 1150),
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

      {/* Wyspa: rozbłyska różową ramką, w środku „¡Es un match!” */}
      <View pointerEvents="none" style={{ position: 'absolute', left: pill.x, top: pill.y, width: pill.w, height: pill.h }}>
        <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.pill]}>
          <Animated.View style={[styles.pillCenter, { opacity: v.chip, transform: [{ scale: v.chip.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
            <T style={styles.chip} numberOfLines={1}>¡Es un match!</T>
          </Animated.View>
        </GlassCard>
        {/* Różowa świecąca ramka wokół całej wyspy – nad szkłem (pod nim rozmycie łapało poświatę w prostokąt) */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.glow, {
          opacity: v.glow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0.35] }),
        }]} />
      </View>

      {/* Bańki obok pigułki w kształcie, jaki ktoś ustawił – rozbłyskują różową obwódką (nad szkłem – pod nim rozmycie łapało poświatę) */}
      {hasBubble ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: bx, top: pill.y, height: S, flexDirection: 'row', gap: GAP }}>
          {(spec!.shape === 'ball' ? Array.from({ length: spec!.n }, (_, i) => i) : [0]).map((i) => (
            <View key={i} style={{ width: spec!.shape === 'ball' ? S : shapeW, height: S }}>
              <GlassCard padded={false} style={[StyleSheet.absoluteFill, { borderRadius: S / 2 }]}>
                <Animated.View style={[StyleSheet.absoluteFill, styles.bubCenter, { opacity: v.chip, transform: [{ scale: v.chip.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                  {spec!.shape === 'ball' && spec!.n === 1 ? <View style={styles.bubRing} />
                    : spec!.shape === 'ball' ? <Face uri={i === 0 ? me?.photoUrl ?? null : match.photoUrl} hue={i === 0 ? 330 : match.hue} seed={i === 0 ? me?.id : match.seed} size={S - 10} />
                    : spec!.n === 1 ? (
                      <View style={styles.capRow}>
                        <Svg width={CAP_HEART} height={CAP_HEART} viewBox="0 0 100 100"><Path d={HEART_PATH} fill={YES_PINK} /></Svg>
                        <T style={styles.capText} numberOfLines={1}>match!</T>
                      </View>
                    ) : (
                      <View style={styles.capRow2}>
                        <Face uri={me?.photoUrl ?? null} hue={330} seed={me?.id} size={S - 12} />
                        <Face uri={match.photoUrl} hue={match.hue} seed={match.seed} size={S - 12} />
                        <View style={styles.capMid}>
                          <Svg width={20} height={20} viewBox="0 0 100 100"><Path d={HEART_PATH} fill={YES_PINK} stroke="#fff" strokeWidth={8} /></Svg>
                        </View>
                      </View>
                    )}
                </Animated.View>
              </GlassCard>
              <Animated.View style={[StyleSheet.absoluteFill, styles.glow, { borderRadius: S / 2,
                opacity: v.glow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0.35] }) }]} />
            </View>
          ))}
        </View>
      ) : null}

      {reduce ? null : (
        <>
          {/* Serce wypada z kółka i łukiem spada do prawego brzegu; znika, gdy rusza linia pulsu */}
          <Animated.View pointerEvents="none" style={[styles.fallHeart, { left: bcx - 12, top: bcy - 12,
            opacity: v.drop.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1] }), transform: along(v.drop, heartPath) }]}>
            <Animated.View style={{ opacity: v.pulse.interpolate({ inputRange: [0, 0.01], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
              <Svg width={24} height={24} viewBox="0 0 100 100"><Path d={HEART_PATH} fill={YES_PINK} /></Svg>
            </Animated.View>
          </Animated.View>
          {/* Linia pulsu rysuje się od prawej (odsłanianie szerokością), po skoku gaśnie */}
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: cy - PULSE_H / 2, height: PULSE_H,
            opacity: v.ripple.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.6, 0] }) }}>
            <Animated.View style={{ position: 'absolute', right: 0, top: 0, height: PULSE_H, overflow: 'hidden',
              width: v.pulse.interpolate({ inputRange: [0, 1], outputRange: [0, W] }) }}>
              <Svg width={W} height={PULSE_H} style={{ position: 'absolute', right: 0, top: 0 }}>
                <Path d={ekg} stroke={YES_PINK} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </Animated.View>
          {/* Świecący punkt na czele linii */}
          <Animated.View pointerEvents="none" style={[styles.spark, { top: cy - 6,
            left: v.pulse.interpolate({ inputRange: [0, 1], outputRange: [W - 6, -6] }),
            opacity: v.pulse.interpolate({ inputRange: [0, 0.01, 0.97, 1], outputRange: [0, 1, 1, 0] }) }]} />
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
            <Path d={HEART_PATH} fill={YES_PINK} stroke="#fff" strokeWidth={5} />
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
  bubRing: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderRadius: 999, borderWidth: 3, borderColor: YES_PINK },
  bubCenter: { alignItems: 'center', justifyContent: 'center' },
  capRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: CAP_PAD, paddingRight: 12, alignSelf: 'stretch' },
  capText: { fontFamily: 'Pacifico_400Regular', fontSize: 17, lineHeight: 30, color: YES_PINK, flexShrink: 1 },
  capRow2: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  capMid: { position: 'absolute', left: '50%', top: '50%', marginLeft: -10, marginTop: -10 },
  fallHeart: { position: 'absolute', width: 24, height: 24 },
  spark: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#fff',
    shadowColor: YES_PINK, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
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
