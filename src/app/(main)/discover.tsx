import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/EmptyState';
import { goTo } from '../../lib/nav';
import { BLUR_FADE as FADE, BlurSheet } from '../../components/BlurSheet';
import { CardInfo } from '../../components/CardInfo';
import { GlowBackground } from '../../components/GlowBackground';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { tabBarSpace } from '../../components/TabBar';
import { T } from '../../components/Text';
import { ErrorText, Screen, headerSpace } from '../../components/ui';
import { VerifyNudge } from '../../components/VerifyNudge';
import { RecoveryNudge, recoveryNeeded } from '../../components/RecoveryNudge';
import { BreakBanner } from '../../components/BreakBanner';
import { api, peekDiscover, toNexoError, type Card } from '../../lib/api';
import { useSession } from '../../lib/session';
import { celebrateMatch } from '../../lib/celebrate';
import { reducedMotion } from '../../lib/motion';
import { holdStart } from '../../lib/startup';
import { colors, font, space } from '../../theme/tokens';
import { t } from '../../i18n';

/**
 * 5. Odkrywaj – karta osoby z procentem dopasowania. Decyzja przyciskami „Pomiń” / „Tak”.
 * Informacje o osobie: 1. przesunięcie palcem w górę pokazuje komunikat, 2. – strona „zjeżdża” w dół
 * do informacji (CardInfo). Przy każdej osobie od nowa. Przesunięcie w dół wraca do zdjęcia.
 * Gdy osoby się skończą – komunikat i możliwość ponownego sprawdzenia.
 */
