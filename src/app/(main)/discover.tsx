import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button } from '../../components/Button';
import { TAB_BAR_SPACE } from '../../components/FloatingTabBar';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { api, toNexoError, type Card } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, space } from '../../theme/tokens';

/** 5. Odkrywaj – karta osoby z procentem iskry. */
export default function Discover() {
  const router = useRouter();
  const { refresh } = useSession();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCards(await api.getDiscover());
    } catch (e) {
      setError(toNexoError(e).message);
      setCards([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const card = cards?.[0];

  const decide = async (dir: SwipeDirection) => {
    if (!card) return;
    setCards((c) => c?.slice(1) ?? null);
    try {
      const { matchId } = await api.decide(card.id, dir === 'right' ? 'approve' : 'reject');
      if (matchId) setToast(`Iskra z ${card.name}! Ustalcie zasady rozmowy w zakładce Iskry.`);
      void refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  return (
    <Screen scroll={false} style={{ paddingTop: 64 }} bottomInset={TAB_BAR_SPACE}>
      {toast ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.accent2, padding: space.md, borderRadius: 16 }}>
          <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }} onPress={() => setToast(null)}>{toast}</T>
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <View style={{ flex: 1, minHeight: 340 }}>
        {cards === null ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
        ) : card ? (
          <SwipeCard
            key={card.id}
            photoUrl={card.photoUrl}
            hue={card.hue}
            title={`${card.name}, ${card.age}`}
            subtitle={card.bio ?? undefined}
            badge={`iskra ${card.score}%`}
            leftLabel="nie teraz"
            rightLabel="zatwierdź"
            onSwipe={decide}
          >
            {card.sharedTags.length ? <T variant="small" style={{ color: colors.text }}>Wspólne: {card.sharedTags.join(' · ')}</T> : null}
          </SwipeCard>
        ) : (
          <View style={{ gap: space.md, marginTop: 60 }}>
            <T variant="heading">Na razie to wszyscy</T>
            <T variant="muted">Nexo szuka w tle osób, które mają podobnie. Zajrzyj do Oczekujących – nowe propozycje pojawiają się raz dziennie.</T>
            <Button title="Odśwież" variant="secondary" onPress={load} />
          </View>
        )}
      </View>
      {card ? (
        <>
          <Button title={`Dlaczego ${card.score}%? Zobacz podobieństwo`} variant="ghost" onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: card.id } })} />
          <Row>
            <Button title="Nie teraz" variant="danger" style={{ flex: 1 }} onPress={() => decide('left')} />
            <Button title="Zatwierdź" style={{ flex: 1 }} onPress={() => decide('right')} />
          </Row>
        </>
      ) : null}
    </Screen>
  );
}
