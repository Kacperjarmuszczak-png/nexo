import { LinearGradient } from './Gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { colors, font, radius, space } from '../theme/tokens';
import { realPhotosFor } from './faces';
import { Segments } from './Segments';
import { Portrait } from './Portrait';
import { T } from './Text';
import { VerifiedBadge } from './VerifiedBadge';
import { t } from '../i18n';

export type SwipeDirection = 'left' | 'right';

interface Props {
  photoUrl: string | null;
  /** Kilka zdjęć profilu (11.12.2026) – przełączane jak galeria profilu przykładowego. */
  photos?: string[];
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
  /** Lewa krawędź karty na stronie (karta na laptopie nie zaczyna się przy krawędzi ekranu) – do dotknięć lewej / prawej strony. */
  pageLeft?: number;
  /** Odstęp opisu od dołu karty (miejsce na przyciski i pasek zakładek). */
  contentBottom?: number;
  /** Odstęp czerwono-zielonych narożników od dołu karty. */
  cornerBottom?: number;
  /** Gdzie (od góry) pokazać paski galerii, gdy profil ma kilka zdjęć. */
  segmentsTop?: number;
  /** Ukrywa imię i opis na zdjęciu (np. gdy pod zdjęciem są otwarte informacje). */
  infoHidden?: boolean;
  /** true = to „dotknięcie” było końcem przesunięcia palcem – nie zmieniamy zdjęcia ani nie otwieramy ekranu. */
  ignoreTap?: () => boolean;
  /** Zdjęcie potwierdzone selfie – znaczek na karcie. */
  verified?: boolean;
}

const CORNER = 84;
const STROKE = 4;

/**
 * Karta z dużym zdjęciem. Lewy dolny róg – czerwone obramowanie („nie mój typ”),
 * prawy dolny – zielone („mój typ”). Decyzja przyciskami (bez przeciągania palcem – karta stoi w miejscu).
 */
export function SwipeCard({ photoUrl, hue, seed, name, age, subtitle, eyebrow, leftLabel, rightLabel, onSwipe, onPress, pressLabel, children, fullBleed, photos, contentBottom, cornerBottom = 0, segmentsTop = space.lg, infoHidden, ignoreTap, verified, pageLeft = 0 }: Props) {
  // Galeria: dotknięcie lewej / prawej części karty przełącza zdjęcia, środek – jak dotąd (np. Podobieństwo).
  // Profil przykładowy (bez zdjęcia z serwera) ma zdjęcia w aplikacji; prawdziwe konto – kilka zdjęć z serwera (`photos`).
  const gallery = photoUrl ? null : realPhotosFor(seed);
  const own = photoUrl && photos && photos.length > 1 ? photos : null;
  const count = own?.length ?? gallery?.length ?? 1;
  const [photo, setPhoto] = useState(0);
  useEffect(() => setPhoto(0), [seed]);
  const [cardW, setCardW] = useState(0);
  const tap = (x: number) => {
    if (ignoreTap?.()) return;
    if (count > 1 && cardW && x < cardW * 0.35) setPhoto((i) => Math.max(0, i - 1));
    else if (count > 1 && cardW && x > cardW * 0.65) setPhoto((i) => Math.min(count - 1, i + 1));
    else onPress?.();
  };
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
    <Animated.View style={[styles.card, fullBleed && styles.bleed, cardStyle]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        // Na pełnym ekranie liczymy od lewej krawędzi ekranu (pageX), bo locationX na webie bywa względne
        // względem elementu w środku karty.
        onPress={(e) => tap(fullBleed ? e.nativeEvent.pageX - pageLeft : e.nativeEvent.locationX)}
        onLayout={(e) => setCardW(e.nativeEvent.layout.width)}
        disabled={!onPress && count < 2}
        accessibilityRole={onPress || count > 1 ? 'button' : undefined}
        accessibilityHint={count > 1 ? t('Zdjęcie {n} z {count}. Dotknij prawej strony – następne, lewej – poprzednie.', { n: photo + 1, count }) : undefined}
        accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}${pressLabel ? `. ${pressLabel}` : ''}`}
      >
        <Portrait uri={own ? own[photo % own.length] : photoUrl} hue={hue} seed={seed} style={StyleSheet.absoluteFill} large photoIndex={photo} />
        {fullBleed ? (
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={styles.topShade} pointerEvents="none" />
        ) : null}
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.86)']} locations={[0, 0.5, 1]} style={styles.shade} pointerEvents="none" />
        <View style={[styles.info, contentBottom !== undefined && { bottom: contentBottom }, infoHidden && { opacity: 0 }]} pointerEvents="none">
          {gallery || verified ? (
            // Etykiety nad imieniem: „Profil przykładowy” i znaczek „Zweryfikowane” (imię zostaje w całości).
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {gallery ? (
                <View style={styles.aiLabel}>
                  <T style={styles.aiLabelText}>{t('Profil przykładowy')}</T>
                </View>
              ) : null}
              {verified ? <VerifiedBadge /> : null}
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
        {count > 1 ? (
          <View pointerEvents="none" style={[styles.segments, { top: segmentsTop }]}>
            <Segments count={count} index={photo} />
          </View>
        ) : null}
      </Pressable>
      {/* Na pełnym ekranie zamiast narożników są okrągłe przyciski „Nie” / „Tak” (ActionBar). */}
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
  aiLabel: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  aiLabelText: { fontFamily: font.semibold, fontSize: 13, color: colors.text },
  segments: { position: 'absolute', left: space.xl, right: space.xl, alignItems: 'center' },
  eyebrow: { fontFamily: font.bold, fontSize: 15, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.accent },
  // Wysoki wiersz (ok. 1,3 × czcionka), żeby przy numberOfLines={1} nie ucinało ogonków liter (y, j, g) – na iPhonie w Safari ucinało.
  name: { fontFamily: font.black, fontSize: 60, lineHeight: 78, marginVertical: -6, letterSpacing: -1.8, color: colors.text },
  age: { fontFamily: font.regular, fontSize: 40, letterSpacing: -1, color: colors.text },
  subtitle: { fontFamily: font.medium, fontSize: 17, lineHeight: 24, color: colors.text, opacity: 0.92 },
  cornerWrap: { position: 'absolute', bottom: 0, width: CORNER, height: CORNER },
  corner: { width: CORNER, height: CORNER },
  cornerLeft: { borderLeftWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerNo, borderBottomLeftRadius: radius.lg + 6 },
  cornerRight: { borderRightWidth: STROKE, borderBottomWidth: STROKE, borderColor: colors.cornerYes, borderBottomRightRadius: radius.lg + 6 },
});