export default function Discover() {
  const router = useRouter();
  const { me, refresh } = useSession();
  // Po powrocie do Odkrywaj od razu ostatnie karty (bez kręcącego się kółka); świeże dochodzą w tle.
  const [cards, setCards] = useState<Card[] | null>(() => peekDiscover());
  // Start bez wskakiwania (7.12.2026, z nagrania właściciela): gdy kart jeszcze nie ma, ekran stoi na samym tle
  // (kółko dopiero po chwili), a karta z przyciskami wyłania się spod kopii tła, gdy przyjdą dane i wczyta się zdjęcie (najwyżej 1,5 s).
  const shown = useSharedValue(cards ? 1 : 0);
  // Przy starcie aplikacji wspólna zasłona (`StartCurtain`) czeka na kartę – wyspa, pasek i karta wyłaniają się razem.
  const [releaseStart] = useState(() => (cards ? () => undefined : holdStart()));
  useEffect(() => releaseStart, [releaseStart]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!cards) {
      const id = setTimeout(() => setSlow(true), 900);
      return () => clearTimeout(id);
    }
    if (shown.value === 1) return undefined;
    let off = false;
    const url = cards[0]?.photoUrl;
    const ready = url ? Promise.race([Image.prefetch(url).catch(() => false), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    void ready.then(() => {
      if (off) return;
      releaseStart();
      shown.value = reducedMotion() ? 1 : withTiming(1, { duration: 360 });
    });
    return () => {
      off = true;
    };
  }, [cards, shown]);
  const curtain = useAnimatedStyle(() => ({ opacity: 1 - shown.value }));
  const [seen, setSeen] = useState(0);
  const [error, setError] = useState<string | null>(null);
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


  const card = cards?.[seen];
  const next = cards?.[seen + 1];

  // Każda kolejna osoba zaczyna od samego zdjęcia.
  useEffect(() => {
    setStage(0);
  }, [card?.id, round]);
  useEffect(() => {
    open.value = withTiming(stage === 2 ? 1 : 0, { duration: 320 });
  }, [stage, open]);

  // Koniec przesunięcia palcem nie może działać jak dotknięcie karty (zmiana zdjęcia / ekran profilu).
  const swipedAt = useRef(0);
  const markSwipe = useCallback(() => {
    swipedAt.current = Date.now();
  }, []);
  const ignoreTap = useCallback(() => Date.now() - swipedAt.current < 600, []);
  const onVertical = useCallback((dir: 'up' | 'down') => {
    // 12.12.2026 (punkt 5 z propozycji wyglądu): jedno przesunięcie w górę od razu odsłania informacje – bez komunikatu „Odblokuj…”.
    if (dir === 'up') setStage(2);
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
        celebrateMatch({ matchId, name: card.name, photoUrl: card.photoUrl, hue: card.hue, seed: card.id });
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
      verified={c.verified}
      photoUrl={c.photoUrl}
      photos={c.photos}
      hue={c.hue}
      seed={c.id}
      name={c.name}
      age={c.age}
      eyebrow={[c.city, c.age, t('{score}% dopasowania', { score: c.score })].filter(Boolean).join(' · ')}
      subtitle={[c.bio ? t(c.bio) : null, c.looksMatched?.length ? t('W Twoim guście: {list}', { list: c.looksMatched.map((l) => t(l)).join(', ') }) : null].filter(Boolean).join('\n') || undefined}
      leftLabel={t('Pomiń')}
      rightLabel={t('Tak')}
      onSwipe={top ? decide : () => undefined}
      onPress={top ? () => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } }) : undefined}
      pressLabel={t('Zobacz profil')}
    >
      <CardTeaser tags={c.sharedTags} />
    </SwipeCard>
  );
  // Pod bieżącą kartą leży już następna (z wczytanym zdjęciem), więc po wyborze pojawia się od razu.
  // Następna rysowana najpierw (pod spodem), bieżąca na wierzchu; przyciski są rysowane dalej.
  const layers = [next, card].filter((c): c is Card => !!c);

  return (
    <Screen header="Odkrywaj" bleed>
      {cards === null ? null : card ? (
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
          {me?.onBreak ? <BreakBanner onBack={load} /> : (
            <>
              <EmptyState
                title={t('Na razie nikogo nowego')}
                text={t('Nexo szuka dalej i samo doda nowe osoby. W międzyczasie uzupełnij gust – propozycje będą trafniejsze.')}
                action={{ title: t('Uzupełnij gust'), onPress: () => goTo('/menu/gust', '/discover') }}
                links={[{ title: t('Zajrzyj do Oczekujących'), onPress: () => goTo('/pending', '/discover') }, { title: checking ? t('Sprawdzam…') : t('Sprawdź ponownie'), onPress: load }]}
              />
            </>
          )}
        </View>
      )}

      {card ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
          <ActionBar onNo={() => decide('left')} onYes={() => decide('right')} onUndo={undo} canUndo={!!lastCard} />
        </View>
      ) : null}

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, curtain]}>
        <GlowBackground />
        {cards === null && slow ? <ActivityIndicator color={colors.accent} style={{ marginTop: 200 }} /> : null}
      </Animated.View>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm, gap: space.sm }}>
        <ErrorText>{error}</ErrorText>
        {/* 8.12.2026: zachęta do weryfikacji selfie (pod paskami galerii, znika przy informacjach o osobie) */}
        {/* 12.12.2026: najpierw „Zabezpiecz konto” (klucz dostępu), dopiero potem weryfikacja – nigdy dwie pigułki naraz */}
        {card && stage === 0 ? <View style={{ marginTop: 12 }}>{recoveryNeeded(me) ? <RecoveryNudge /> : <VerifyNudge />}</View> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  tag: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  tagText: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  more: { fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.8)' },
});

/** Pod imieniem na karcie (12.12.2026, punkt 5): do 2 wspólnych zainteresowań i podpowiedź, że wyżej jest więcej. */
function CardTeaser({ tags }: { tags: string[] }) {
  return (
    <View style={{ gap: space.sm, marginTop: space.xs }}>
      {tags.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {tags.slice(0, 2).map((tag) => (
            <View key={tag} style={styles.tag}>
              <T style={styles.tagText} numberOfLines={1}>{t(tag)}</T>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name="chevron-up" size={15} color="rgba(255,255,255,0.8)" />
        <T style={styles.more}>{t('Przesuń w górę – o mnie i co Was łączy')}</T>
      </View>
    </View>
  );
}
