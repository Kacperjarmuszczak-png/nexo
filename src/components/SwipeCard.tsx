import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, radius, space } from '../theme/tokens';
import { Portrait } from './Portrait';
import { T } from './Text';

export type SwipeDirection = 'left' | 'right';

interface Props {
  photoUrl: string | null;
  hue: number;
  title: string;
  subtitle?: string;
  badge?: string;
  leftLabel?: string;
  rightLabel?: string;
  onSwipe: (dir: SwipeDirection) => void;
  children?: React.ReactNode;
}

/**
 * Karta z dużym zdjęciem. Lewy dolny róg – czerwone obramowanie („nie mój typ”),
 * prawy dolny – zielone („mój typ”). Przesunięcie w bok albo przyciski pod kartą.
 */
export function SwipeCard({ photoUrl, hue, title, subtitle, badge, leftLabel = 'nie mój typ', rightLabel = 'mój typ', onSwipe, children }: Props) {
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
    transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-width, width], [-12, 12])}deg` }],
  }));
  const leftGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-threshold, 0], [1, 0.55], 'clamp') }));
  const rightGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, threshold], [0.55, 1], 'clamp') }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]} accessible accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}`}>
        <Portrait uri={photoUrl} hue={hue} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(18,4,8,0)', 'rgba(18,4,8,0.55)', 'rgba(18,4,8,0.9)']} locations={[0, 0.55, 1]} style={styles.shade} pointerEvents="none" />
        {badge ? (
          <View style={styles.badge}>
            <T variant="small" style={{ color: colors.textOnAccent, fontWeight: '700' }}>{badge}</T>
          </View>
        ) : null}
        <View style={styles.info}>
          <T variant="title">{title}</T>
          {subtitle ? <T variant="body" style={{ color: colors.text }}>{subtitle}</T> : null}
          {children}
        </View>
        <Animated.View style={[styles.corner, styles.cornerLeft, leftGlow]}>
          <T variant="small" style={[styles.cornerText, { color: colors.danger }]}>← {leftLabel}</T>
        </Animated.View>
        <Animated.View style={[styles.corner, styles.cornerRight, rightGlow]}>
          <T variant="small" style={[styles.cornerText, { color: colors.success }]}>{rightLabel} →</T>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const CORNER = 96;
const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassSolid },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '35%' },
  info: { position: 'absolute', left: space.lg, right: space.lg, bottom: CORNER * 0.5 + space.xl, gap: space.xs },
  badge: { position: 'absolute', top: space.lg, right: space.lg, backgroundColor: colors.accent2, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill },
  corner: { position: 'absolute', bottom: 0, width: CORNER * 1.6, height: CORNER, justifyContent: 'flex-end', padding: space.md },
  cornerLeft: { left: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderColor: colors.danger, borderBottomLeftRadius: radius.lg },
  cornerRight: { right: 0, alignItems: 'flex-end', borderRightWidth: 4, borderBottomWidth: 4, borderColor: colors.success, borderBottomRightRadius: radius.lg },
  cornerText: { fontWeight: '700', backgroundColor: 'rgba(18,4,8,0.75)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
});
