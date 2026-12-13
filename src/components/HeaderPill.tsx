import { router, useIsFocused, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { IconCircle, IconRow } from './bits';
import { GLASS_BLUR, GlassCard, GlassFill, GlassTint, LIGHT_TINT, RIM_ALPHA } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { Portrait } from './Portrait';
import { T } from './Text';
import { TypeRing } from './TypeRing';
import { ERASE_MS, VerifiedRing } from './VerifiedBadge';
import { Wordmark } from './Wordmark';
import { LAUNCH_TRAIN_H, LaunchTrain } from './LaunchTrain';
import { usePalette } from '../theme/palette';
import { describeSeeking, messagesLabel } from '../content/copy';
import { BodyPortal } from './portal';
import { goTo, openChat, setLeaveAnimation } from '../lib/nav';
import { reducedMotion } from '../lib/motion';
import { registerIsland, type CelebrateBubbles } from '../lib/celebrate';
import { Chip } from './ui-chip';
import { t } from '../i18n';
import { chatDateItem, liveItem, pillDot, pillItem, useLiveStatus, type LiveItem } from '../lib/liveIsland';
import { TILE_DEFS, useIsland } from '../lib/island';
import { peekSparks } from '../lib/api/cache';
import { IslandEditor } from './IslandEditor';
import { BubbleGroup, bubblesLabel, bubblesTight, bubblesWidth, isDefaultBubbles, type BubbleData } from './IslandBubbles';
import { DEFAULT_BUBBLES, type IslandBubbles } from '../../shared/island';
import { useUnread } from '../lib/unread';
import { withRepeat } from 'react-native-reanimated';

export type Section = 'Odkrywaj' | 'Oczekujące' | 'Czaty' | 'Czat' | 'Ty' | 'Ustawienia';

/** Pozycja pigułki na ekranie – punkt startowy animacji „wyspy”. */
/** Osoba, z którą rozmawiasz – w czacie jej zdjęcie zastępuje w bańce pierścień typu. */
export interface IslandPerson { seed: string; photoUrl: string | null; hue: number; /** Zweryfikowane zdjęcie – zielony okrąg wokół (7.12.2026). */ verified?: boolean; /** Procent dopasowania – pigułka w otwartej wyspie. */ score?: number | null }
/** Akcja w otwartej wyspie (np. opcje rozmowy). */
export interface IslandAction { icon: IconName; title: string; subtitle?: string; onPress: () => void; /** Krótka nazwa na kafelku (styl 2, 11.12.2026). */ short?: string; /** Czerwony napis (zgłoszenie). */ danger?: boolean }
/**
 * Randka w czacie (11.12.2026, styl 4): bańka z dniem i godziną obok wyspy; dotknięcie otwiera wyspę,
 * a na jej górze stoi karta randki (`card` dostaje `close` – przyciski najpierw zwijają wyspę).
 */
export interface IslandDate { top: string; bottom: string; label: string; ask?: boolean; card: (close: (after?: () => void) => void) => React.ReactNode }

/** Pozycja pigułki (bez bańki) i szerokość napisu z nazwą widoku – punkt startowy animacji. */
interface Rect { x: number; y: number; w: number; h: number; titleW: number }

/**
 * Górna pigułka: „Nexo  [widok] ⌄”. Po rejestracji dotknięcie rozwija ją jak wyspę w panel menu
 * (sprężyście rośnie z miejsca pigułki, zawartość pojawia się chwilę później): przełączanie widoków,
 * postęp poznawania typu, granice i zgoda, ustawienia. Zamknięcie zwija panel z powrotem do pigułki.
 */
export function HeaderPill({ title, menu = true, person, actions, count, verified, onSettings, settingsLabel = 'Ustawienia', onBack, large = false, morphFrom, date, progress }: {
  /** Quiz (12.12.2026, punkt 8): zamiast nazwy ekranu kreski postępu i „3/10”. */
  progress?: { index: number; total: number };
  title: string; menu?: boolean; person?: IslandPerson; actions?: IslandAction[]; count?: number; verified?: boolean;
  date?: IslandDate;
  /** Przemiana przy wejściu na ekran (10.12.2026, /testy): z dużej wyspy w małą z ‹ albo odwrotnie. */
  morphFrom?: 'large' | 'small';
  /** Większa wyspa (10.12.2026, prośba właściciela) – tylko /testy i panel /admin, ekrany bez menu. */
  large?: boolean;
  /** Ekran bez menu (np. czat testerów, 5.12.2026): mała ikona ustawień obok tytułu. */
  onSettings?: () => void;
  settingsLabel?: string;
  onBack?: () => void;
}) {
  const { me } = useSession();
  const pal = usePalette();
  const [rect, setRect] = useState<Rect | null>(null);
  // Pigułkę chowamy dopiero, gdy wyspa jest już narysowana (inaczej przez klatkę nie ma nic – mrugnięcie).
  const [hidden, setHidden] = useState(false);
  // Web: bańka (zdjęcie / pierścień) znika kilka klatek po pigułce – aż kopia w wyspie się narysuje
  // (inaczej przez moment w miejscu bańki był pusty, ciemny krąg).
  const [bubbleGone, setBubbleGone] = useState(false);
  useEffect(() => {
    if (!INLINE || !rect) {
      setBubbleGone(false);
      return undefined;
    }
    const timer = setTimeout(() => setBubbleGone(true), 160);
    return () => clearTimeout(timer);
  }, [rect]);
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const titleW = useRef(0);
  const enabled = menu && me?.onboardingStep === 'done' && me.status === 'active';
  // Wyspa na żywo (10.12.2026): na ekranach głównych zamiast nazwy ekranu – co się teraz dzieje (pisze, randka, nowe w Oczekujących).
  const here = usePathname();
  // W czacie (z ‹) też odpytujemy – otwarta wyspa pokazuje randkę umówioną z tą osobą.
  const liveStatus = useLiveStatus(enabled && !large);
  // 13.12.2026 (prośba właściciela „tak jak ktoś dostosuje, tak ma być cały czas – wyjątkiem czat”): też na ekranach z ‹ (profil).
  const live = !person ? liveItem(liveStatus, here) : null;
  const chatLive = person ? chatDateItem(liveStatus, here) : null;
  // Własna wyspa (13.12.2026): zamknięta pigułka pokazuje to, co ktoś wybrał w edytorze (domyślnie „na żywo” jak wyżej).
  const island = useIsland();
  const [editing, setEditing] = useState(false);
  const [lastChat, setLastChat] = useState(() => peekSparks()?.[0] ?? null);
  useEffect(() => {
    if (island.pill !== 'chat' || !enabled) return;
    const known = peekSparks();
    if (known) setLastChat(known[0] ?? null);
    else api.listSparks().then((list) => setLastChat(list[0] ?? null)).catch(() => undefined);
  }, [island.pill, enabled, here]);
  // Szeroka pigułka: prawie cała szerokość ekranu (24 px marginesu), jak otwarta wyspa.
  const { width: screenW } = useWindowDimensions();
  const groupW = Math.min(screenW - space.xl * 2, 440);
  // Po rejestracji obok pigułki stoi osobna okrągła bańka z pierścieniem „ile Nexo zna Twój typ”.
  // Profil osoby ze zweryfikowanym zdjęciem: druga bańka z zielonym ✓ obok kółka z procentem (projekt V).
  // Własne bańki (13.12.2026, opcja 6): 1–2 kule albo prostokąt z wybranymi funkcjami – na każdym ekranie poza czatem
  // (też „Ty” i profil osoby; wtedy bez osobnej bańki ✓) i poza dużą wyspą (/testy, panel). Domyślne kółko – jak dotąd.
  const listBubbles = isDefaultBubbles(island.bubbles) ? null : island.bubbles;
  const ownBubbles = enabled && !person && !large && !!listBubbles;
  const bub: IslandBubbles = ownBubbles ? listBubbles! : DEFAULT_BUBBLES;
  const showCheck = enabled && !person && !!verified && !ownBubbles;
  // Bańka z randką (tylko w czacie) zabiera pigułce miejsce jak bańka ‹.
  const dateOn = enabled && !!person && !!date;
  const dateW = dateOn ? BUBBLE + BUBBLE_GAP : 0;
  const rightW = ownBubbles ? bubblesWidth(bub) : BUBBLE;
  // „Wstecz” (7.12.2026): okrągła bańka po lewej zabiera miejsce pigułce – w pigułce wtedy samo imię, bez logo.
  const pillW = (enabled ? groupW - rightW - BUBBLE_GAP : groupW) - (onBack ? BUBBLE + BUBBLE_GAP : 0) - dateW;
  // Z „wstecz” pigułka jest węższa: mniejsze marginesy i logo, żeby zmieściło się imię (7.12.2026).
  // Przy dwóch prostokątach obok – tak samo ciasno i samo logo.
  const tight = ownBubbles && bubblesTight(bub);
  const head = large ? LARGE_HEAD : headLayout(!!onBack || tight, dateOn);
  const unread = useUnread();
  // Wejście na taki ekran (wybór właściciela 4.12.2026: styl B z efektem E): ✓ czeka schowane pod kółkiem %,
  // pigułka się zwęża, % odjeżdża w lewo i je odsłania, potem rysuje się zielony pierścień i ptaszek (VerifiedRing).
  const reveal = useSharedValue(0);
  useEffect(() => {
    if (!showCheck) return;
    reveal.value = 0;
    reveal.value = withDelay(REVEAL_DELAY, withTiming(1, { duration: REVEAL_MS, easing: Easing.inOut(Easing.cubic) }));
  }, [showCheck, reveal]);
  // Wyjście z ekranu (6.12.2026): ta sama animacja w drugą stronę – % wraca na ✓ i je zakrywa, pigułka się rozszerza.
  // 6.12.2026 (drugie nagranie): najpierw ✓ i zielony okrąg cofają się (odwrotność rysowania), w połowie tego
  // % zaczyna wracać – jak przy wejściu, tylko od końca.
  const focused = useIsFocused();
  const [erasing, setErasing] = useState(false);
  useEffect(() => {
    if (!showCheck) setErasing(false);
  }, [showCheck]);
  useEffect(() => {
    if (!showCheck || !focused) return undefined;
    return setLeaveAnimation((done) => {
      setErasing(true);
      reveal.value = withDelay(ERASE_MS * 0.55, withTiming(0, { duration: HIDE_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(done);
      }));
    }, ERASE_MS * 0.55 + HIDE_MS);
  }, [showCheck, focused, reveal]);
  // Czat ze zweryfikowaną osobą: okrąg wokół zdjęcia cofa się przed zmianą ekranu (jak ✓ w profilu).
  const personVerified = !!person?.verified;
  useEffect(() => {
    if (!personVerified || !focused) return undefined;
    setErasing(false);
    return setLeaveAnimation((done) => {
      setErasing(true);
      setTimeout(done, ERASE_MS);
    }, ERASE_MS);
  }, [personVerified, focused]);
  // Wyjście z czatu przyciskiem ‹ (7.12.2026, z nagrania właściciela – wyspa przeskakiwała): bańka ‹ wtapia się w pigułkę,
  // pigułka rośnie w lewo do szerokości z ekranu listy, imię z licznikiem gaśnie, logo rośnie do zwykłego rozmiaru,
  // a zdjęcie w bańce po prawej przechodzi w kółko „Twój typ” – po zmianie ekranu wyspa stoi już dokładnie tak jak na liście.
  const morphs = !!person && !!onBack && enabled;
  const exit = useSharedValue(0);
  const markW = useSharedValue(0);
  useEffect(() => {
    exit.value = 0;
    if (!morphs || !focused) return undefined;
    return setLeaveAnimation((done) => {
      if (reducedMotion()) {
        done();
        return;
      }
      exit.value = withTiming(1, { duration: EXIT_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(done);
      });
    }, EXIT_MS);
  }, [morphs, focused, exit]);
  const backSlot = useAnimatedStyle(() => ({
    width: BUBBLE * (1 - exit.value),
    marginRight: -BUBBLE_GAP * exit.value,
    opacity: 1 - Math.min(1, exit.value * 1.6),
    transform: [{ scale: 1 - 0.35 * exit.value }],
  }));
  // Na liście czatów stoją własne bańki (13.12.2026, z nagrania właściciela – po wyjściu z czatu wyspa najpierw wracała do kółka,
  // a potem przeskakiwała): pigułka zwęża się od razu do ich miejsca, a zdjęcie rozciąga się w nie i przechodzi w ich treść.
  const exitBubbles = morphs ? listBubbles : null;
  const listW = exitBubbles ? bubblesWidth(exitBubbles) : BUBBLE;
  const exitPill = useAnimatedStyle(() => ({ width: pillW + (BUBBLE + BUBBLE_GAP + dateW + BUBBLE - listW) * exit.value }));
  const exitRight = useAnimatedStyle(() => ({ width: BUBBLE + (listW - BUBBLE) * exit.value }));
  // Bańka z randką przy wyjściu wtapia się w pigułkę razem z ‹ (na liście czatów jej nie ma).
  const dateSlot = useAnimatedStyle(() => ({
    width: BUBBLE * (1 - exit.value),
    marginLeft: -BUBBLE_GAP * exit.value,
    opacity: 1 - Math.min(1, exit.value * 1.6),
    transform: [{ scale: 1 - 0.35 * exit.value }],
  }));
  // Logo rośnie do rozmiaru z listy czatów – z kilkoma własnymi bańkami tam też jest ciaśniej.
  const big = headLayout(!!exitBubbles && bubblesTight(exitBubbles));
  const markGrow = useAnimatedStyle(() => {
    const sc = 1 + (big.mark / head.mark - 1) * exit.value;
    return { transform: [{ translateX: (big.pad - head.pad) * exit.value + (markW.value * (sc - 1)) / 2 }, { scale: sc }] };
  });
  const titleOut = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, exit.value * 1.8) }));
  const avatarOut = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const ringIn = useAnimatedStyle(() => ({ opacity: exit.value }));
  const pillAnim = useAnimatedStyle(() => ({ width: pillW - (BUBBLE + BUBBLE_GAP) * reveal.value }));
  // Miejsce na ✓ rośnie tyle, ile pigułka traci – cała grupa ma stałą szerokość, a ✓ stoi w miejscu.
  const checkSlot = useAnimatedStyle(() => ({ width: BUBBLE * reveal.value, marginLeft: -BUBBLE_GAP * (1 - reveal.value) }));
  // Czat testerów (10.12.2026, z nagrania właściciela – wyspa przeskakiwała): duża wyspa z pociągiem zwija się w małą
  // z ‹ (bańka wysuwa się z lewego brzegu), a po powrocie mała rośnie w dużą (‹ wtapia się w pigułkę). k: 0 = mała, 1 = duża.
  const sizeMorph = !!morphFrom && !enabled && (large ? morphFrom === 'small' : morphFrom === 'large' && !!onBack);
  // Wartość startowa od razu przy pierwszym rysowaniu – bez klatki z gotową wyspą przed animacją.
  const k = useSharedValue(sizeMorph && !reducedMotion() ? (large ? 0 : 1) : large ? 1 : 0);
  useEffect(() => {
    if (!sizeMorph) return;
    if (reducedMotion()) {
      k.value = large ? 1 : 0;
      return;
    }
    k.value = withTiming(large ? 1 : 0, { duration: SIZE_MS, easing: Easing.inOut(Easing.cubic) });
  }, [sizeMorph, large, k]);
  const smallW = groupW - BUBBLE - BUBBLE_GAP;
  const sizeSlot = useAnimatedStyle(() => ({
    width: BUBBLE * (1 - k.value),
    marginRight: -BUBBLE_GAP * k.value,
    opacity: 1 - Math.min(1, k.value * 1.6),
    transform: [{ scale: 1 - 0.35 * k.value }],
  }));
  const sizeBox = useAnimatedStyle(() => ({
    width: smallW + (BUBBLE + BUBBLE_GAP) * k.value,
    height: BUBBLE + (LARGE_ISLAND_H - BUBBLE) * k.value,
  }));
  // Treść (logo, nazwa, tor, zębatka) pojawia się w drugiej połowie przemiany – przez szkło nic się nie przesuwa.
  const sizeContent = useAnimatedStyle(() => ({
    opacity: large ? interpolate(k.value, [0.55, 1], [0, 1], Extrapolation.CLAMP) : interpolate(k.value, [0, 0.45], [1, 0], Extrapolation.CLAMP),
  }));
  const pct = Math.round((me?.confidence ?? 0) * 100);
  const pill = !person ? pillItem(island.pill, liveStatus, here, { pct, lastChat }) : null;
  const bubbleData: BubbleData = { pct, live: liveStatus, unread };
  // Animacja „¡Es un match!” startuje z tej pigułki i kółka obok niej.
  // Kształt baniek obok (13.12.2026) – „¡Es un match!” rozbłyskuje w tych, które ktoś ustawił.
  const celebrateBubbles = useRef<CelebrateBubbles | null>(null);
  celebrateBubbles.current = !enabled || person ? null
    : ownBubbles ? { shape: bub.shape, n: bub.items.length > 1 ? 2 : 1 }
    : { shape: 'ball', n: showCheck ? 2 : 1 };
  useEffect(() => registerIsland((cb) => {
    if (!ref.current) cb(null);
    else ref.current.measureInWindow((x: number, y: number, w: number, h: number) => cb(w > 0 ? { x, y, w, h, bubbles: celebrateBubbles.current } : null));
  }), []);
  // Bańka z randką (styl 4, 11.12.2026): otwiera samą kartę randki – wyspa rośnie od pigułki w prawo, ‹ zostaje na miejscu.
  const [dateOnly, setDateOnly] = useState(false);
  const openMenu = () => {
    setDateOnly(false);
    ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setRect({ x, y, w, h, titleW: titleW.current }));
  };
  const openDate = () => {
    setDateOnly(true);
    ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setRect({ x, y, w, h, titleW: titleW.current }));
  };
  return (
    <View style={styles.wrap}>
      {/* Wyspa rozrasta się z pigułki, a pierścień z bańki wlatuje do niej osobno. */}
      <View style={[styles.group, hidden ? { opacity: 0 } : null]}>
        {onBack ? (
          <Animated.View style={[{ alignItems: 'center', justifyContent: 'center' }, morphs ? backSlot : sizeMorph ? sizeSlot : null]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Wstecz')} onPress={onBack} hitSlop={6} style={({ pressed }) => [pressed ? styles.pressed : null, INLINE && rect ? { opacity: 0 } : null]}>
            <GlassCard padded={false} {...CLOSED_GLASS} style={styles.bubble}>
              <Icon name="chevron-left" size={26} color={pal.text} strokeWidth={2.2} />
            </GlassCard>
          </Pressable>
          </Animated.View>
        ) : sizeMorph ? (
          // Powrót do dużej wyspy: szklana bańka ‹ (już bez działania) wtapia się w rosnącą pigułkę.
          <Animated.View pointerEvents="none" style={[{ alignItems: 'center', justifyContent: 'center' }, sizeSlot]}>
            <GlassCard padded={false} {...CLOSED_GLASS} style={styles.bubble}>
              <Icon name="chevron-left" size={26} color={pal.text} strokeWidth={2.2} />
            </GlassCard>
          </Animated.View>
        ) : null}
        <View ref={ref} collapsable={false} style={INLINE && rect ? { opacity: 0 } : null}>
        <Animated.View style={showCheck ? pillAnim : morphs ? exitPill : sizeMorph ? [sizeBox, styles.morphBox] : null}>
        <Pressable
          accessibilityRole={enabled ? 'button' : 'header'}
          accessibilityLabel={enabled ? t('Menu. Teraz: {title}', { title: pill ? pill.label : t(title) }) : t(title)}
          disabled={!enabled}
          onPress={openMenu}
          style={sizeMorph ? { flex: 1 } : undefined}
        >
          <GlassCard padded={false} {...CLOSED_GLASS} style={[styles.pill, { width: showCheck || morphs || sizeMorph ? '100%' : pillW, paddingHorizontal: head.pad, gap: head.gap }, large ? styles.pillLarge : null, sizeMorph ? styles.pillMorph : null]}>
            {/* Duża wyspa: u góry logo i nazwa, pod nimi tor ze stacjami (LaunchTrain). */}
            <Animated.View style={[large ? styles.largeTop : styles.contents, sizeMorph ? [sizeContent, large ? null : styles.morphRow] : null]}>
            <Animated.View style={morphs ? markGrow : null} onLayout={(e) => { markW.value = e.nativeEvent.layout.width; }}><Wordmark size={head.mark} beta /></Animated.View>
            <Animated.View style={[styles.right, morphs ? titleOut : null]} onLayout={(e) => (titleW.current = e.nativeEvent.layout.width)}>
              {pillDot(pill) ? <LiveDot /> : null}
              {progress && !pill ? <ProgressDashes {...progress} /> : <T style={[styles.section, { color: pal.text }, large ? styles.sectionLarge : null, pill ? styles.sectionLive : null]} numberOfLines={1}>{pill ? pill.short : t(title)}</T>}
              {/* Czat: zamiast strzałki szklane kółko z liczbą wymienionych wiadomości. */}
              {/* Profil zweryfikowanej osoby z „wstecz” (7.12.2026): pigułka najwęższa – bez strzałki, żeby zmieścił się napis. */}
              {enabled && count !== undefined && !dateOn ? <CountCircle n={count} size={34} /> : enabled && !(onBack && (showCheck || ownBubbles)) && !pill && !dateOn ? <Icon name="chevron-down" size={16} color={colors.textMuted} /> : null}
              {!enabled && onSettings ? <View style={{ width: large ? LARGE_GEAR : 34, height: large ? LARGE_GEAR : 34 }} /> : null}
            </Animated.View>
            </Animated.View>
            {large ? <Animated.View style={sizeMorph ? sizeContent : null}><LaunchTrain /></Animated.View> : null}
          </GlassCard>
        </Pressable>
        </Animated.View>
        </View>
        {/* Ikona ustawień poza pigułką (pigułka bez menu jest nieaktywnym przyciskiem – w środku nie dałoby się jej dotknąć).
            Odstęp od brzegu = margines pigułki (10.12.2026: z „wstecz” margines jest mniejszy i zębatka wchodziła na napis). */}
        {!enabled && onSettings ? (
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, sizeMorph ? sizeContent : null]}>
          <Pressable accessibilityRole="button" accessibilityLabel={settingsLabel} onPress={onSettings} hitSlop={8} style={[styles.settingsBtn, { borderColor: pal.glassBorder, right: head.pad }, large ? styles.settingsBtnLarge : null]}>
            <Icon name="settings" size={large ? 21 : 17} color={pal.text} />
          </Pressable>
          </Animated.View>
        ) : null}
        {dateOn && date ? (
          <Animated.View style={morphs ? dateSlot : null}>
            <Pressable accessibilityRole="button" accessibilityLabel={date.label} onPress={openDate} style={({ pressed }) => [pressed ? styles.pressed : null, bubbleGone ? { opacity: 0 } : null]}>
              <GlassCard padded={false} {...CLOSED_GLASS} style={styles.bubble}>
                <DateFace date={date} />
              </GlassCard>
            </Pressable>
          </Animated.View>
        ) : null}
        {ownBubbles ? (
          <Pressable style={[styles.group, bubbleGone ? { opacity: 0 } : null]} accessibilityRole="button" accessibilityLabel={`${bubblesLabel(bub, bubbleData)}. ${t('Otwórz menu')}`} onPress={openMenu}>
            <BubbleGroup b={bub} d={bubbleData} />
          </Pressable>
        ) : exitBubbles && person ? (
          <Pressable style={bubbleGone ? { opacity: 0 } : null} accessibilityRole="button" accessibilityLabel={t('Opcje rozmowy: {name}', { name: t(title) })} onPress={openMenu}>
            <Animated.View style={[{ height: BUBBLE, alignItems: 'flex-end' }, exitRight]}>
              <Animated.View style={[StyleSheet.absoluteFill, avatarOut]}>
                <GlassCard padded={false} {...CLOSED_GLASS} style={[styles.bubble, { width: '100%' }]}>
                  <Avatar person={person} size={BUBBLE_RING} drawDelay={REVEAL_DELAY} erase={erasing} />
                </GlassCard>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: 0, top: 0 }, ringIn]}>
                <BubbleGroup b={exitBubbles} d={bubbleData} />
              </Animated.View>
            </Animated.View>
          </Pressable>
        ) : enabled ? (
          <Pressable style={[showCheck ? { zIndex: 2 } : null, bubbleGone ? { opacity: 0 } : null]} accessibilityRole="button" accessibilityLabel={person ? t('Opcje rozmowy: {name}', { name: t(title) }) : t('Twój typ poznany w {pct}%. Otwórz menu', { pct })} onPress={openMenu}>
            <GlassCard padded={false} {...CLOSED_GLASS} style={styles.bubble}>
              {person ? (
                <>
                  <Animated.View style={morphs ? avatarOut : null}><Avatar person={person} size={BUBBLE_RING} drawDelay={REVEAL_DELAY} erase={erasing} /></Animated.View>
                  {morphs ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, ringIn]}><TypeRing pct={pct} size={BUBBLE_RING} /></Animated.View> : null}
                </>
              ) : <TypeRing pct={pct} size={BUBBLE_RING} />}
            </GlassCard>
          </Pressable>
        ) : null}
        {showCheck ? (
          <Animated.View style={[{ height: BUBBLE, zIndex: 1 }, checkSlot]}>
            <GlassCard padded={false} {...CLOSED_GLASS} style={[styles.bubble, styles.checkBubble, bubbleGone ? { opacity: 0 } : null]}>
              <VerifiedRing size={BUBBLE_RING} drawDelay={REVEAL_DELAY + REVEAL_MS * 0.7} erase={erasing} />
            </GlassCard>
          </Animated.View>
        ) : null}
      </View>
      {enabled && rect ? (
        <MenuIsland
          rect={rect}
          title={title}
          live={live}
          head={pill}
          tight={tight}
          bubbles={ownBubbles ? { spec: bub, data: bubbleData, w: rightW } : undefined}
          onEdit={() => setEditing(true)}
          chatLive={chatLive}
          pct={pct}
          person={person}
          actions={actions}
          count={count}
          back={!!onBack}
          date={dateOn ? date : undefined}
          dateOnly={dateOn && dateOnly}
          onShown={() => setHidden(true)}
          // Przy zamykaniu: najpierw wraca pigułka, wyspa znika klatkę później – bez mrugnięcia.
          onClosed={() => {
            setHidden(false);
            if (INLINE) setRect(null);
            else requestAnimationFrame(() => setRect(null));
          }}
        />
      ) : null}
      {editing ? <IslandEditor onClose={() => setEditing(false)} data={bubbleData} pillText={(m) => (m === 'screen' ? t(title) : pillItem(m, liveStatus, here, { pct, lastChat })?.short ?? null)} /> : null}
    </View>
  );
}

