import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Platform, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
import { Button } from '../../components/Button';
import { CardInfo } from '../../components/CardInfo';
import { GlassCard } from '../../components/GlassCard';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { tabBarSpace } from '../../components/TabBar';
import { T } from '../../components/Text';
import { ErrorText, Screen, headerSpace } from '../../components/ui';
import { api, toNexoError, type Card } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';

/**
 * 5. Odkrywaj – karta osoby z procentem iskry. Decyzja przyciskami „Pomiń” / „Iskra”.
 * Informacje o osobie: 1. przesunięcie palcem w górę pokazuje komunikat, 2. – strona „zjeżdża” w dół
 * do informacji (CardInfo). Przy każdej osobie od nowa. Przesunięcie w dół wraca do zdjęcia.
 * Gdy osoby się skończą – komunikat i możliwość ponownego sprawdzenia.
 */
export default function Discover() {
  const router = useRouter();
  const { refresh } = useSession();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [seen, setSeen] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [round, setRound] = useState(0);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // 0 – samo zdjęcie, 1 – komunikat „przesuń jeszcze raz”, 2 – informacje pod zdjęciem.
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const open = useSharedValue(0);
  const dragY = useSharedValue(0);
  const shift = Math.round(height * 0.68);

  const load = useCallback(async () => {
    setError(null);
    setChecking(true);
    try {
      setCards(await api.getDiscover());
      setSeen(0);
    } catch (e) {
      setError(toNexoError(e).message);
      setCards([]);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Komunikat o iskrze znika sam po chwili.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const card = cards?.[seen];
  const next = cards?.[seen + 1];

  // Każda kolejna osoba zaczyna od samego zdjęcia.
  useEffect(() => {
    setStage(0);
  }, [card?.id, round]);
  useEffect(() => {
    open.value = withTiming(stage === 2 ? 1 : 0, { duration: 320 });
  }, [stage, open]);

  // Koniec przesunięcia palcem nie może działać jak dotknięcie karty (zmiana zdjęcia / ekran Podobieństwo).
  const swipedAt = useRef(0);
  const markSwipe = useCallback(() => {
    swipedAt.current = Date.now();
  }, []);
  const ignoreTap = useCallback(() => Date.now() - swipedAt.current < 600, []);
  const onVertical = useCallback((dir: 'up' | 'down') => {
    if (dir === 'up') setStage((st) => (st === 0 ? 1 : 2));
    else setStage(0);
  }, []);
  const pan = usePanGesture({
    activeOffsetY: [-15, 15],
    failOffsetX: [-25, 25],
    onActivate: () => {
      'worklet';
      scheduleOnRN(markSwipe);
    },
    onUpdate: (e) => {
      'worklet';
      dragY.value = e.translationY;
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(markSwipe);
      const dy = dragY.value;
      dragY.value = 0;
      if (dy < -40) scheduleOnRN(onVertical, 'up');
      else if (dy > 40) scheduleOnRN(onVertical, 'down');
    },
  });
  // Górny brzeg otwartej warstwy z informacjami: przesunięcie w dół wraca do zdjęcia (treść niżej się przewija).
  const sheetDragY = useSharedValue(0);
  const sheetPan = usePanGesture({
    activeOffsetY: [-15, 15],
    failOffsetX: [-25, 25],
    onUpdate: (e) => {
      'worklet';
      sheetDragY.value = e.translationY;
    },
    onDeactivate: () => {
      'worklet';
      const dy = sheetDragY.value;
      sheetDragY.value = 0;
      if (dy > 40) scheduleOnRN(onVertical, 'down');
    },
  });
  // Zdjęcie lekko podjeżdża (jak przewijana strona), a od dołu wjeżdża rozmyta warstwa z informacjami.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -open.value * shift * 0.3 }] }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * (shift + FADE + 40) }] }));

  // Ostatnia decyzja do cofnięcia (jeden krok wstecz; po iskrze nie da się cofnąć).
  const [lastCard, setLastCard] = useState<Card | null>(null);
  const undo = async () => {
    const c = lastCard;
    if (!c) return;
    setLastCard(null);
    setError(null);
    try {
      await api.undoDecision(c.id);
      // Cofnięta osoba wraca jako bieżąca karta (bez dubla, gdyby była już w nowej porcji).
      setCards((all) => {
        const list = all ?? [];
        const rest = list.filter((x, i) => i >= seen && x.id !== c.id);
        return [...list.slice(0, seen), c, ...rest];
      });
      setRound((r) => r + 1);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const decide = async (dir: SwipeDirection) => {
    if (!card) return;
    setLastCard(card);
    const last = seen + 1 >= (cards?.length ?? 0);
    // Przy ostatniej karcie nie pokazujemy pustego ekranu – od razu pobieramy kolejne propozycje
    // (osoba może wrócić, np. jedyny profil przykładowy). Licznik rund odświeża kartę (od 1. zdjęcia).
    if (!last) setSeen((n) => n + 1);
    try {
      const { matchId } = await api.decide(card.id, dir === 'right' ? 'approve' : 'reject');
      if (matchId) {
        setLastCard(null);
        setToast(`Iskra! ${card.name} też Cię wybiera. Zajrzyj do rozmów.`);
      }
      void refresh();
    } catch (e) {
      setLastCard(null);
      setError(toNexoError(e).message);
    }
    if (last) {
      setRound((r) => r + 1);
      await load();
    }
  };

  // Układ pełnoekranowy: zdjęcie od góry do dołu, na nim przyciski i przezroczysty pasek zakładek.
  const barSpace = tabBarSpace(insets.bottom);
  const actionsBottom = barSpace + space.xs;
  const infoBottom = actionsBottom + ACTION_BAR_HEIGHT + space.md;
  // Paski galerii (kilka zdjęć profilu) tuż pod górną pigułką.
  const cardProps = { fullBleed: true, contentBottom: infoBottom, cornerBottom: actionsBottom - space.xs, segmentsTop: headerSpace(insets.top) - space.sm };

  const renderCard = (c: Card, top: boolean) => (
    <SwipeCard
      {...cardProps}
      infoHidden={top && stage === 2}
      ignoreTap={ignoreTap}
      photoUrl={c.photoUrl}
      hue={c.hue}
      seed={c.id}
      name={c.name}
      age={c.age}
      eyebrow={[c.city, c.age, `${c.score}% iskry`].filter(Boolean).join(' · ')}
      subtitle={[c.bio, c.looksMatched?.length ? `W Twoim guście: ${c.looksMatched.join(', ')}` : null].filter(Boolean).join('\n') || undefined}
      leftLabel="Pomiń"
      rightLabel="Iskra"
      onSwipe={top ? decide : () => undefined}
      onPress={top ? () => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } }) : undefined}
      pressLabel="Zobacz podobieństwo"
    />
  );
  // Pod bieżącą kartą leży już następna (z wczytanym zdjęciem), więc po wyborze pojawia się od razu.
  // Następna rysowana najpierw (pod spodem), bieżąca na wierzchu; przyciski są rysowane dalej.
  const layers = [next, card].filter((c): c is Card => !!c);

  return (
    <Screen header="Odkrywaj" bleed>
      {cards === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 200 }} />
      ) : card ? (
        layers.map((c) => {
          const top = c === card;
          return (
            <View
              key={`${c.id}:${round}`}
              style={StyleSheet.absoluteFill}
              pointerEvents={top ? 'auto' : 'none'}
              importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
              accessibilityElementsHidden={!top}
            >
              {top ? (
                <>
                  <Animated.View style={[StyleSheet.absoluteFill, slide]}>
                    <GestureDetector gesture={pan}>
                      <View style={StyleSheet.absoluteFill}>{renderCard(c, top)}</View>
                    </GestureDetector>
                  </Animated.View>
                  {/* Informacje na rozmytym zdjęciu; górna krawędź przechodzi w zdjęcie płynnie (bez ostrej linii). */}
                  <Animated.View
                    pointerEvents={stage === 2 ? 'auto' : 'none'}
                    style={[{ position: 'absolute', left: 0, right: 0, top: height - shift - FADE, height: shift + FADE }, sheet]}
                  >
                    <BlurSheet />
                    <View style={{ flex: 1, paddingTop: FADE * 0.55 }}>
                      {stage === 2 ? <CardInfo card={c} bottomSpace={infoBottom + space.lg} onClose={() => setStage(0)} /> : null}
                    </View>
                    <GestureDetector gesture={sheetPan}>
                      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: FADE * 0.55 }} />
                    </GestureDetector>
                  </Animated.View>
                </>
              ) : renderCard(c, top)}
            </View>
          );
        })
      ) : (
        <View style={[styles.empty, { paddingTop: headerSpace(insets.top) + space.xxl, paddingBottom: barSpace + space.xl }]}>
          <T variant="title" accessibilityRole="header" style={{ textAlign: 'center' }}>Na razie nikogo nowego.</T>
          <T variant="muted" style={{ textAlign: 'center' }}>Nexo szuka na bieżąco – nowe osoby pojawią się tu same. Zajrzyj też do Oczekujących.</T>
          <Button title="Sprawdź ponownie" variant="secondary" onPress={load} loading={checking} />
        </View>
      )}

      {card && stage === 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: Math.round(height * 0.36), alignItems: 'center' }}>
          <GlassCard accessibilityLiveRegion="polite" style={styles.hint}>
            <T style={styles.hintArrows}>⇡  ⇡</T>
            <T style={styles.hintTitle}>Odblokuj informacje o tej osobie</T>
            <T variant="small" style={{ textAlign: 'center' }}>Przesuń palcem w górę jeszcze raz.</T>
          </GlassCard>
        </View>
      ) : null}

      {card ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
          <ActionBar onNo={() => decide('left')} onYes={() => decide('right')} onUndo={undo} canUndo={!!lastCard} />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm, gap: space.sm }}>
        {toast ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.accent, padding: space.md, borderRadius: radius.md }}>
            <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }} onPress={() => router.push('/sparks')}>{toast}</T>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>
      </View>
    </Screen>
  );
}

