import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { reducedMotion } from '../lib/motion';
import { space } from '../theme/tokens';

/**
 * Element listy wjeżdża po kolei (7.12.2026): lekko z dołu i rozjaśnia się, kolejne co `STAGGER_MS`.
 * `from` – skąd (np. wiadomość: własna z prawej, cudza z lewej), `pop` – małe „wyskoczenie” jak dymek.
 */
const STAGGER_MS = 45;
/** Na webie bez `opacity` – przezroczysty rodzic wyłącza rozmycie szkła w środku (karty były na chwilę ciemne, 7.12.2026). */
const FADE = Platform.OS !== 'web';
const MAX_STAGGER = 8;

export function Appear({ index = 0, from = 'below', pop = false, skip = false, children, style }: {
  index?: number; from?: 'below' | 'left' | 'right'; pop?: boolean;
  /** Bez animacji (np. wiadomości widoczne już przy otwarciu rozmowy – wjeżdża cały ekran). */
  skip?: boolean;
  children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const [reduce] = useState(() => skip || reducedMotion());
  const k = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    k.value = withDelay(Math.min(index, MAX_STAGGER) * STAGGER_MS, withTiming(1, { duration: pop ? 260 : 320, easing: Easing.out(Easing.back(pop ? 1.6 : 1)) }));
  }, [k, index, pop, reduce]);
  const anim = useAnimatedStyle(() => {
    const r = 1 - k.value;
    if (r === 0) return FADE ? { opacity: 1, transform: [] } : { transform: [] };
    const dx = from === 'left' ? -14 * r : from === 'right' ? 14 * r : 0;
    const dy = from === 'below' ? 12 * r : 6 * r;
    const transform = [{ translateX: dx }, { translateY: dy }, { scale: pop ? 0.9 + 0.1 * k.value : 1 }];
    return FADE ? { opacity: Math.min(1, k.value * 1.4), transform } : { transform };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/**
 * Karta, która znika z listy (7.12.2026, Oczekujące): odjeżdża w bok (w prawo po „tak”, w lewo po „nie”),
 * blednie, a miejsce po niej zwija się płynnie – dopiero potem `onGone` usuwa ją z danych.
 * `gap` – odstęp między kartami w rodzicu (zwija się razem z kartą, bez skoku na końcu). */
export function Removable({ leaving, onGone, children, gap = space.lg }: { leaving: 'left' | 'right' | null; onGone: () => void; children: ReactNode; gap?: number }) {
  const h = useRef(0);
  const [measured, setMeasured] = useState<number | null>(null);
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  const height = useSharedValue(-1);
  const full = useSharedValue(1);
  useEffect(() => {
    if (!leaving) return;
    if (reducedMotion()) {
      onGone();
      return;
    }
    setMeasured(h.current);
    height.value = h.current;
    const dir = leaving === 'right' ? 1 : -1;
    x.value = withTiming(dir * 120, { duration: 260, easing: Easing.in(Easing.quad) });
    o.value = withTiming(0, { duration: 240 });
    full.value = withDelay(180, withTiming(0, { duration: 220, easing: Easing.inOut(Easing.cubic) }));
    height.value = withDelay(180, withTiming(0, { duration: 220, easing: Easing.inOut(Easing.cubic) }, (f) => {
      if (f) scheduleOnRN(onGone);
    }));
    // onGone – stała dla danej karty
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  const anim = useAnimatedStyle(() => ({
    ...(FADE ? { opacity: o.value } : {}),
    transform: x.value === 0 ? [] : [{ translateX: x.value }],
    ...(height.value >= 0 ? { height: height.value, overflow: 'hidden' as const, marginBottom: -gap * (1 - full.value) } : {}),
  }));
  return (
    <Animated.View onLayout={(e: LayoutChangeEvent) => { if (measured === null) h.current = e.nativeEvent.layout.height; }} style={anim}>
      {children}
    </Animated.View>
  );
}
