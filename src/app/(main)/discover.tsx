import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Eyebrow, ProgressRow, SparkBar } from '../../components/bits';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { subtitleOf } from '../../components/TrainingDeck';
import { ErrorText, Screen } from '../../components/ui';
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
    pending.current.push({ profileId: practiceCard.id, liked: dir === 'right' });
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

  return (
    <Screen header="Odkrywaj" scroll={false} tabBar>
      {card ? (
        <ProgressRow value={(seen + 1) / total} label={`Karta ${seen + 1} z ${total} · nowe`} />
      ) : (
        <ProgressRow value={pct / 100} label={`Nexo zna Twój typ w ${pct}%`} />
      )}
      <Eyebrow
        right={practiceCard ? (
          <Pressable accessibilityRole="button" onPress={load} hitSlop={12}>
            <T variant="small" style={{ color: colors.textMuted }}>Nowe osoby? ↻</T>
          </Pressable>
        ) : undefined}
      >
        {practiceCard ? 'Ucz Nexo dalej · profil przykładowy' : 'Nexo · propozycje dla Ciebie'}
      </Eyebrow>
      {toast ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.accent, padding: space.md, borderRadius: radius.md }}>
          <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }} onPress={() => router.push('/sparks')}>{toast}</T>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <View style={{ flex: 1, minHeight: 360 }}>
        {cards === null ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
        ) : card ? (
          <SwipeCard
            key={card.id}
            photoUrl={card.photoUrl}
            hue={card.hue}
            title={`${card.name}, ${card.age}`}
            subtitle={card.city ?? undefined}
            leftLabel="Nie teraz"
            rightLabel="Zatwierdź"
            onSwipe={decide}
            onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: card.id } })}
            pressLabel="Zobacz podobieństwo"
          >
            <SparkBar score={card.score} />
          </SwipeCard>
        ) : practiceCard ? (
          <SwipeCard
            key={practiceCard.id}
            photoUrl={null}
            hue={practiceCard.hue}
            title={`${practiceCard.name}, ${practiceCard.age}`}
            subtitle={subtitleOf(practiceCard)}
            onSwipe={practiceSwipe}
          />
        ) : (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
        )}
      </View>
      {practiceCard ? (
        <T variant="small" style={{ textAlign: 'center' }}>Prawdziwe osoby się skończyły – ucz Nexo dalej. Nowe pojawią się tu same.</T>
      ) : null}
    </Screen>
  );
}
