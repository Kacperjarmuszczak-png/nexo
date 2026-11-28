import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow, ProgressRow, SparkBar } from '../../components/bits';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { ErrorText, Screen } from '../../components/ui';
import { api, toNexoError, type Card } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';

/** 5. Odkrywaj – karta osoby z procentem iskry. */
export default function Discover() {
  const router = useRouter();
  const { refresh } = useSession();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [seen, setSeen] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCards(await api.getDiscover());
      setSeen(0);
    } catch (e) {
      setError(toNexoError(e).message);
      setCards([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const card = cards?.[seen];
  const total = cards?.length ?? 0;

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
  };

  return (
    <Screen header="Odkrywaj" scroll={false} tabBar>
      {total ? <ProgressRow value={(seen + (card ? 1 : 0)) / total} label={card ? `Karta ${seen + 1} z ${total} · nowe` : `${total} z ${total}`} /> : null}
      <Eyebrow>Nexo · propozycje dla Ciebie</Eyebrow>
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
        ) : (
          <View style={{ gap: space.md, marginTop: space.xxl }}>
            <T variant="heading">Na razie to wszyscy.</T>
            <T variant="muted">Nexo szuka na bieżąco. Gdy pojawi się ktoś, kto ma podobnie, zobaczysz go tutaj i w Oczekujących.</T>
            <Button title="Sprawdź jeszcze raz" variant="secondary" onPress={load} />
          </View>
        )}
      </View>
    </Screen>
  );
}