/** Pigułka i wyspa mają to samo szkło co reszta aplikacji (GLASS_BLUR, LIGHT_TINT). */
const ISLAND_GLASS = { blur: GLASS_BLUR, tint: LIGHT_TINT };
const CLOSED_GLASS = { blur: GLASS_BLUR, tint: LIGHT_TINT };

/** Okrągła bańka obok pigułki (średnica = wysokość pigułki) i odstęp między nimi. */
const BUBBLE = MIN_TOUCH + 12;
const BUBBLE_GAP = 8;
/** Odsłonięcie kółka ✓ przy wejściu na ekran: opóźnienie i czas przesuwania. */
const REVEAL_DELAY = 150;
const REVEAL_MS = 450;
/** Schowanie ✓ przy wyjściu z ekranu – ta sama krzywa, trochę krócej (przejście czeka na koniec). */
const HIDE_MS = 420;
/** Duża wyspa ↔ mała z ‹ na /testy (10.12.2026). */
const SIZE_MS = 440;
/** Wyspa czatu zmienia się w wyspę listy przy wyjściu przyciskiem ‹ (7.12.2026). */
const EXIT_MS = 380;
/** Grubość ramki szkła. */
const BORDER = 1;
/** Pierścień w bańce i w nagłówku otwartej wyspy. */
const BUBBLE_RING = 46;
const HEAD_RING = 40;
/** Własne bańki w nagłówku otwartej wyspy – trochę mniejsze niż obok pigułki. */
const OWN_HEAD_SCALE = 0.78;
/** Część animacji (0–1), w której pigułka zlewa się z bańką, zanim zacznie rosnąć w wyspę. */
const MERGE = 0.22;

