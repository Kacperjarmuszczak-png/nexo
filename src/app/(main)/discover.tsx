import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
import { CardChip } from '../../components/CardChip';
import { Segments } from '../../components/Segments';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { ErrorText, Screen, headerSpace } from '../../components/ui';
import { tabBarSpace } from '../../components/TabBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, toNexoError, type Card } from '../../lib/api';
import { nextPracticeProfiles, seedFromString, type TrainingProfile } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';

/** Co ile przesunięć na profilach przykładowych zapisujemy naukę i sprawdzamy, czy są nowe prawdziwe osoby. */
const PRACTICE_FLUSH = 5;
const PRACTICE_BATCH = 10;
/** Paski postępu pod pigułką: osoby liczone piątkami. */
const SEGMENTS = 5;

/**
 * 5. Odkrywaj – karta osoby z procentem iskry. Gdy prawdziwe osoby się skończą, Nexo dalej podsuwa
 * profile przykładowe, żeby bez przerwy uczyć się Twojego gustu; nowe prawdziwe osoby wracają na początek.
 */
export default function Discover() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [seen, setSeen] = useState(0);
  const [practice, setPractice] = useState<TrainingProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const trained = useRef<Set<string> | null>(null);
  const pending = useRef<{ profileId: string; liked: boolean }[]>([]);
  const practiceRound = useRef(0);
  const [history, setHistory] = useState<TrainingProfile[]>([]);
  const [practiceSeen, setPracticeSeen] = useState(0);
  const insets = useSafeAreaInsets();

  const loadPractice = useCallback(async () => {
    if (!trained.current) trained.current = new Set(await api.getTrainedIds().catch(() => []));
    practiceRound.current += 1;
    setPractice(nextPracticeProfiles(me?.seeking ?? [], trained.current, PRACTICE_BATCH, seedFromString(`${me?.id ?? 'x'}:p${practiceRound.current}`)));
  }, [me?.id, me?.seeking]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const next = await api.getDiscover();
      setCards(next);
      setSeen(0);
      if (next.length === 0) await loadPractice();
    } catch (e) {
      setError(toNexoError(e).message);
      setCards([]);
      await loadPractice();
    }
  }, [loadPractice]);

  const flushPractice = useCallback(async () => {
    const batch = pending.current;
    if (batch.length === 0) return;
    pending.current = [];
    try {
      await api.saveTraining(batch);
      void refresh();
    } catch {
      pending.current = [...batch, ...pending.current];
    }
  }, [refresh]);

  // Komunikat o iskrze znika sam po chwili.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    void load();
    return () => void flushPractice();
  }, [load, flushPractice]);

  const card = cards?.[seen];
  const total = cards?.length ?? 0;
  const practiceCard = !card && cards !== null ? practice[0] : undefined;

  const decide = async (dir: SwipeDirection) => {
    if (!card) return;
    setSeen((n) => n + 1);
    try {
      const { matchId } = await api.decide(card.id, dir === 'right' ? 'approve' : 'reject');
      if (matchId) setToast(`Iskra! ${card.name} też Cię wybiera. Zajrzyj do rozmów.`);
      void refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    }
    if (seen + 1 >= total) await loadPractice();
  };

  const practiceSwipe = async (dir: SwipeDirection) => {
    if (!practiceCard) return;
    trained.current?.add(practiceCard.id);
    pending.current = [...pending.current.filter((x) => x.profileId !== practiceCard.id), { profileId: practiceCard.id, liked: dir === 'right' }];
    setHistory((h) => [practiceCard, ...h].slice(0, 20));
    setPracticeSeen((n) => n + 1);
    const rest = practice.slice(1);
    setPractice(rest);
    if (pending.current.length >= PRACTICE_FLUSH) {
      await flushPractice();
      // Może w międzyczasie pojawił się ktoś prawdziwy – wtedy wraca na początek.
      const fresh = await api.getDiscover().catch(() => []);
      if (fresh.length > 0) {
        setCards(fresh);
        setSeen(0);
        return;
      }
    }
    if (rest.length === 0) await loadPractice();
  };

  // Cofnięcie ostatniego przesunięcia na profilu przykładowym (kolejna decyzja nadpisze poprzednią).
  const undo = () => {
    const [last, ...older] = history;
    if (!last) return;
    pending.current = pending.current.filter((x) => x.profileId !== last.id);
    setHistory(older);
    setPracticeSeen((n) => Math.max(0, n - 1));
    setPractice((p) => [last, ...p]);
  };

  // Układ pełnoekranowy: zdjęcie od góry do dołu, na nim przyciski i przezroczysty pasek zakładek.
  const barSpace = tabBarSpace(insets.bottom);
  const actionsBottom = barSpace + space.xs;
  const infoBottom = actionsBottom + ACTION_BAR_HEIGHT + space.md;
  const cardProps = { fullBleed: true, contentBottom: infoBottom, cornerBottom: actionsBottom - space.xs };

  const renderReal = (c: Card, top: boolean) => (
    <SwipeCard
      {...cardProps}
      photoUrl={c.photoUrl}
      hue={c.hue}
      seed={c.id}
      name={c.name}
      age={c.age}
      eyebrow={[c.city, c.age, `${c.score}% iskry`].filter(Boolean).join(' · ')}
      subtitle={c.bio || undefined}
      leftLabel="Pomiń"
      rightLabel="Iskra"
      onSwipe={top ? decide : () => undefined}
      onPress={top ? () => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } }) : undefined}
      pressLabel="Zobacz podobieństwo"
    />
  );
  const renderPractice = (p: TrainingProfile, top: boolean) => (
    <SwipeCard
      {...cardProps}
      photoUrl={null}
      hue={p.hue}
      seed={p.id}
      name={p.name}
      age={p.age}
      eyebrow={`${p.city} · ${p.age}`}
      subtitle={p.bio}
      leftLabel="Nie mój typ"
      rightLabel="Mój typ"
      onSwipe={top ? practiceSwipe : () => undefined}
    />
  );
  // Bieżąca karta i następna pod nią.
  const nextReal = card ? cards?.[seen + 1] : undefined;
  const nextPractice = card ? (nextReal ? undefined : practice[0]) : practice[1];
  type Layer = { id: string; top: boolean; real?: Card; practice?: TrainingProfile };
  const layers: Layer[] = [
    ...(card ? [{ id: card.id, top: true, real: card }] : practiceCard ? [{ id: practiceCard.id, top: true, practice: practiceCard }] : []),
    ...(nextReal ? [{ id: nextReal.id, top: false, real: nextReal }] : nextPractice ? [{ id: nextPractice.id, top: false, practice: nextPractice }] : []),
  ];

  return (
    <Screen header="Odkrywaj" bleed>
      {cards === null || (!card && !practiceCard) ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 200 }} />
      ) : (
        // Pod bieżącą kartą leży już następna (z wczytanym zdjęciem), więc po wyborze pojawia się od razu –
        // bez pustej klatki z samym tłem.
        // Następna rysowana najpierw (pod spodem), bieżąca na wierzchu; przyciski są rysowane dalej, więc zostają nad kartami.
        [...layers].reverse().map((l) => (
          <View
            key={l.id}
            style={StyleSheet.absoluteFill}
            pointerEvents={l.top ? 'auto' : 'none'}
            importantForAccessibility={l.top ? 'auto' : 'no-hide-descendants'}
            accessibilityElementsHidden={!l.top}
          >
            {l.real ? renderReal(l.real, l.top) : l.practice ? renderPractice(l.practice, l.top) : null}
          </View>
        ))
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
        {card ? (
          <ActionBar onNo={() => decide('left')} onYes={() => decide('right')} />
        ) : practiceCard ? (
          <ActionBar noLabel="Nie mój typ" yesLabel="Mój typ" onNo={() => practiceSwipe('left')} onYes={() => practiceSwipe('right')} onUndo={history.length ? undo : undefined} />
        ) : null}
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm, gap: space.sm }}>
        {card || practiceCard ? <Segments count={SEGMENTS} index={(card ? seen : practiceSeen) % SEGMENTS} /> : null}
        {toast ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.accent, padding: space.md, borderRadius: radius.md }}>
            <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }} onPress={() => router.push('/sparks')}>{toast}</T>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>
        {practiceCard ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Sprawdź, czy są nowe prawdziwe osoby" onPress={load} hitSlop={8} style={{ alignSelf: 'flex-end' }}>
            <CardChip label="Nowe osoby? ↻" />
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}