/** Wysokość płynnego przejścia między ostrym zdjęciem a rozmytą warstwą informacji. */
const FADE = 140;

/** Rozmyte, przyciemnione zdjęcie pod informacjami; rozmycie narasta od zera u góry warstwy. */
function BlurSheet() {
  if (Platform.OS === 'web') {
    const mask = `linear-gradient(to bottom, transparent 0px, #000 ${FADE}px)`;
    const glass = {
      backdropFilter: 'blur(28px) saturate(115%)', WebkitBackdropFilter: 'blur(28px) saturate(115%)',
      maskImage: mask, WebkitMaskImage: mask, backgroundColor: 'rgba(0,0,0,0.5)',
    } as unknown as ViewStyle;
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, glass]} />;
  }
  // Telefon: kilka pasów o rosnącym rozmyciu daje to samo płynne przejście.
  const steps = [12, 28, 48, 70];
  const h = FADE / steps.length;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {steps.map((v, i) => (
        <BlurView key={v} intensity={v} tint="dark" style={{ position: 'absolute', left: 0, right: 0, top: i * h, height: h + 1 }} />
      ))}
      <BlurView intensity={85} tint="dark" style={{ position: 'absolute', left: 0, right: 0, top: FADE, bottom: 0 }} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.5)']} locations={[0, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: FADE }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: FADE, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  hint: { width: 300, maxWidth: '86%', alignItems: 'center', gap: 6, paddingVertical: space.lg, paddingHorizontal: space.xl, borderRadius: 24 },
  hintArrows: { color: colors.accent, fontSize: 24, letterSpacing: 4, fontFamily: font.bold },
  hintTitle: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, textAlign: 'center', color: colors.text },
});
