import { useIsFocused, usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { enterKind, reducedMotion, type EnterKind } from '../lib/motion';
import { setLeaveAnimation } from '../lib/nav';
import { BackdropDim, GlowBackground } from './GlowBackground';

/**
 * Na webie bez przezroczystości treści (7.12.2026, z nagrania właściciela): rodzic z `opacity` < 1 wyłącza rozmycie
 * szkła (`backdrop-filter`) w środku, więc karty i przyciski przez chwilę były ciemne, a potem jasne. Zamiast tego nad treścią
 * leży kopia tła (`curtain`), która znika przy wejściu i wraca przy wyjściu – wygląda jak zanikanie, a szkło cały czas jest rozmyte.
 */
const CURTAIN = Platform.OS === 'web';

/** Czasy przejść (7.12.2026). Wejście dłuższe i miękkie, wyjście krótkie – zmiana ekranu nie może się dłużyć. */
export const ENTER_MS = 280;
export const LEAVE_MS = 170;
/** O ile treść przesuwa się przy wejściu z boku / z dołu. */
const SHIFT_X = 36;
const SHIFT_Y = 14;

const START: Record<Exclude<EnterKind, 'none'>, { x: number; y: number; s: number }> = {
  push: { x: SHIFT_X, y: 0, s: 1 },
  back: { x: -SHIFT_X * 0.6, y: 0, s: 1 },
  tab: { x: 0, y: SHIFT_Y, s: 0.985 },
};

/**
 * Treść ekranu wjeżdża przy każdym pokazaniu i wyjeżdża przed zmianą ekranu (`leaveThen`): czat i profil z prawej,
 * powrót z lewej (zamykany ekran odjeżdża w prawo), zakładki podnoszą się lekko z dołu. Tło i wyspa stoją.
 */
export function ScreenMotion({ children, dim = false }: { children: ReactNode; dim?: boolean }) {
  const focused = useIsFocused();
  const path = usePathname();
  const o = useSharedValue(reducedMotion() ? 1 : 0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const s = useSharedValue(1);

  useEffect(() => {
    if (!focused) return undefined;
    const kind = enterKind(path);
    if (reducedMotion() || kind === 'none') {
      o.value = 1;
      x.value = 0;
      y.value = 0;
      s.value = 1;
    } else {
      const st = START[kind];
      const ease = { duration: ENTER_MS, easing: Easing.out(Easing.cubic) };
      o.value = 0;
      x.value = st.x;
      y.value = st.y;
      s.value = st.s;
      o.value = withTiming(1, { duration: ENTER_MS * 0.8, easing: Easing.out(Easing.quad) });
      x.value = withTiming(0, ease);
      y.value = withTiming(0, ease);
      s.value = withTiming(1, ease);
    }
    return setLeaveAnimation((done, kind, span) => {
      if (reducedMotion()) {
        done();
        return;
      }
      // Gdy wyspa ma dłuższą animację wyjścia (✓, przemiana z czatu), treść znika razem z nią, przez cały jej czas –
      // bez pustego tła między zniknięciem treści a zmianą ekranu (7.12.2026, z przeglądu nagrań).
      const ease = { duration: Math.max(LEAVE_MS, span), easing: Easing.in(Easing.quad) };
      if (kind === 'back') x.value = withTiming(SHIFT_X * 1.2, ease);
      else {
        y.value = withTiming(SHIFT_Y * 0.6, ease);
        s.value = withTiming(0.985, ease);
      }
      o.value = withTiming(0, ease, (finished) => {
        if (finished) scheduleOnRN(done);
      });
    }, LEAVE_MS);
    // path celowo pominięte – liczy się chwila pokazania ekranu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused]);

  const style = useAnimatedStyle(() => {
    const still = x.value === 0 && y.value === 0 && s.value === 1;
    // W spoczynku bez transformacji (stałe położenie okienek i szkła na webie).
    const transform = still ? [] : [{ translateX: x.value }, { translateY: y.value }, { scale: s.value }];
    return CURTAIN ? { transform } : { opacity: o.value, transform };
  });
  const curtain = useAnimatedStyle(() => ({ opacity: 1 - o.value }));
  if (!CURTAIN) return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, curtain]}>
        <GlowBackground />
        {dim ? <BackdropDim /> : null}
      </Animated.View>
    </>
  );
}
