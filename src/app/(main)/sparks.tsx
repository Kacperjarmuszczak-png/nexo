import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { TEMPO_LABELS, messagesLabel } from '../../content/copy';
import { api, toNexoError, type Spark } from '../../lib/api';
import { colors, font, radius, space } from '../../theme/tokens';

function stateLabel(s: Spark, count?: number): string {
  if (s.status === 'active') return `${count !== undefined ? `${messagesLabel(count)} · ` : ''}tempo: ${s.rules ? TEMPO_LABELS[s.rules.tempo].title.toLowerCase() : '—'}`;
  return s.myRulesSet ? 'Czekamy na zasady drugiej osoby' : 'Ustalcie zasady rozmowy';
}

/** Czaty – pary po obopólnym zatwierdzeniu (iskry) i rozmowy. */
export default function Sparks() {
  const router = useRouter();
  const [sparks, setSparks] = useState<Spark[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Liczba wymienionych wiadomości w każdej rozmowie.
  const [counts, setCounts] = useState<Record<string, number>>({});

  useFocusEffect(
    useCallback(() => {
      api.listSparks()
        .then(async (list) => {
          setSparks(list);
          const entries = await Promise.all(list.filter((s) => s.status === 'active').map(async (s) => [s.matchId, (await api.listMessages(s.matchId)).length] as const));
          setCounts(Object.fromEntries(entries));
        })
        .catch((e) => setError(toNexoError(e).message));
    }, []),
  );

  return (
    <Screen header="Czaty" tabBar>
      <Eyebrow>Obopólnie zatwierdzone</Eyebrow>
      <ErrorText>{error}</ErrorText>
      {sparks && sparks.length === 0 ? (
        <GlassCard><T variant="muted">Jeszcze nie ma iskier. Zatwierdzaj osoby w Odkrywaj i Oczekujących – rozmowa zacznie się, gdy obie strony się zgodzą.</T></GlassCard>
      ) : null}
      {(sparks ?? []).map((s) => (
        <Pressable
          key={s.matchId}
          accessibilityRole="button"
          accessibilityLabel={`${s.name}. ${stateLabel(s, counts[s.matchId])}`}
          onPress={() => router.push({ pathname: '/spark/[matchId]', params: { matchId: s.matchId } })}
        >
          <GlassCard padded={false} style={{ padding: space.md }}>
            <Row>
              <Portrait uri={s.photoUrl} hue={s.hue} seed={s.otherId} style={{ width: 58, height: 58, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: font.bold, fontSize: 19 }}>{s.name}</T>
                <T variant="small" style={{ color: s.status === 'active' ? colors.textMuted : colors.accent }}>{stateLabel(s, counts[s.matchId])}</T>
              </View>
              {s.score !== null ? <T style={{ color: colors.accent, fontFamily: font.bold }}>{s.score}%</T> : null}
              <Icon name="chevron-right" size={20} color={colors.textMuted} />
            </Row>
          </GlassCard>
        </Pressable>
      ))}
    </Screen>
  );
}