/** Kolor podpisów na szklanej wyspie – jasny, czytelny nad zdjęciem. */
const ON_GLASS = 'rgba(255,255,255,0.86)';

/** Otwieranie: sprężyste, z lekkim przestrzeleniem (jak Dynamic Island). Zamykanie: szybkie, bez przestrzelenia. */
// Wolno, żeby było widać zlewanie się i sprężynowanie (otwieranie ok. 0,8 s). Tłumienie przeliczone
// tak, by charakter ruchu został ten sam (to samo przestrzelenie).
/**
 * Na webie (aplikacja z ekranu początkowego) wyspa jest rysowana razem ze stroną, w warstwie „fixed” nad
 * wszystkim – w tej samej klatce, w której znika pigułka (osobne okno pojawiało się klatkę później:
 * mrugnięcie / podwójne szkło). Na urządzeniu – zwykłe okno modalne.
 */
const INLINE = Platform.OS === 'web';
function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  // Portal do <body> – w tej samej klatce co reszta zmiany, ale nad całą stroną (także nad dolnym paskiem).
  if (INLINE) return <BodyPortal><View style={styles.fixed}>{children}</View></BodyPortal>;
  return <Modal visible transparent animationType="none" onRequestClose={onClose}>{children}</Modal>;
}

/** Szklane kółko z liczbą (licznik wiadomości w czacie): jasna obwódka, różowa liczba. */
function CountCircle({ n, size }: { n: number; size: number }) {
  return (
    <View style={[styles.countCircle, { width: size, height: size, borderRadius: size / 2 }]}>
      <T style={{ fontFamily: font.black, fontSize: size * (n > 999 ? 0.26 : 0.36), color: colors.accent, letterSpacing: -0.4 }} maxFontSizeMultiplier={1.1}>{n}</T>
    </View>
  );
}

