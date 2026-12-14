import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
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
import { MICRO, colors, font, space } from '../../theme/tokens';
import { t } from '../../i18n';
import { useDesktop } from '../../lib/desktop';
/** Karta na laptopie – jak w projekcie C. */
const DESK_CARD_W = 400;
const DESK_CARD_H = 560;

/**
 * 5. Odkrywaj – karta osoby z procentem dopasowania. Decyzja przyciskami „Pomiń” / „Tak”.
 * Informacje o osobie: przesunięcie palcem w górę (zaczęte nad przyciskami) wysuwa za palcem rozmytą warstwę
 * z informacjami (CardInfo) aż pod wyspę. Przy każdej osobie od nowa. Przesunięcie w dół za jej górny brzeg wraca do zdjęcia.
 * Gdy osoby się skończą – komunikat i możliwość ponownego sprawdzenia.
 */
export default function Discover() {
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
  const { height, width } = useWindowDimensions();
  const desktop = useDesktop();
  // 0 – samo zdjęcie, 1 – komunikat „przesuń jeszcze raz”, 2 – informacje pod zdjęciem.
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const open = useSharedValue(0);
  // Gdzie zaczął się gest – od dolnej krawędzi (pasek zakładek, gest iPhone'a „zmień aplikację”) informacje się nie otwierają.
  const startY = useSharedValue(0);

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
  // Układ pełnoekranowy: zdjęcie od góry do dołu, na nim przyciski i przezroczysty pasek zakładek.
  const barSpace = tabBarSpace(insets.bottom);
  const actionsBottom = barSpace + space.xs;
  const infoBottom = actionsBottom + ACTION_BAR_HEIGHT + space.md;
  // Gest w górę liczy się tylko, gdy zaczyna się nad przyciskami „Nie / Tak” (13.12.2026, z nagrania właściciela:
  // przesunięcie od dolnej krawędzi iPhone'a, żeby zmienić aplikację, otwierało informacje o osobie).
  const swipeFloor = height - actionsBottom - ACTION_BAR_HEIGHT;
  // Warstwa z informacjami na cały ekran (13.12.2026, z nagrania: zatrzymywała się w połowie) – idzie za palcem,
  // a po puszczeniu dojeżdża do góry albo wraca. `travel` – ile trzeba przesunąć, żeby otworzyć do końca.
  const travel = height * 0.85;
  const contentTop = headerSpace(insets.top);
  const pan = usePanGesture({
    activeOffsetY: [-15, 15],
    failOffsetX: [-25, 25],
    onBegin: (e) => {
      'worklet';
      startY.value = e.absoluteY;
    },
    onActivate: () => {
      'worklet';
      scheduleOnRN(markSwipe);
    },
    onUpdate: (e) => {
      'worklet';
      if (startY.value > swipeFloor) return;
      open.value = Math.min(1, Math.max(0, -e.translationY / travel));
    },
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(markSwipe);
      if (startY.value > swipeFloor) return;
      const up = e.translationY < -60 || (e.translationY < -20 && e.velocityY < -500);
      open.value = withTiming(up ? 1 : 0, { duration: 260 });
      if (up) scheduleOnRN(setStage, 2);
    },
  });
  // Otwarta warstwa: przeciągnięcie w dół za górny brzeg (nad treścią) zamyka ją, też idąc za palcem.
  const sheetPan = usePanGesture({
    activeOffsetY: [-15, 15],
    failOffsetX: [-25, 25],
    onUpdate: (e) => {
      'worklet';
      open.value = Math.min(1, Math.max(0, 1 - e.translationY / travel));
    },
    onDeactivate: (e) => {
      'worklet';
      const down = e.translationY > 80 || (e.translationY > 20 && e.velocityY > 500);
      open.value = withTiming(down ? 0 : 1, { duration: 260 });
      if (down) scheduleOnRN(setStage, 0);
    },
  });
  // Zdjęcie lekko podjeżdża (jak przewijana strona), a od dołu wjeżdża rozmyta warstwa z informacjami – aż pod wyspę.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -open.value * height * 0.25 }] }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * (height + FADE) }] }));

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

  // Paski galerii (kilka zdjęć profilu) tuż pod górną pigułką.
  const cardProps = { fullBleed: true, contentBottom: infoBottom + HANDLE_H, cornerBottom: actionsBottom - space.xs, segmentsTop: headerSpace(insets.top) - space.sm };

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
      // Bez wejścia w profil po dotknięciu środka (13.12.2026, prośba właściciela) – informacje są pod przesunięciem w górę,
      // dotknięcie lewej / prawej strony przełącza zdjęcia.
    >
      <CardTeaser tags={c.sharedTags} />
    </SwipeCard>
  );
  // Pod bieżącą kartą leży już następna (z wczytanym zdjęciem), więc po wyborze pojawia się od razu.
  // Następna rysowana najpierw (pod spodem), bieżąca na wierzchu; przyciski są rysowane dalej.
  const layers = [next, card].filter((c): c is Card => !!c);

  // Laptop (opcja C, 15.12.2026): karta 400 × 560 z cieniem na środku, pod nią „Nie / Cofnij / Tak”; obok okna i dock.
  if (desktop) {
    return (
      <Screen header="Odkrywaj" bleed>
        <View pointerEvents="box-none" style={[styles.deskStage, { top: Math.max(96, (height - DESK_CARD_H - 76) * 0.44) }]}>
          {card ? (
            <>
              <View style={styles.deskCard}>
                {layers.map((c) => (
                  <View key={`${c.id}:${round}`} style={StyleSheet.absoluteFill} pointerEvents={c === card ? 'auto' : 'none'}>
                    <SwipeCard fullBleed contentBottom={20} segmentsTop={12} pageLeft={(width - DESK_CARD_W) / 2}
                      ignoreTap={ignoreTap} verified={c.verified} photoUrl={c.photoUrl} photos={c.photos} hue={c.hue} seed={c.id} name={c.name} age={c.age}
                      eyebrow={[c.city, c.age, t('{score}% dopasowania', { score: c.score })].filter(Boolean).join(' · ')}
                      subtitle={c.bio ? t(c.bio) : undefined} leftLabel={t('Pomiń')} rightLabel={t('Tak')} onSwipe={c === card ? decide : () => undefined} />
                  </View>
                ))}
              </View>
              <ActionBar onNo={() => decide('left')} onYes={() => decide('right')} onUndo={undo} canUndo={!!lastCard} />
            </>
          ) : cards === null ? null : (
            <View style={[styles.deskCard, styles.deskEmpty]}>
              <EmptyState
                title={t('Na razie nikogo nowego')}
                text={t('Nexo szuka dalej i samo doda nowe osoby. W międzyczasie uzupełnij gust – propozycje będą trafniejsze.')}
                action={{ title: t('Uzupełnij gust'), onPress: () => goTo('/menu/gust', '/discover') }}
                links={[{ title: checking ? t('Sprawdzam…') : t('Sprawdź ponownie'), onPress: load }]}
              />
            </View>
          )}
          <ErrorText>{error}</ErrorText>
        </View>
      </Screen>
    );
  }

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
                      <View style={StyleSheet.absoluteFill}>
                        {renderCard(c, top)}
                        <SwipeHandle bottom={actionsBottom + ACTION_BAR_HEIGHT + space.sm} />
                      </View>
                    </GestureDetector>
                  </Animated.View>
                  {/* Informacje na rozmytym zdjęciu; górna krawędź przechodzi w zdjęcie płynnie (bez ostrej linii). */}
                  <Animated.View
                    pointerEvents={stage === 2 ? 'auto' : 'none'}
                    style={[{ position: 'absolute', left: 0, right: 0, top: contentTop - FADE, height: height - contentTop + FADE }, sheet]}
                  >
                    <BlurSheet />
                    <View style={{ flex: 1, paddingTop: FADE }}>
                      <CardInfo card={c} bottomSpace={infoBottom + space.lg} onClose={() => setStage(0)} />
                    </View>
                    <GestureDetector gesture={sheetPan}>
                      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: FADE }} />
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

