import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TAB_BAR_SPACE } from '../../components/FloatingTabBar';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { TEMPO_LABELS } from '../../content/copy';
import { api, toNexoError, type Spark } from '../../lib/api';
import { colors, radius, space } from '../../theme/tokens';

function stateLabel(s: Spark): string {
  if (s.status === 'active') return `Rozmowa · tempo: ${s.rules ? TEMPO_LABELS[s.rules.tempo].title.toLowerCase() : '—'}`;
  return s.myRulesSet ? 'Czekamy, aż druga osoba ustali zasady' : 'Ustal zasady rozmowy';
}

/** Lista Iskier – par po obopólnym zatwierdzeniu. */
export default function Sparks() {
  const router = useRouter();
  const [sparks, setSparks] = useState<Spark[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.listSparks().then(setSparks).catch((e) => setError(toNexoError(e).message));
    }, []),
  );

  return (
    <Screen style={{ paddingTop: 72 }} bottomInset={TAB_BAR_SPACE}>
      <T variant="title" accessibilityRole="header">Iskry</T>
      <T variant="muted">Rozmowa zaczyna się dopiero, gdy obie osoby się zatwierdzą i ustalą wspólne zasady.</T>
      <ErrorText>{error}</ErrorText>
      {sparks.length === 0 ? (
        <GlassCard><T variant="muted">Jeszcze nie ma Iskier. Zatwierdzaj osoby w Odkrywaj i Oczekujących.</T></GlassCard>
      ) : (
        sparks.map((s) => (
          <Pressable
            key={s.matchId}
            accessibilityRole="button"
            accessibilityLabel={`${s.name}. ${stateLabel(s)}`}
            onPress={() => router.push({ pathname: s.status === 'active' ? '/spark/[matchId]/chat' : '/spark/[matchId]/rules', params: { matchId: s.matchId } })}
          >
            <GlassCard>
              <Row>
                <Portrait uri={s.photoUrl} hue={s.hue} style={{ width: 56, height: 56, borderRadius: radius.pill }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading">{s.name}</T>
                  <T variant="small" style={{ color: s.status === 'active' ? colors.success : colors.accent2 }}>{stateLabel(s)}</T>
                </View>
                {s.score !== null ? <T style={{ color: colors.accent }}>{s.score}%</T> : null}
                <T style={{ color: colors.textMuted }}>›</T>
              </Row>
            </GlassCard>
          </Pressable>
        ))
      )}
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
