import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, font, radius, space } from '../theme/tokens';
import { Portrait } from './Portrait';
import { T } from './Text';

export type SwipeDirection = 'left' | 'right';

interface Props {
  photoUrl: string | null;
  hue: number;
  title: string;
  subtitle?: string;
  /** Etykiety narożników dla czytników ekranu. */
  leftLabel?: string;
  rightLabel?: string;
  onSwipe: (dir: SwipeDirection) => void;
  /** Dotknięcie środka karty (np. ekran Podobieństwo). */
  onPress?: () => void;
  pressLabel?: string;
  children?: React.ReactNode;
}

const CORNER = 104;
const STROKE = 5;

/**
 * Karta z dużym zdjęciem. Lewy dolny róg – czerwone obramowanie („nie mój typ”),
 * prawy dolny – zielone („mój typ”). Przesuń kartę albo dotknij narożnika.
 */
export function SwipeCard({ photoUrl, hue, title, subtitle, leftLabel = 'Nie mój typ', rightLabel = 'Mój typ', onSwipe, onPress, pressLabel, children }: Props) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const threshold = Math.min(width, 480) * 0.28;

  useEffect(() => {
    x.value = 0;
  }, [title, x]);

  const finish = (dir: SwipeDirection) => onSwipe(dir);

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      x.value = e.translationX;
    },
    onDeactivate: (e) => {
      'worklet';
      if (Math.abs(e.translationX) > threshold) {
        const dir: SwipeDirection = e.translationX > 0 ? 'right' : 'left';
        x.value = withTiming(Math.sign(e.translationX) * width * 1.2, { duration: 180 }, () => scheduleOnRN(finish, dir));
      } else {
        x.value = withSpring(0);
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-width, width], [-10, 10])}deg` }],
  }));
  const leftGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-threshold, 0], [1, 0.85], 'clamp'), transform: [{ scale: interpolate(x.value, [-threshold, 0], [1.06, 1], 'clamp') }] }));
  const rightGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, threshold], [0.85, 1], 'clamp'), transform: [{ scale: interpolate(x.value, [0, threshold], [1, 1.06], 'clamp') }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}${pressLabel ? `. ${pressLabel}` : ''}`}
        >
          <Portrait uri={photoUrl} hue={hue} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(18,4,8,0)', 'rgba(18,4,8,0.35)', 'rgba(18,4,8,0.75)']} locations={[0, 0.55, 1]} style={styles.shade} pointerEvents="none" />
          <View style={styles.info} pointerEvents="none">
            <T style={styles.name}>{title}</T>
            {subtitle ? <T variant="muted" style={{ textAlign: 'center' }}>{subtitle}</T> : null}
            {children}
          </View>
        </Pressable>
        <Animated.View style={[styles.cornerWrap, { left: 0 }, leftGlow]}>
          <Pressable accessibilityRole="button" accessibilityLabel={leftLabel} onPress={() => onSwipe('left')} style={[styles.corner, styles.cornerLeft]} />
        </Animated.View>
        <Animated.View style={[styles.cornerWrap, { right: 0 }, rightGlow]}>
          <Pressable accessibilityRole="button" accessibilityLabel={rightLabel} onPress={() => onSwipe('right')} style={[styles.corner, styles.cornerRight]} />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.lg + 6, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassSolid },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '40%' },
  info: { position: 'absolute', left: space.xl, right: space.xl, bottom: CORNER * 0.42, alignItems: 'center', gap: space.sm },
  name: { fontFamily: font.bold, fontSize: 36, lineHeight: 42, letterSpacing: -0.8, color: colors.text, textAlign: 'center' },
  cornerWrap: { position: 'absolute', bottom: 0, width: CORNER, height: CORNER },
  corner: { width: CORNER, height: CORNER },
  cornerLeft: { borderLeftWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerNo, borderBottomLeftRadius: radius.lg + 6 },
  cornerRight: { borderRightWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerYes, borderBottomRightRadius: radius.lg + 6 },
});
