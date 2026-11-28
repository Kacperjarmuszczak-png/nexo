import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { SwipeCard, type SwipeDirection } from '../../components/SwipeCard';
import { T } from '../../components/Text';
import { ErrorText, ProgressCounter, Row, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { TRAINING_ROUND_SIZE, pickTrainingSet, seedFromString } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { space } from '../../theme/tokens';

/** 4. Trening – 15 przesunięć na fikcyjnych profilach. */
export default function Training() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const deck = useMemo(() => pickTrainingSet(me?.seeking ?? [], seedFromString(me?.id ?? 'x')), [me?.id, me?.seeking]);
  const [swipes, setSwipes] = useState<{ profileId: string; liked: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const current = deck[swipes.length];

  const finish = async (all: { profileId: string; liked: boolean }[]) => {
    setBusy(true);
    setError(null);
    try {
      const { confidence } = await api.saveTraining(all);
      await api.completeOnboarding();
      setDone(Math.round(confidence * 100));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onSwipe = (dir: SwipeDirection) => {
    if (!current) return;
    const next = [...swipes, { profileId: current.id, liked: dir === 'right' }];
    setSwipes(next);
    if (next.length === Math.min(TRAINING_ROUND_SIZE, deck.length)) void finish(next);
  };

  if (done !== null) {
    return (
      <Screen style={{ flexGrow: 1, justifyContent: 'center' }}>
        <T variant="title" accessibilityRole="header">Gotowe!</T>
        <T variant="muted">Nexo zna już Twój typ w {done}%. Każda kolejna decyzja w Odkrywaj i Oczekujących uczy algorytm dalej.</T>
        <Button title="Odkrywaj" onPress={async () => { await refresh(); router.replace('/discover'); }} />
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <T variant="label">Krok 5 z 5 · Trening</T>
      <ProgressCounter current={swipes.length} total={Math.min(TRAINING_ROUND_SIZE, deck.length)} label="Przesunięcia" />
      <T variant="small">To profile przykładowe – postacie fikcyjne. W prawo: mój typ. W lewo: nie mój typ.</T>
      <View style={{ flex: 1, minHeight: 360 }}>
        {current ? (
          <SwipeCard
            key={current.id}
            photoUrl={null}
            hue={current.hue}
            title={`${current.name}, ${current.age}`}
            subtitle={current.bio}
            badge="profil przykładowy"
            onSwipe={onSwipe}
          >
            <T variant="small" style={{ color: '#FFF4F7' }}>{current.tags.join(' · ')}</T>
          </SwipeCard>
        ) : (
          <T variant="muted">{busy ? 'Uczymy się Twojego typu…' : ''}</T>
        )}
      </View>
      <ErrorText>{error}</ErrorText>
      {error ? <Button title="Spróbuj ponownie" onPress={() => finish(swipes)} loading={busy} /> : null}
      <Row style={{ gap: space.md }}>
        <Button title="✕ Nie mój typ" variant="danger" style={{ flex: 1 }} disabled={!current || busy} onPress={() => onSwipe('left')} />
        <Button title="Mój typ ✓" style={{ flex: 1 }} disabled={!current || busy} onPress={() => onSwipe('right')} />
      </Row>
    </Screen>
  );
}
