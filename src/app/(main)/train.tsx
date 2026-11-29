import { useState } from 'react';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { T } from '../../components/Text';
import { TrainingDeck } from '../../components/TrainingDeck';
import { Screen } from '../../components/ui';
import { TRAINING_ROUND_SIZE } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { space } from '../../theme/tokens';

/** Kolejne rundy treningu z menu („Ucz Nexo swojego typu”). */
export default function Train() {
  const { me, refresh } = useSession();
  const [done, setDone] = useState<number | null>(null);
  const [round, setRound] = useState(Math.floor((me?.trainingCount ?? 0) / TRAINING_ROUND_SIZE) + 1);

  if (done !== null) {
    return (
      <Screen header="Trening" tabBar footer={<Button title="Jeszcze jedna runda" variant="secondary" onPress={() => { setDone(null); setRound((r) => r + 1); }} />}>
        <Eyebrow>Runda zapisana</Eyebrow>
        <T variant="title">Nexo zna Twój typ w {done}%.</T>
      </Screen>
    );
  }
  return (
    <Screen header="Trening" scroll={false} tabBar style={{ paddingHorizontal: space.sm, gap: space.sm }}>
      <TrainingDeck key={round} round={round} onDone={async (c) => { await refresh(); setDone(Math.round(c * 100)); }} />
    </Screen>
  );
}
