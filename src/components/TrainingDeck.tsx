import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { api, toNexoError } from '../lib/api';
import { describeType, nextPracticeProfiles, seedFromString, toVector, TRAINING_ROUND_SIZE, type TrainingProfile } from '../lib/matching';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { Button } from './Button';
import { ACTION_BAR_HEIGHT, ActionBar } from './ActionBar';
import { bottomOffset, tabBarSpace } from './TabBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardChip } from './CardChip';
import { ProgressRow } from './bits';
import { SwipeCard, type SwipeDirection } from './SwipeCard';
import { T } from './Text';
import { ErrorText, headerSpace } from './ui';

export function subtitleOf(p: TrainingProfile): string {
  const trait = describeType({ target: toVector(p.answers), likedTags: [] }, 1)[0];
  return [p.city, trait?.toLowerCase()].filter(Boolean).join(' · ');
}

/**
 * Runda treningu: 15 przesunięć na FIKCYJNYCH profilach przykładowych.
 * W prawo / prawy róg – mój typ, w lewo / lewy róg – nie mój typ.
 */
export function TrainingDeck({ round, onDone, withTabBar = false }: { round: number; onDone: (confidence: number) => Promise<void> | void; withTabBar?: boolean }) {
  const { me } = useSession();
  const insets = useSafeAreaInsets();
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

  const barSpace = withTabBar ? tabBarSpace(insets.bottom) : bottomOffset(insets.bottom);
  const actionsBottom = barSpace + space.xs;

  if (trained && total === 0) {
    return (
      <View style={{ gap: space.md, marginTop: headerSpace(insets.top) + space.xl, paddingHorizontal: space.lg }}>
        <T variant="heading">Wszystkie profile przykładowe za Tobą.</T>
        <T variant="muted">Teraz Nexo uczy się z Twoich decyzji w Odkrywaj i Oczekujących.</T>
      </View>
    );
  }

  return (
    <>
      {current ? (
        <SwipeCard
          key={current.id}
          fullBleed
          contentBottom={actionsBottom + ACTION_BAR_HEIGHT + space.md}
          cornerBottom={actionsBottom - space.xs}
          photoUrl={null}
          hue={current.hue}
          seed={current.id}
          name={current.name}
          age={current.age}
          subtitle={subtitleOf(current)}
          onSwipe={onSwipe}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 }}>
            <CardChip label="Profil przykładowy" />
            <CardChip label={`Twój typ · krok ${round}`} accent />
          </View>
        </SwipeCard>
      ) : (
        <T variant="muted" style={{ marginTop: 240, textAlign: 'center' }}>{busy ? 'Uczymy się Twojego typu…' : ''}</T>
      )}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm, gap: space.sm }}>
        <ProgressRow value={total ? swipes.length / total : 0} label={`Osoba ${Math.min(swipes.length + 1, total || 1)} z ${total || TRAINING_ROUND_SIZE} · nauka`} />
        <ErrorText>{error}</ErrorText>
        {error ? <Button title="Spróbuj ponownie" onPress={() => finish(swipes)} loading={busy} /> : null}
      </View>
      {current ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: actionsBottom }}>
          <ActionBar onNo={() => onSwipe('left')} onYes={() => onSwipe('right')} />
        </View>
      ) : null}
    </>
  );
}
