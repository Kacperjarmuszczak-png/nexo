import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
import { CardChip } from '../../components/CardChip';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { subtitleOf } from '../../components/TrainingDeck';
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

  useEffect(() => {
    void load();
    return () => void flushPractice();
  }, [load, flushPractice]);

  const card = cards?.[seen];
  const total = cards?.length ?? 0;
  const practiceCard = !card && cards !== null ? practice[0] : undefined;
  const pct = Math.round((me?.confidence ?? 0) * 100);

  const decide = async (dir: SwipeDirection) => {
    if (!card) return;
    setSeen((n) => n + 1);
    try {
      const { matchId } = await api.decide(card.id, dir === 'right' ? 'approve' : 'reject');
      if (matchId) setToast(`To iskra z ${card.name}! Zajrzyj do rozmów.`);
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
    setPractice((p) => [last, ...p]);
  };

  // Układ pełnoekranowy: zdjęcie od góry do dołu, na nim przyciski i przezroczysty pasek zakładek.
  const barSpace = tabBarSpace(insets.bottom);
  const actionsBottom = barSpace + space.xs;
  const infoBottom = actionsBottom + ACTION_BAR_HEIGHT + space.md;
  const cardProps = { fullBleed: true, contentBottom: infoBottom, cornerBottom: actionsBottom - space.xs };

  return (
    <Screen header="Odkrywaj" bleed>
      {cards === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 200 }} />
      ) : card ? (
        <SwipeCard
          key={card.id}
          {...cardProps}
          photoUrl={card.photoUrl}
          hue={card.hue}
          seed={card.id}
          name={card.name}
          age={card.age}
          subtitle={[card.city, card.bio].filter(Boolean).join(' · ') || undefined}
          leftLabel="Nie teraz"
          rightLabel="Zatwierdź"
          onSwipe={decide}
          onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: card.id } })}
          pressLabel="Zobacz podobieństwo"
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>
            <CardChip label={`${card.score}% iskry`} accent />
            {card.sharedTags.slice(0, 2).map((t) => <CardChip key={t} label={t} />)}
          </View>
        </SwipeCard>
      ) : practiceCard ? (
        <SwipeCard
          key={practiceCard.id}
          {...cardProps}
          photoUrl={null}
          hue={practiceCard.hue}
          seed={practiceCard.id}
          name={practiceCard.name}
          age={practiceCard.age}
          subtitle={subtitleOf(practiceCard)}
          onSwipe={practiceSwipe}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>
            <CardChip label="Profil przykładowy" />
            <CardChip label={`Nexo zna Twój typ w ${pct}%`} accent />
          </View>
        </SwipeCard>
      ) : (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 200 }} />
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
        {card ? (
          <ActionBar
            noLabel="Nie teraz"
            yesLabel="Zatwierdź"
            onNo={() => decide('left')}
            onYes={() => decide('right')}
            onInfo={() => router.push({ pathname: '/similarity/[userId]', params: { userId: card.id } })}
          />
        ) : practiceCard ? (
          <ActionBar onNo={() => practiceSwipe('left')} onYes={() => practiceSwipe('right')} onUndo={history.length ? undo : undefined} />
        ) : null}
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm, gap: space.sm }}>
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
