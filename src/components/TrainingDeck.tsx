import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { api, toNexoError } from '../lib/api';
import { describeType, nextPracticeProfiles, seedFromString, toVector, TRAINING_ROUND_SIZE, type TrainingProfile } from '../lib/matching';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { Button } from './Button';
import { ActionBar } from './ActionBar';
import { CardChip } from './CardChip';
import { ProgressRow } from './bits';
import { SwipeCard, type SwipeDirection } from './SwipeCard';
import { T } from './Text';
import { ErrorText } from './ui';

export function subtitleOf(p: TrainingProfile): string {
  const trait = describeType({ target: toVector(p.answers), likedTags: [] }, 1)[0];
  return [p.city, trait?.toLowerCase()].filter(Boolean).join(' · ');
}

/**
 * Runda treningu: 15 przesunięć na FIKCYJNYCH profilach przykładowych.
 * W prawo / prawy róg – mój typ, w lewo / lewy róg – nie mój typ.
 */
export function TrainingDeck({ round, onDone }: { round: number; onDone: (confidence: number) => Promise<void> | void }) {
  const { me } = useSession();
  const [trained, setTrained] = useState<Set<string> | null>(null);
  const [swipes, setSwipes] = useState<{ profileId: string; liked: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getTrainedIds().then((ids) => setTrained(new Set(ids))).catch(() => setTrained(new Set()));
  }, []);

  const deck = useMemo(
    () => (trained ? nextPracticeProfiles(me?.seeking ?? [], trained, TRAINING_ROUND_SIZE, seedFromString(`${me?.id ?? 'x'}:${round}`)) : []),
    [trained, me?.id, me?.seeking, round],
  );
  const total = deck.length;
  const current = deck[swipes.length];

  const finish = async (all: { profileId: string; liked: boolean }[]) => {
    setBusy(true);
    setError(null);
    try {
      const { confidence } = await api.saveTraining(all);
      await onDone(confidence);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onSwipe = (dir: SwipeDirection) => {
    if (!current || busy) return;
    const next = [...swipes, { profileId: current.id, liked: dir === 'right' }];
    setSwipes(next);
    if (next.length === total) void finish(next);
  };

  if (trained && total === 0) {
    return (
      <View style={{ gap: space.md, marginTop: space.xxl }}>
        <T variant="heading">Wszystkie profile przykładowe za Tobą.</T>
        <T variant="muted">Teraz Nexo uczy się z Twoich decyzji w Odkrywaj i Oczekujących.</T>
      </View>
    );
  }

  return (
    <>
      <ProgressRow value={total ? swipes.length / total : 0} label={`Osoba ${Math.min(swipes.length + 1, total || 1)} z ${total || TRAINING_ROUND_SIZE} · nauka`} />
      <View style={{ flex: 1, minHeight: 380 }}>
        {current ? (
          <SwipeCard
            key={current.id}
            photoUrl={null}
            hue={current.hue}
            seed={current.id}
            name={current.name}
            age={current.age}
            subtitle={subtitleOf(current)}
            onSwipe={onSwipe}
          >
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 4 }}>
              <CardChip label="Profil przykładowy" />
              <CardChip label={`Twój typ · krok ${round}`} accent />
            </View>
          </SwipeCard>
        ) : (
          <T variant="muted" style={{ marginTop: space.xxl, textAlign: 'center' }}>{busy ? 'Uczymy się Twojego typu…' : ''}</T>
        )}
      </View>
      {current ? <ActionBar onNo={() => onSwipe('left')} onYes={() => onSwipe('right')} /> : null}
      <ErrorText>{error}</ErrorText>
      {error ? <Button title="Spróbuj ponownie" onPress={() => finish(swipes)} loading={busy} /> : null}
    </>
  );
}