/** Zdjęcie osoby w kółku (bańka wyspy w czacie). */
/**
 * Zdjęcie osoby w bańce czatu. Zweryfikowane (7.12.2026): dookoła zielony okrąg – przy wejściu rysuje się jak ✓ w profilu
 * (`drawDelay`), przy wyjściu cofa (`erase`); w wyspie od razu cały.
 */
function Avatar({ person, size, drawDelay, erase }: { person: IslandPerson; size: number; drawDelay?: number; erase?: boolean }) {
  // Ze zweryfikowanym zdjęciem samo zdjęcie trochę mniejsze – okrąg mieści się w tym samym miejscu.
  const photoSize = person.verified ? size - 6 : size;
  const photo = <Portrait uri={person.photoUrl} hue={person.hue} seed={person.seed} style={{ width: photoSize, height: photoSize, borderRadius: photoSize / 2 }} />;
  if (!person.verified) return photo;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {photo}
      <View pointerEvents="none" style={{ position: 'absolute', left: -2, top: -2 }}>
        <VerifiedRing size={size + 4} stroke={2.5} ringOnly drawDelay={drawDelay} erase={erase} />
      </View>
    </View>
  );
}

const OPEN = { damping: 10, stiffness: 71.4, mass: 1.1 };
// Zamykanie szybsze (ok. 0,3 s) – po nim dopiero zmienia się ekran.
const CLOSE = { damping: 24, stiffness: 230, mass: 0.9, overshootClamping: true };
const PANEL_RADIUS = 30;

