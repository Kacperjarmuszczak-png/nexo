import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACTION_BAR_HEIGHT, ActionBar } from '../../components/ActionBar';
import { Button } from '../../components/Button';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { tabBarSpace } from '../../components/TabBar';
import { T } from '../../components/Text';
import { ErrorText, Screen, headerSpace } from '../../components/ui';
import { api, toNexoError, type Card } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';

/**
 * 5. Odkrywaj – karta osoby z procentem iskry. Decyzja przyciskami „Pomiń” / „Iskra”.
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

  const decide = async (dir: SwipeDirection) => {
    if (!card) return;
    const last = seen + 1 >= (cards?.length ?? 0);
    // Przy ostatniej karcie nie pokazujemy pustego ekranu – od razu pobieramy kolejne propozycje
    // (osoba może wrócić, np. jedyny profil przykładowy). Licznik rund odświeża kartę (od 1. zdjęcia).
    if (!last) setSeen((n) => n + 1);
    try {
      const { matchId } = await api.decide(card.id, dir === 'right' ? 'approve' : 'reject');
      if (matchId) setToast(`Iskra! ${card.name} też Cię wybiera. Zajrzyj do rozmów.`);
      void refresh();
    } catch (e) {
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
              {renderCard(c, top)}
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

      {card ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
          <ActionBar onNo={() => decide('left')} onYes={() => decide('right')} />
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

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
});
