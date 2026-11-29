import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, ScoreBar, Screen } from '../../components/ui';
import { api, toNexoError, type Card, type Spark } from '../../lib/api';
import { colors, font, space } from '../../theme/tokens';

const LABELS = { tempo: 'Tempo', humor: 'Humor', rozmowa: 'Rozmowa', granice: 'Granice' } as const;

/** 7. Podobieństwo – wynik w procentach (tempo, humor, rozmowa, granice) i wspólne tagi. */
export default function Similarity() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [spark, setSpark] = useState<Spark | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    api.getCard(userId).then(setCard).catch(() => setCard(null));
    api.listSparks().then((all) => setSpark(all.find((s) => s.otherId === userId) ?? null)).catch(() => undefined);
  }, [userId]);

  const approve = async () => {
    setError(null);
    try {
      const { matchId } = await api.decide(userId, 'approve');
      if (matchId) router.replace({ pathname: '/spark/[matchId]', params: { matchId } });
      else setApproved(true);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const footer = spark ? (
    <Button title="Napisz wiadomość" onPress={() => router.push({ pathname: '/spark/[matchId]', params: { matchId: spark.matchId } })} />
  ) : card && !approved ? (
    <><ErrorText>{error}</ErrorText><Button title="Zatwierdź" onPress={approve} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>
  ) : (
    <Button title="Wróć" variant="secondary" onPress={() => router.back()} />
  );

  return (
    <Screen header="Podobieństwo" footer={footer}>
      {card === undefined ? <T variant="muted">Ładowanie…</T> : null}
      {card === null ? <T variant="heading">Ta osoba nie jest już dostępna.</T> : null}
      {card ? (
        <>
          <GlassCard style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.xl }}>
            <T style={{ fontFamily: font.bold, fontSize: 84, lineHeight: 96, letterSpacing: -3, color: colors.text }} accessibilityLabel={`Iskra ${card.score} procent`}>{card.score}%</T>
            <T variant="muted">Ty i {card.name} · podobne odpowiedzi</T>
          </GlassCard>
          <GlassCard style={{ gap: space.lg }}>
            {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
              <ScoreBar key={k} label={LABELS[k]} value={card.breakdown[k]} />
            ))}
          </GlassCard>
          {card.sharedTags.length ? (
            <>
              <Eyebrow>Wspólne</Eyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {card.sharedTags.map((t) => <Chip key={t} label={t} selected small />)}
              </View>
            </>
          ) : null}
          {card.looksMatched?.length ? (
            <>
              <Eyebrow>Pasuje do Twojego gustu</Eyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {card.looksMatched.map((t) => <Chip key={t} label={t} selected small />)}
              </View>
            </>
          ) : null}
          {approved ? <T style={{ color: colors.accent }}>Zatwierdzone. Iskra pojawi się, gdy {card.name} też zatwierdzi.</T> : null}
          <T variant="small">Iskra liczy dopasowanie w obie strony: jak bardzo pasujecie do tego, czego szuka każde z Was.</T>
        </>
      ) : null}
    </Screen>
  );
}