/** Wysokość uchwytu „o mnie” nad przyciskami (napis, odstęp, kreska). */
const HANDLE_H = 22;

const styles = StyleSheet.create({
  deskStage: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 18 },
  deskCard: { width: DESK_CARD_W, height: DESK_CARD_H, borderRadius: 28, overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.4)' } as object,
  deskEmpty: { justifyContent: 'center', padding: space.lg, backgroundColor: 'rgba(36,12,24,0.45)' },
  empty: { flex: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  tag: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  tagText: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  handleWrap: { position: 'absolute', left: 0, right: 0, height: HANDLE_H, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  handleText: { fontSize: MICRO, lineHeight: 13, letterSpacing: 0.4, color: 'rgba(255,255,255,0.75)' },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.85)', boxShadow: '0 0 8px rgba(255,255,255,0.5)' },
});

/**
 * Uchwyt „przesuń w górę” (13.12.2026, wariant 1 z artefaktu „Nexo – linia „przesuń w górę” (1–5)”): krótka biała kreska jak w arkuszach iOS,
 * nad nią „o mnie” – tuż nad przyciskami Nie / Tak. Przesunięcie od niego (i z karty wyżej) otwiera informacje; niżej gest nic nie robi (`swipeFloor`).
 */
function SwipeHandle({ bottom }: { bottom: number }) {
  return (
    <View pointerEvents="none" style={[styles.handleWrap, { bottom }]}>
      <T style={styles.handleText}>{t('o mnie')}</T>
      <View style={styles.handle} />
    </View>
  );
}

/** Pod imieniem na karcie (12.12.2026, punkt 5): do 2 wspólnych zainteresowań; podpowiedź przesunięcia to uchwyt nad przyciskami. */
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
    </View>
  );
}
