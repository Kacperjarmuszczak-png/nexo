import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { T } from '../../components/Text';
import { TrainingDeck } from '../../components/TrainingDeck';
import { Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, space } from '../../theme/tokens';

/** 4. Trening – pierwsza runda przy rejestracji. */
export default function Training() {
  const router = useRouter();
  const { refresh } = useSession();
  const [done, setDone] = useState<number | null>(null);

  if (done !== null) {
    return (
      <Screen header="Trening" footer={<Button title="Odkrywaj" onPress={async () => { await refresh(); router.replace('/discover'); }} />} style={{ flexGrow: 1, justifyContent: 'center' }}>
        <Eyebrow>Gotowe</Eyebrow>
        <T style={{ fontFamily: font.bold, fontSize: 40, lineHeight: 46, color: colors.text }}>
          Nexo zna Twój typ w <T style={{ fontFamily: font.bold, fontSize: 40, lineHeight: 46, color: colors.accent }}>{done}%</T>.
        </T>
        <T variant="muted">Teraz szukamy w tle. Każda Twoja decyzja uczy Nexo dalej.</T>
      </Screen>
    );
  }

  return (
    <Screen header="Trening" scroll={false} style={{ paddingHorizontal: space.sm, gap: space.sm }}>
      <TrainingDeck
        round={1}
        onDone={async (confidence) => {
          await api.completeOnboarding();
          setDone(Math.round(confidence * 100));
        }}
      />
    </Screen>
  );
}
