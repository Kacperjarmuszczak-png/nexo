import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { TAB_BAR_SPACE } from '../../components/FloatingTabBar';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { api, toNexoError, type Card } from '../../lib/api';
import { colors, font, radius, space } from '../../theme/tokens';

/** 6. Oczekujące – propozycje znalezione automatycznie, raz dziennie. */
export default function Pending() {
  const router = useRouter();
  const [cards, setCards] = useState<Card[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.getPending().then(setCards).catch((e) => setError(toNexoError(e).message));
    }, []),
  );

  const decide = async (c: Card, decision: 'approve' | 'reject') => {
    setCards((all) => all.filter((x) => x.id !== c.id));
    try {
      const { matchId } = await api.decide(c.id, decision);
      setInfo(matchId ? `Iskra z ${c.name}! Przejdź do zakładki Iskry.` : decision === 'approve' ? `Zatwierdzono. Jeśli ${c.name} też zatwierdzi, pojawi się Iskra.` : null);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  return (
    <Screen style={{ paddingTop: 72 }} bottomInset={TAB_BAR_SPACE}>
      <T variant="title" accessibilityRole="header">Oczekujące</T>
      <T variant="muted">Nexo szuka w tle osób o podobnych odpowiedziach i wyborach. Nowe propozycje pojawiają się raz dziennie rano.</T>
      {info ? <T style={{ color: colors.accent2 }} accessibilityLiveRegion="polite">{info}</T> : null}
      <ErrorText>{error}</ErrorText>
      {cards.length === 0 ? (
        <GlassCard><T variant="muted">Na dziś to wszystko. Jutro rano sprawdzimy, kto jeszcze ma podobnie.</T></GlassCard>
      ) : (
        cards.map((c) => (
          <GlassCard key={c.id} style={{ gap: space.md }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <Portrait uri={c.photoUrl} hue={c.hue} style={{ width: 84, height: 112, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: space.xs }}>
                <T variant="heading">{c.name}, {c.age}</T>
                <T style={{ color: colors.accent, fontFamily: font.bold }}>iskra {c.score}%</T>
                {c.bio ? <T variant="small" numberOfLines={3}>{c.bio}</T> : null}
                {c.sharedTags.length ? <T variant="small" style={{ color: colors.accent2 }}>Wspólne: {c.sharedTags.join(' · ')}</T> : null}
              </View>
            </Row>
            <Button title="Zobacz podobieństwo" variant="ghost" onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } })} />
            <Row>
              <Button title="Odrzuć" variant="danger" style={{ flex: 1 }} onPress={() => decide(c, 'reject')} />
              <Button title="Zatwierdź" style={{ flex: 1 }} onPress={() => decide(c, 'approve')} />
            </Row>
          </GlassCard>
        ))
      )}
    </Screen>
  );
}
