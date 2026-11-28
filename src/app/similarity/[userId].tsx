import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Chip, Footer, Row, ScoreBar, Screen } from '../../components/ui';
import { api, type Card } from '../../lib/api';
import { colors, font, radius, space } from '../../theme/tokens';

const LABELS = { tempo: 'Tempo poznawania się', humor: 'Poczucie humoru', rozmowa: 'Styl rozmowy', granice: 'Granice' } as const;

/** 7. Podobieństwo – wynik w procentach i wspólne tagi. */
export default function Similarity() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const [card, setCard] = useState<Card | null | undefined>(undefined);

  useEffect(() => {
    api.getCard(userId).then(setCard).catch(() => setCard(null));
  }, [userId]);

  if (card === undefined) return <Screen><T variant="muted">Ładowanie…</T></Screen>;
  if (card === null) {
    return (
      <Screen>
        <T variant="heading">Ta osoba nie jest już dostępna.</T>
        <Button title="Wróć" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Row>
        <Portrait uri={card.photoUrl} hue={card.hue} style={{ width: 72, height: 72, borderRadius: radius.pill }} />
        <View style={{ flex: 1 }}>
          <T variant="title" accessibilityRole="header">{card.name}, {card.age}</T>
          <T variant="muted">Podobieństwo</T>
        </View>
      </Row>
      <GlassCard style={{ alignItems: 'center', gap: space.xs }}>
        <T style={{ fontFamily: font.black, fontSize: 64, lineHeight: 76, color: colors.accent }} accessibilityLabel={`Iskra ${card.score} procent`}>{card.score}%</T>
        <T variant="muted" style={{ textAlign: 'center' }}>Iskra liczy dopasowanie w obie strony: jak bardzo pasujecie do tego, czego szuka każde z Was.</T>
      </GlassCard>
      <GlassCard style={{ gap: space.lg }}>
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
          <ScoreBar key={k} label={LABELS[k]} value={card.breakdown[k]} />
        ))}
      </GlassCard>
      <T variant="label">Wspólne tagi</T>
      {card.sharedTags.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {card.sharedTags.map((t) => <Chip key={t} label={t} selected onPress={() => undefined} />)}
        </View>
      ) : (
        <T variant="muted">Brak wspólnych tagów – ale podobne odpowiedzi też się liczą.</T>
      )}
      <Button title="Wróć" variant="secondary" onPress={() => router.back()} />
      <Footer />
    </Screen>
  );
}
