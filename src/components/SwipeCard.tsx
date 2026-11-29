import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { colors, font, radius, space } from '../theme/tokens';
import { aiFaceFor } from './faces';
import { Portrait } from './Portrait';
import { T } from './Text';

export type SwipeDirection = 'left' | 'right';

interface Props {
  photoUrl: string | null;
  hue: number;
  /** Id osoby – ziarno rysowanego portretu, gdy brak zdjęcia. */
  seed?: string;
  name: string;
  age?: number;
  subtitle?: string;
  /** Różowy nagłówek nad imieniem, np. „Szczecin · 30” (wtedy wiek nie stoi przy imieniu). */
  eyebrow?: string;
  /** Etykiety narożników dla czytników ekranu. */
  leftLabel?: string;
  rightLabel?: string;
  onSwipe: (dir: SwipeDirection) => void;
  /** Dotknięcie środka karty (np. ekran Podobieństwo). */
  onPress?: () => void;
  pressLabel?: string;
  children?: React.ReactNode;
  /** Zdjęcie na cały ekran (bez ramki i zaokrągleń). */
  fullBleed?: boolean;
  /** Odstęp opisu od dołu karty (miejsce na przyciski i pasek zakładek). */
  contentBottom?: number;
  /** Odstęp czerwono-zielonych narożników od dołu karty. */
  cornerBottom?: number;
}

const CORNER = 84;
const STROKE = 4;

/**
 * Karta z dużym zdjęciem. Lewy dolny róg – czerwone obramowanie („nie mój typ”),
 * prawy dolny – zielone („mój typ”). Decyzja przyciskami (bez przeciągania palcem – karta stoi w miejscu).
 */
export function SwipeCard({ photoUrl, hue, seed, name, age, subtitle, eyebrow, leftLabel = 'Nie mój typ', rightLabel = 'Mój typ', onSwipe, onPress, pressLabel, children, fullBleed, contentBottom, cornerBottom = 0 }: Props) {
  const title = age ? `${name}, ${age}` : name;
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const threshold = Math.min(width, 480) * 0.28;

  useEffect(() => {
    x.value = 0;
  }, [title, seed, x]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-width, width], [-10, 10])}deg` }],
  }));
  const leftGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-threshold, 0], [1, 0.85], 'clamp'), transform: [{ scale: interpolate(x.value, [-threshold, 0], [1.06, 1], 'clamp') }] }));
  const rightGlow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, threshold], [0.85, 1], 'clamp'), transform: [{ scale: interpolate(x.value, [0, threshold], [1, 1.06], 'clamp') }] }));

  return (
    <Animated.View entering={FadeIn.duration(220)} style={[styles.card, fullBleed && styles.bleed, cardStyle]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}${pressLabel ? `. ${pressLabel}` : ''}`}
      >
        <Portrait uri={photoUrl} hue={hue} seed={seed} style={StyleSheet.absoluteFill} large />
        {fullBleed ? (
          <LinearGradient colors={['rgba(18,4,8,0.55)', 'rgba(18,4,8,0)']} style={styles.topShade} pointerEvents="none" />
        ) : null}
        <LinearGradient colors={['rgba(18,4,8,0)', 'rgba(18,4,8,0.55)', 'rgba(18,4,8,0.92)']} locations={[0, 0.5, 1]} style={styles.shade} pointerEvents="none" />
        <View style={[styles.info, contentBottom !== undefined && { bottom: contentBottom }]} pointerEvents="none">
          {!photoUrl && aiFaceFor(seed) ? (
            <View style={styles.aiLabel} accessibilityLabel="Zdjęcie poglądowe wygenerowane przez AI. Ta osoba nie istnieje.">
              <T style={styles.aiLabelText}>Profil przykładowy · zdjęcie AI</T>
            </View>
          ) : null}
          {eyebrow ? <T style={styles.eyebrow} numberOfLines={1}>{eyebrow}</T> : null}
          <T style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {name}
            {age && !eyebrow ? <T style={styles.age}>  {age}</T> : null}
          </T>
          {subtitle ? <T style={styles.subtitle} numberOfLines={2}>{subtitle}</T> : null}
          {children}
        </View>
      </Pressable>
      {/* Na pełnym ekranie zamiast narożników są szerokie przyciski „Pomiń” / „Iskra” (ActionBar). */}
      {fullBleed ? null : (
        <>
          <Animated.View style={[styles.cornerWrap, { left: 0, bottom: cornerBottom }, leftGlow]}>
            <Pressable accessibilityRole="button" accessibilityLabel={leftLabel} onPress={() => onSwipe('left')} style={[styles.corner, styles.cornerLeft]} />
          </Animated.View>
          <Animated.View style={[styles.cornerWrap, { right: 0, bottom: cornerBottom }, rightGlow]}>
            <Pressable accessibilityRole="button" accessibilityLabel={rightLabel} onPress={() => onSwipe('right')} style={[styles.corner, styles.cornerRight]} />
          </Animated.View>
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.lg + 6, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassSolid },
  bleed: { borderRadius: 0, borderWidth: 0 },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '45%' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 140 },
  info: { position: 'absolute', left: space.xl, right: space.xl, bottom: space.xl, gap: 6 },
  aiLabel: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: 'rgba(18,4,8,0.55)', borderWidth: 1, borderColor: 'rgba(255,244,247,0.25)' },
  aiLabelText: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
  eyebrow: { fontFamily: font.bold, fontSize: 14, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.accent },
  name: { fontFamily: font.black, fontSize: 60, lineHeight: 66, letterSpacing: -1.8, color: colors.text },
  age: { fontFamily: font.regular, fontSize: 40, letterSpacing: -1, color: colors.text },
  subtitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 23, color: colors.text, opacity: 0.92 },
  cornerWrap: { position: 'absolute', bottom: 0, width: CORNER, height: CORNER },
  corner: { width: CORNER, height: CORNER },
  cornerLeft: { borderLeftWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerNo, borderBottomLeftRadius: radius.lg + 6 },
  cornerRight: { borderRightWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerYes, borderBottomRightRadius: radius.lg + 6 },
});
