import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Row, Screen } from '../../components/ui';
import { HOW_IT_WORKS } from '../../content/copy';
import { api } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, space } from '../../theme/tokens';

/** 3. Jak to działa – 3 kroki. */
export default function HowItWorks() {
  const router = useRouter();
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const next = async () => {
    setBusy(true);
    await api.markHowItWorksSeen();
    router.replace(routeFor(await refresh()));
  };
  return (
    <Screen>
      <T variant="label">Krok 4 z 5</T>
      <T variant="title" accessibilityRole="header">Jak to działa</T>
      {HOW_IT_WORKS.map((s, i) => (
        <GlassCard key={s.title}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: colors.textOnAccent, fontFamily: font.bold, fontSize: 18 }}>{i + 1}</T>
            </View>
            <View style={{ flex: 1, gap: space.xs }}>
              <T variant="heading">{s.title}</T>
              <T variant="muted">{s.body}</T>
            </View>
          </Row>
        </GlassCard>
      ))}
      <T variant="small">Nexo nikogo nie ocenia. „Nie mój typ” oznacza tylko, że szukasz czegoś innego – druga osoba nigdy się o tym nie dowie.</T>
      <Button title="Przejdź do treningu" onPress={next} loading={busy} />
    </Screen>
  );
}
