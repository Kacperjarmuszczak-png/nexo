import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { reducedMotion } from '../lib/motion';
import { onStartRelease, startReleased } from '../lib/startup';
import { GlowBackground } from './GlowBackground';

/** Kopia tła nad całą aplikacją przy starcie – gaśnie raz, gdy pierwszy ekran jest gotowy (`src/lib/startup.ts`). */
export function StartCurtain({ hold }: { hold: boolean }) {
  const [gone, setGone] = useState(startReleased);
  const [ready, setReady] = useState(startReleased);
  const o = useSharedValue(1);
  useEffect(() => onStartRelease(() => setReady(true)), []);
  useEffect(() => {
    if (!ready || hold || gone) return;
    if (reducedMotion()) {
      setGone(true);
      return;
    }
    o.value = withTiming(0, { duration: 380 }, (f) => {
      if (f) scheduleOnRN(setGone, true);
    });
  }, [ready, hold, gone, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  if (gone) return null;
  return (
    <Animated.View pointerEvents={ready && !hold ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { zIndex: 1000 }, style]}>
      <GlowBackground />
    </Animated.View>
  );
}
