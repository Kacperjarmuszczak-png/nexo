import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, toNexoError } from '../lib/api';
import { nextPracticeProfiles, seedFromString, TRAINING_ROUND_SIZE } from '../lib/matching';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { Button } from './Button';
import { ACTION_BAR_HEIGHT, ActionBar } from './ActionBar';
import { bottomOffset, tabBarSpace } from './TabBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgressRow } from './bits';
import { SwipeCard, type SwipeDirection } from './SwipeCard';
import { T } from './Text';
import { ErrorText, headerSpace } from './ui';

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
        // Następna osoba leży już pod bieżącą (zdjęcie wczytane) – po wyborze pojawia się od razu.
        // Następna rysowana najpierw (pod spodem), bieżąca na wierzchu.
        [deck[swipes.length + 1], current].filter(Boolean).map((p) => { const i = p === current ? 0 : 1; return (
          <View
            key={p.id}
            style={StyleSheet.absoluteFill}
            pointerEvents={i === 0 ? 'auto' : 'none'}
            importantForAccessibility={i === 0 ? 'auto' : 'no-hide-descendants'}
            accessibilityElementsHidden={i !== 0}
          >
            <SwipeCard
              fullBleed
              contentBottom={actionsBottom + ACTION_BAR_HEIGHT + space.md}
              cornerBottom={actionsBottom - space.xs}
              segmentsTop={headerSpace(insets.top) + 32}
              photoUrl={null}
              hue={p.hue}
              seed={p.id}
              name={p.name}
              age={p.age}
              eyebrow={`${p.city} · ${p.age}`}
              subtitle={p.bio}
              leftLabel="Nie mój typ"
              rightLabel="Mój typ"
              onSwipe={i === 0 ? onSwipe : () => undefined}
            />
          </View>
        ); })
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
          <ActionBar noLabel="Nie mój typ" yesLabel="Mój typ" onNo={() => onSwipe('left')} onYes={() => onSwipe('right')} />
        </View>
      ) : null}
    </>
  );
}
