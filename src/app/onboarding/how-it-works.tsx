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
  const big = { fontFamily: font.bold, fontSize: 36, lineHeight: 42, letterSpacing: -0.8 } as const;
  return (
    <Screen header="Jak to działa" footer={<Button title="Zacznij naukę" onPress={next} loading={busy} />}>
      <T accessibilityRole="header" style={[big, { color: colors.text }]}>
        Szukamy za Was. <T style={[big, { color: colors.accent }]}>Wy zatwierdzacie.</T>
      </T>
      {HOW_IT_WORKS.map((s, i) => (
        <GlassCard key={s.title} style={{ paddingVertical: space.lg }}>
          <Row style={{ gap: space.lg }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: colors.textOnAccent, fontFamily: font.bold, fontSize: 18 }}>{i + 1}</T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontFamily: font.bold, fontSize: 18 }}>{s.title}</T>
              <T variant="muted">{s.body}</T>
            </View>
          </Row>
        </GlassCard>
      ))}
      <T variant="small">Nexo nikogo nie ocenia. „Nie mój typ” znaczy tylko, że szukasz kogoś innego – druga osoba nigdy się o tym nie dowie.</T>
    </Screen>
  );
}