/** Układ pigułki i nagłówka wyspy – z „wstecz” (czat, profil) ciaśniejszy, ale taki sam w obu, żeby wyspa rosła bez przeskoku. */
/** Duża wyspa (/testy, /admin): wyższa pigułka, większe logo, napis i zębatka. */
const LARGE_TOP_H = 64;
const LARGE_PAD_BOTTOM = 14;
export const LARGE_ISLAND_H = LARGE_TOP_H + LAUNCH_TRAIN_H + LARGE_PAD_BOTTOM;
const LARGE_GEAR = 44;
const LARGE_HEAD = { pad: space.xl, gap: space.lg, mark: 31 };

function headLayout(back: boolean, date = false) {
  // Z bańką randki pigułka jest jeszcze węższa – mniejsze logo, żeby zmieściło się imię.
  if (back && date) return { pad: space.md, gap: space.sm, mark: 16 };
  return back ? { pad: space.md, gap: space.sm, mark: 20 } : { pad: space.xl, gap: space.lg, mark: 24 };
}

/** Mała pigułka w otwartej wyspie czatu (liczba wiadomości, procent). */
function IslandChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <T style={{ fontFamily: font.bold, fontSize: 13, color: colors.accent }} numberOfLines={1}>{label}</T>
    </View>
  );
}

const TILE_GAP = space.sm;
/** Postęp quizu w pigułce: kreska na pytanie (zrobione i bieżące różowe) i „n/total”. */
function ProgressDashes({ index, total }: { index: number; total: number }) {
  const n = Math.min(index + 1, total);
  return (
    <View accessible accessibilityLabel={t('Pytanie {n} z {total}', { n, total })} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ width: 8, height: 4, borderRadius: 2, backgroundColor: i <= index ? colors.accent : 'rgba(255,255,255,0.25)' }} />
        ))}
      </View>
      <T style={{ fontFamily: font.bold, fontSize: 13, lineHeight: 18, color: colors.text }}>{n}/{total}</T>
    </View>
  );
}

const DANGER_SOFT = '#FFB4B4';

/** Środek bańki z randką: dzień nad godziną albo „?” po spotkaniu. */
function DateFace({ date }: { date: IslandDate }) {
  if (date.ask) return <T style={{ fontFamily: font.black, fontSize: 24, color: colors.text }} maxFontSizeMultiplier={1.1}>?</T>;
  return (
    <View style={{ alignItems: 'center' }}>
      <T style={{ fontFamily: font.bold, fontSize: 10, lineHeight: 12, letterSpacing: 0.4, color: colors.text }} maxFontSizeMultiplier={1.1} numberOfLines={1}>{date.top}</T>
      <T style={{ fontFamily: font.black, fontSize: 14, lineHeight: 17, color: colors.text }} maxFontSizeMultiplier={1.1}>{date.bottom}</T>
    </View>
  );
}

function MenuIsland({ rect, title, live, head: headItem, tight = false, bubbles, onEdit, chatLive, pct, person, actions, count, back = false, date, dateOnly = false, onShown, onClosed }: { rect: Rect; title: string; live?: LiveItem | null; /** To, co stoi w zamkniętej pigułce (własna wyspa) – nagłówek wyspy przy otwieraniu. */ head?: LiveItem | null; /** Więcej niż jedna kula – ciaśniejsza pigułka. */ tight?: boolean; /** Własne bańki (opcja 6) – kopia gaśnie, gdy pigułka się z nimi zlewa. */ bubbles?: { spec: IslandBubbles; data: BubbleData; w: number }; /** „Edytuj wyspę” (13.12.2026). */ onEdit?: () => void; chatLive?: LiveItem | null; pct: number; person?: IslandPerson; actions?: IslandAction[]; count?: number; back?: boolean; date?: IslandDate; dateOnly?: boolean; onShown: () => void; onClosed: () => void }) {
  const head = headLayout(back || tight, !!date);
  // Bańka z randką między pigułką a zdjęciem – wyspa zlewa się z obiema.
  const dateW = date ? BUBBLE + BUBBLE_GAP : 0;
  // Bańka „wstecz” po lewej (7.12.2026): przy otwieraniu zlewa się z pigułką tak jak bańka po prawej.
  // Sama karta randki: ‹ stoi w miejscu (nie wtapia się), wyspa rośnie tylko w prawo.
  const backW = back && !dateOnly ? BUBBLE + BUBBLE_GAP : 0;
  const pathname = usePathname();
  // Co zrobić po zwinięciu wyspy (przejście na inny ekran, akcja rozmowy). Dopiero gdy wyspa jest zamknięta,
  // inaczej nowy ekran pojawia się pod zwijającą się wyspą i przez chwilę widać dwie pigułki (mignięcie).
  const afterClose = useRef<(() => void) | null>(null);
  const finished = () => {
    onClosed();
    const next = afterClose.current;
    afterClose.current = null;
    if (next) requestAnimationFrame(next);
  };
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { me } = useSession();
  const tilePrefs = useIsland().tiles;
  const [pending, setPending] = useState(0);
  const [bodyH, setBodyH] = useState(0);
  const p = useSharedValue(0);
  const closing = useSharedValue(0);

  // Sama karta randki zajmuje miejsce od pigułki do bańki ze zdjęciem (jak w projekcie).
  const targetW = dateOnly ? rect.w + (date ? BUBBLE + BUBBLE_GAP : 0) + BUBBLE_GAP + BUBBLE : Math.min(W - space.lg * 2, 480);
  const targetX = dateOnly ? rect.x : (W - targetW) / 2;
  // Kafelki akcji w rozmowie: trzy w rzędzie (szerokość wnętrza wyspy bez marginesów i odstępów).
  const tileW = Math.floor((targetW - BORDER * 2 - space.md * 2 - TILE_GAP * 2) / 3);
  // Menu: cztery kafelki w rzędzie.
  const tile4W = Math.floor((targetW - BORDER * 2 - space.md * 2 - TILE_GAP * 3) / 4);
  const maxH = H - rect.y - Math.max(insets.bottom, space.lg) - space.md;
  const targetH = Math.min(rect.h + (bodyH || 360), maxH);

  useEffect(() => {
    api.getPending().then((list) => setPending(list.length)).catch(() => setPending(0));
    p.value = withSpring(1, OPEN);
    // Następna klatka: wyspa (w oknie modalnym) jest już na ekranie – dopiero wtedy chowamy prawdziwą pigułkę.
    if (INLINE) return undefined;
    const frame = requestAnimationFrame(onShown);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);

  // Akcja z wyspy: wyspa się zwija, a akcja rusza zaraz po zwinięciu.
  const act = (a: IslandAction) => close(a.onPress);
  // „Zgłoś błąd” z każdego ekranu (10.12.2026): zgłoszenie dostaje ekran i godzinę, z których je otwarto.
  const reportBug = () => close(() => router.push({ pathname: '/menu/feedback', params: { ekran: pathname, czas: String(Date.now()) } }));
  const close = (after?: string | (() => void)) => {
    if (closing.value) return;
    closing.value = 1;
    afterClose.current = typeof after === 'string' ? () => goTo(after, pathname) : after ?? null;
    p.value = withSpring(0, CLOSE, (done) => {
      if (done) scheduleOnRN(finished);
    });
  };

  // Dwie fazy: 1) pigułka zlewa się z bańką w jedną kapsułę (prawa krawędź dochodzi do bańki, szkło
  // bańki rozpływa się w tym samym czasie – bez nachodzenia warstw), 2) kapsuła rośnie w wyspę.
  const groupW = rect.w + dateW + BUBBLE_GAP + (bubbles ? bubbles.w : BUBBLE);
  // Ramka: znika na początku zlewania, wraca po jego końcu.
  const rimAt = (k: number) => {
    'worklet';
    // Przy zamykaniu ramka zostaje cały czas (bez mrugnięcia na końcu).
    if (closing.value) return 1;
    return k < MERGE ? interpolate(k, [0, MERGE * 0.25], [1, 0], Extrapolation.CLAMP) : interpolate(k, [MERGE, MERGE * 1.8], [0, 1], Extrapolation.CLAMP);
  };
  const island = useAnimatedStyle(() => {
    const k = p.value;
    const merge = Math.min(Math.max(k / MERGE, 0), 1);
    const grow = (k - MERGE) / (1 - MERGE);
    const w = k < MERGE ? rect.w + (groupW - rect.w + backW) * merge : groupW + backW + (targetW - groupW - backW) * grow;
    const g = Math.max(grow, 0);
    const startX = rect.x - backW;
    return {
      top: rect.y,
      left: k < MERGE ? rect.x - backW * merge : startX + (targetX - startX) * g,
      width: w,
      height: rect.h + (targetH - rect.h) * g,
      borderRadius: rect.h / 2 + (PANEL_RADIUS - rect.h / 2) * Math.min(g, 1),
      // Gdy pigułka i bańka nachodzą na siebie – bez ramek (zlewają się jak krople); ramka wraca,
      // gdy kształt jest już jeden.
      borderColor: `rgba(255,255,255,${RIM_ALPHA * rimAt(k)})`,
    };
  });
  const smallCountOut = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.35], [1, 0], Extrapolation.CLAMP), transform: [{ scale: interpolate(p.value, [0, 0.35], [1, 0.6], Extrapolation.CLAMP) }] }));
  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 1], [0, 1], Extrapolation.CLAMP) }));
  const body = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.36, 0.8], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(p.value, [0, 1], [-14, 0], Extrapolation.CLAMP) }, { scale: interpolate(p.value, [0, 1], [0.96, 1], Extrapolation.CLAMP) }],
  }));
  // Napis z nazwą widoku przesuwa się z prawej strony pigułki na środek nagłówka, strzałka obraca się w górę.
  // Pozycje liczone wewnątrz ramki (1 px z każdej strony) – tak jak w pigułce, co do piksela.
  const titleFrom = rect.w - BORDER * 2 - head.pad - rect.titleW;
  // Czat (13.12.2026, ze zrzutu właściciela – imię było na lewo od środka): kółko z licznikiem gaśnie przy otwieraniu,
  // więc na środku ma stać samo imię – szerokość kółka z odstępem (34 + 6) nie wlicza się do środkowania.
  const fadingTail = !date && count !== undefined ? 34 + 6 : 0;
  const titleTo = (targetW - BORDER * 2 - rect.titleW + fadingTail) / 2;
  // Z „wstecz” wyspa rozszerza się też w lewo – napis i logo przesuwamy o tyle samo, żeby stały w miejscu,
  // a do swoich miejsc w wyspie jechały dopiero przy rośnięciu.
  const titleMove = useAnimatedStyle(() => {
    const merge = Math.min(Math.max(p.value / MERGE, 0), 1);
    const g = Math.max((p.value - MERGE) / (1 - MERGE), 0);
    return { left: p.value < MERGE ? titleFrom + backW * merge : titleFrom + backW + (titleTo - titleFrom - backW) * g };
  });
  const markMove = useAnimatedStyle(() => {
    const merge = Math.min(Math.max(p.value / MERGE, 0), 1);
    const g = Math.max((p.value - MERGE) / (1 - MERGE), 0);
    return { transform: [{ translateX: p.value < MERGE ? backW * merge : backW * (1 - Math.min(g, 1)) }] };
  });
  // Bańka „wstecz”: szkło rozpływa się w pigułce (lustrzanie do bańki po prawej), strzałka gaśnie wcześniej.
  const backGlass = useAnimatedStyle(() => {
    const m = interpolate(p.value, [0, MERGE], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p.value, [MERGE * 0.45, MERGE], [1, 0], Extrapolation.CLAMP),
      borderColor: `rgba(255,255,255,${RIM_ALPHA * (closing.value ? 1 : interpolate(p.value, [0, MERGE * 0.25], [1, 0], Extrapolation.CLAMP))})`,
      transform: [{ translateX: (BUBBLE_GAP + 10) * m }, { scaleX: 1 + 0.28 * m }, { scaleY: 1 - 0.08 * m }],
    };
  });
  // Szkło własnych baniek gaśnie w miejscu, gdy pigułka na nie nachodzi (bez przesuwania i rozciągania – przy dwóch kulach
  // rozciągnięta całość rozjeżdżała się z bańkami i przy zamykaniu zostawały „duchy” obrysów, 13.12.2026 z nagrania właściciela).
  const ownGlass = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, MERGE * 0.7], [1, 0], Extrapolation.CLAMP) }));
  // Treść własnych baniek: z miejsca obok pigułki do prawego rogu nagłówka (skala OWN_HEAD_SCALE, prawy brzeg jak pierścień).
  const ownW = bubbles?.w ?? 0;
  const ownFromX = rect.x + rect.w + BUBBLE_GAP;
  const ownToX = targetX + targetW - space.md - ownW * (1 + OWN_HEAD_SCALE) / 2;
  const ownContent = useAnimatedStyle(() => {
    const g = Math.max((p.value - MERGE) / (1 - MERGE), 0);
    return { transform: [{ translateX: ownFromX + (ownToX - ownFromX) * g }, { scale: 1 + (OWN_HEAD_SCALE - 1) * Math.min(g, 1) }] };
  });
  const dateGlass = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [MERGE * 0.45, MERGE], [1, 0], Extrapolation.CLAMP),
    borderColor: `rgba(255,255,255,${RIM_ALPHA * (closing.value ? 1 : interpolate(p.value, [0, MERGE * 0.25], [1, 0], Extrapolation.CLAMP))})`,
    transform: [{ scaleY: 1 - 0.08 * interpolate(p.value, [0, MERGE], [0, 1], Extrapolation.CLAMP) }],
  }));
  const backArrow = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, MERGE * 0.6], [1, 0], Extrapolation.CLAMP) }));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(p.value, [0, 1], [0, 180], Extrapolation.CLAMP)}deg` }] }));
  // Pierścień wylatuje z bańki (obok pigułki) i wlatuje w prawy róg nagłówka wyspy, lekko się zmniejszając;
  // szkło bańki rozpływa się po drodze.
  const ringFrom = { x: rect.x + rect.w + dateW + BUBBLE_GAP + BUBBLE / 2, y: rect.y + rect.h / 2 };
  const ringTo = { x: targetX + targetW - space.lg - HEAD_RING / 2, y: rect.y + rect.h / 2 };
  const ringMove = useAnimatedStyle(() => {
    const k = Math.max((p.value - MERGE) / (1 - MERGE), 0);
    return {
      left: ringFrom.x + (ringTo.x - ringFrom.x) * k - BUBBLE / 2,
      top: ringFrom.y + (ringTo.y - ringFrom.y) * k - BUBBLE / 2,
      transform: [{ scale: 1 + (HEAD_RING / BUBBLE_RING - 1) * Math.min(k, 1) }],
    };
  });
  // Szkło bańki rozpływa się dokładnie wtedy, gdy pigułka do niej dochodzi.
  const bubbleGlass = useAnimatedStyle(() => {
    const m = interpolate(p.value, [0, MERGE], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p.value, [MERGE * 0.45, MERGE], [1, 0], Extrapolation.CLAMP),
      borderColor: `rgba(255,255,255,${RIM_ALPHA * (closing.value ? 1 : interpolate(p.value, [0, MERGE * 0.25], [1, 0], Extrapolation.CLAMP))})`,
      transform: [{ translateX: -(BUBBLE_GAP + 10) * m }, { scaleX: 1 + 0.28 * m }, { scaleY: 1 - 0.08 * m }],
    };
  });

  // Twój typ = to, co zaznaczono w „Twój gust” (pokazujemy kilka pierwszych cech).
  // Twój typ = kogo szukasz, wiek i zaznaczony gust (kilka pierwszych).
  // Twój typ opisany zdaniami (z „Kogo szukam” i zaznaczonego gustu) – zawija się, nic nie jest ucięte.
  const typeText = describeSeeking(me);
  const hasTaste = Object.keys(me?.lookPrefs ?? {}).length > 0;

  return (
    <Overlay onClose={() => close()}>
      <Animated.View style={[styles.backdrop, backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Zamknij menu" />
      </Animated.View>
      <Animated.View style={[styles.island, island]}>
        <GlassFill blur={ISLAND_GLASS.blur} tint="transparent" />
        <GlassTint tint={ISLAND_GLASS.tint} />
        <Pressable accessibilityRole="button" accessibilityLabel="Zamknij menu" onPress={() => close()} style={[styles.islandHead, { height: rect.h - BORDER * 2, paddingHorizontal: head.pad }]}>
          <Animated.View style={markMove}><Wordmark size={head.mark} beta /></Animated.View>
          <Animated.View style={[styles.right, styles.titleFly, titleMove]}>
            {pillDot(headItem ?? null) ? <LiveDot /> : null}
            <T style={[styles.section, { flexShrink: 0 }, headItem ? styles.sectionLive : null]} numberOfLines={1}>{headItem ? headItem.short : t(title)}</T>
            {date ? null : count !== undefined ? (
              // Małe kółko z pigułki znika – liczba pojawia się w dużym kole na górze wyspy.
              // Z bańką randki pigułka nie ma kółka ani strzałki – wyspa też nie (11.12.2026, z nagrania: kółko „14” mignęło przy imieniu).
              <Animated.View style={smallCountOut}>
                <CountCircle n={count} size={34} />
              </Animated.View>
            ) : (
              <Animated.View style={chevron}>
                <Icon name="chevron-down" size={16} color={colors.textMuted} />
              </Animated.View>
            )}
          </Animated.View>
        </Pressable>
        <Animated.View style={[{ position: 'absolute', top: rect.h - BORDER * 2, width: targetW - BORDER * 2, alignSelf: 'center', height: targetH - rect.h }, body]}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }} showsVerticalScrollIndicator={false}>
            <View onLayout={(e) => setBodyH(e.nativeEvent.layout.height + space.md)} style={{ gap: space.xs }}>
              {dateOnly && date ? (
                <View style={{ paddingTop: space.xs }}>{date.card((after) => close(after))}</View>
              ) : actions ? (
                <>
                  {/* Randka na samej górze wyspy (11.12.2026) – od razu pod ręką, nad licznikiem wiadomości. */}
                  {date ? <View style={{ paddingTop: space.sm, paddingBottom: space.xs }}>{date.card((after) => close(after))}</View> : null}
                  {/* Krótsza wyspa (11.12.2026, styl 2 z artefaktu „Nexo – krótsza wyspa w czacie (1–5)”): liczba wiadomości i procent
                      w małych pigułkach zamiast dużego koła, akcje jako kafelki 3 × 2, na dole dwa małe linki. */}
                  {count !== undefined || person?.score != null ? (
                    <View style={styles.chips}>
                      {count !== undefined ? <IslandChip label={messagesLabel(count)} /> : null}
                      {person?.score != null ? <IslandChip label={t('{score}% dopasowania', { score: person.score })} /> : null}
                    </View>
                  ) : null}
                  {!date && chatLive ? (
                    <>
                      <IconRow subtitleColor={ON_GLASS} icon={chatLive.icon} title={chatLive.label} subtitle={chatLive.hint} onPress={() => close()} />
                      <View style={styles.divider} />
                    </>
                  ) : null}
                  <View style={styles.tiles}>
                    {actions.map((a) => (
                      <Pressable key={a.title} accessibilityRole="button" accessibilityLabel={a.subtitle ? `${t(a.title)}. ${t(a.subtitle)}` : t(a.title)} onPress={() => act(a)}
                        style={({ pressed }) => [styles.tile, { width: tileW }, pressed ? styles.tilePressed : null]}>
                        <IconCircle name={a.icon} size={40} color={a.danger ? DANGER_SOFT : undefined} />
                        <T style={[styles.tileLabel, a.danger ? { color: DANGER_SOFT } : null]} numberOfLines={2}>{t(a.short ?? a.title)}</T>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.footRow}>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Wszystkie czaty')} onPress={() => close('/sparks')} hitSlop={8} style={styles.footLink}>
                      <Icon name="chat" size={15} color={ON_GLASS} />
                      <T style={styles.footText}>{t('Wszystkie czaty')}</T>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Zgłoś błąd')} onPress={reportBug} hitSlop={8} style={styles.footLink}>
                      <Icon name="bug" size={15} color={ON_GLASS} />
                      <T style={styles.footText}>{t('Zgłoś błąd')}</T>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
              {live ? (
                <>
                  <IconRow subtitleColor={ON_GLASS} icon={live.icon} title={live.label} subtitle={live.hint} onPress={() => close(live.href.startsWith('/spark/') ? () => openChat(live.href.slice(7)) : live.href)} />
                  <View style={styles.divider} />
                </>
              ) : null}
              {/* Krótsza wyspa menu (11.12.2026, jak styl 2 w czacie – ze zrzutu właściciela „po co taka długa?”):
                  „Twój typ” w dwóch linijkach (dotknięcie – Twój gust), cztery kafelki w rzędzie, „Zgłoś błąd” jako mały link. */}
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('Twój typ · {pct}% poznany', { pct })}. ${typeText || ''}`} onPress={() => close('/menu/gust')}
                style={({ pressed }) => [styles.typeCard, pressed ? styles.tilePressed : null]}>
                <T variant="label" style={{ color: ON_GLASS }}>{t('Twój typ · {pct}% poznany', { pct })}</T>
                <T style={{ color: colors.text, fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
                  {hasTaste && typeText ? typeText : t('Zaznacz w „Twój gust”, co Ci się podoba – Nexo opisze tu Twój typ dokładniej.')}
                </T>
              </Pressable>
              <View style={[styles.tiles, { marginTop: space.sm }]}>
                {tilePrefs.map((key) => {
                  const m = TILE_DEFS[key];
                  return (
                    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${t(m.title)}. ${t(m.subtitle)}`} onPress={() => close(m.href)}
                      style={({ pressed }) => [styles.tile, { width: tile4W }, title === m.title ? styles.tileActive : null, pressed ? styles.tilePressed : null]}>
                      <IconCircle name={m.icon} size={40} />
                      <T style={[styles.tileLabel, { fontSize: 11.5, letterSpacing: -0.2 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(m.title)}</T>
                      {key === 'oczekujace' && pending ? (
                        <View style={styles.tileBadge}><T style={{ color: colors.textOnAccent, fontFamily: font.bold, fontSize: 12 }}>{pending}</T></View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
              {/* Własna wyspa (13.12.2026): „Edytuj wyspę” obok „Zgłoś błąd” (zgłoszenie zawsze tutaj – nie ma go wśród kafelków). */}
              <View style={styles.footRow}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('Zgłoś błąd')} onPress={reportBug} hitSlop={8} style={styles.footLink}>
                  <Icon name="bug" size={15} color={ON_GLASS} />
                  <T style={styles.footText}>{t('Zgłoś błąd')}</T>
                </Pressable>
                {onEdit ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Edytuj wyspę')} onPress={() => close(onEdit)} hitSlop={8} style={styles.footLink}>
                    <Icon name="settings" size={15} color={ON_GLASS} />
                    <T style={styles.footText}>{t('Edytuj wyspę')}</T>
                  </Pressable>
                ) : null}
              </View>
                </>
              )}
            </View>
          </ScrollView>
        </Animated.View>
      </Animated.View>
      {bubbles ? (
        // Własne bańki (13.12.2026): szkło rozpływa się w pigułce (jak bańka z kółkiem), a treść wlatuje w prawy róg nagłówka wyspy,
        // lekko mniejsza – przy zamykaniu wraca tą samą drogą.
        <>
          <Animated.View pointerEvents="none" style={[styles.ownFly, { left: rect.x + rect.w + BUBBLE_GAP, top: rect.y + rect.h / 2 - BUBBLE / 2, width: bubbles.w }, ownGlass]}>
            <BubbleGroup b={bubbles.spec} d={bubbles.data} content={false} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.ownFly, { left: 0, top: rect.y + rect.h / 2 - BUBBLE / 2, width: bubbles.w }, ownContent]}>
            <BubbleGroup b={bubbles.spec} d={bubbles.data} glass={false} />
          </Animated.View>
        </>
      ) : <Animated.View pointerEvents="none" style={[styles.ringFly, ringMove]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.bubbleGlass, bubbleGlass]}>
          <GlassFill {...CLOSED_GLASS} />
        </Animated.View>
        {person ? <Avatar person={person} size={BUBBLE_RING} /> : <TypeRing pct={pct} size={BUBBLE_RING} />}
      </Animated.View>}
      {date ? (
        // Bańka z randką wtapia się w rosnącą wyspę (jak ‹ i zdjęcie).
        <View pointerEvents="none" style={[styles.ringFly, { left: rect.x + rect.w + BUBBLE_GAP, top: rect.y + rect.h / 2 - BUBBLE / 2 }]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.bubbleGlass, dateGlass]}>
            <GlassFill {...CLOSED_GLASS} />
          </Animated.View>
          <Animated.View style={backArrow}><DateFace date={date} /></Animated.View>
        </View>
      ) : null}
      {back && dateOnly ? (
        // Przy samej karcie randki ‹ zostaje (kopia nad przyciemnieniem – dotknięcie zamyka kartę).
        <Pressable accessibilityRole="button" accessibilityLabel={t('Zamknij')} onPress={() => close()} style={[styles.ringFly, styles.bubbleGlass, { left: rect.x - BUBBLE_GAP - BUBBLE, top: rect.y + rect.h / 2 - BUBBLE / 2, borderColor: `rgba(255,255,255,${RIM_ALPHA})` }]}>
          <GlassFill {...CLOSED_GLASS} />
          <Icon name="chevron-left" size={26} color={colors.text} strokeWidth={2.2} />
        </Pressable>
      ) : back ? (
        <View pointerEvents="none" style={[styles.ringFly, { left: rect.x - BUBBLE_GAP - BUBBLE, top: rect.y + rect.h / 2 - BUBBLE / 2 }]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.bubbleGlass, backGlass]}>
            <GlassFill {...CLOSED_GLASS} />
          </Animated.View>
          <Animated.View style={backArrow}>
            <Icon name="chevron-left" size={26} color={colors.text} strokeWidth={2.2} />
          </Animated.View>
        </View>
      ) : null}
    </Overlay>
  );
}

const styles = StyleSheet.create({
  settingsBtn: { position: 'absolute', right: space.xl, top: '50%', marginTop: -17, width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  wrap: { alignItems: 'center' },
  group: { flexDirection: 'row', gap: BUBBLE_GAP },
  checkBubble: { position: 'absolute', top: 0, right: 0 },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, minHeight: MIN_TOUCH + 12,
    paddingHorizontal: space.xl, borderRadius: radius.pill,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  section: { fontFamily: font.semibold, fontSize: 16, color: colors.text, opacity: 0.88 },
  sectionLive: { fontSize: 15, opacity: 1 },
  sectionLarge: { fontSize: 20 },
  // Zębatka na wysokości górnego wiersza dużej wyspy (pod nim jest tor).
  settingsBtnLarge: { width: LARGE_GEAR, height: LARGE_GEAR, borderRadius: LARGE_GEAR / 2, top: (LARGE_TOP_H - LARGE_GEAR) / 2, marginTop: 0 },
  pillLarge: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: 0, minHeight: LARGE_ISLAND_H, paddingBottom: LARGE_PAD_BOTTOM, borderRadius: 32 },
  largeTop: { height: LARGE_TOP_H, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contents: { display: 'contents' } as object,
  // W czasie przemiany pigułka ma wysokość z animacji (bez minimalnej) i stałe zaokrąglenie.
  morphBox: { overflow: 'hidden', borderRadius: 32 },
  pillMorph: { flex: 1, minHeight: 0, borderRadius: 32 },
  // Mała pigułka w przemianie: logo i nazwa w jednym wierszu o wysokości bańki (u góry, nie na środku rosnącej pigułki).
  morphRow: { display: 'flex', height: BUBBLE, flex: 1, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Bardzo lekkie, neutralne przyciemnienie – strona pod wyspą zostaje widoczna.
  // Bez przyciemniania – inaczej szkło otwartej wyspy wychodzi ciemniejsze niż zamknięta pigułka.
  // „fixed” istnieje tylko na webie – nad całą stroną, także nad dolnym paskiem.
  fixed: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'transparent' },
  island: { position: 'absolute', overflow: 'hidden', borderWidth: 1 },
  islandHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xl },
  // Szerokość z treści (bez ucinania) – pozycję liczymy z szerokości zmierzonej w zamkniętej pigułce.
  titleFly: { position: 'absolute', top: 0, bottom: 0, flexShrink: 0 },
  pressed: { transform: [{ scale: 0.96 }] },
  countCircle: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: `rgba(255,255,255,${RIM_ALPHA})` },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xs, paddingTop: space.xs, paddingBottom: space.sm },
  chip: { paddingHorizontal: space.md, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.12)' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: TILE_GAP },
  tile: { alignItems: 'center', gap: 6, paddingVertical: space.md, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  tileActive: { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.3)' },
  tileBadge: { position: 'absolute', top: 6, right: 6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  typeCard: { gap: 4, padding: space.md, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  tilePressed: { backgroundColor: 'rgba(255,255,255,0.16)', transform: [{ scale: 0.97 }] },
  tileLabel: { fontFamily: font.semibold, fontSize: 13, lineHeight: 16, textAlign: 'center', color: colors.text },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md, paddingTop: space.md, paddingHorizontal: space.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' },
  footLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  footText: { fontFamily: font.semibold, fontSize: 14, color: ON_GLASS },
  ownFly: { position: 'absolute', height: BUBBLE, flexDirection: 'row', gap: BUBBLE_GAP },
  ringFly: { position: 'absolute', width: BUBBLE, height: BUBBLE, alignItems: 'center', justifyContent: 'center' },
  bubbleGlass: { borderRadius: BUBBLE / 2, overflow: 'hidden', borderWidth: 1 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.14)', marginVertical: space.xs, marginHorizontal: space.sm },
});

/** Pulsująca kropka „na żywo” przed tekstem w pigułce (przy „Ogranicz ruch” stoi). */
function LiveDot() {
  const v = useSharedValue(1);
  useEffect(() => {
    if (!reducedMotion()) v.value = withRepeat(withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }, style]} />;
}
