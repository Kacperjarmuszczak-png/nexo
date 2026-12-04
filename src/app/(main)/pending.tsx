import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Eyebrow, RoundButton } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { api, peekPending, toNexoError, type Card } from '../../lib/api';
import { celebrateMatch } from '../../lib/celebrate';
import { colors, font, radius, space } from '../../theme/tokens';
import { pick, t } from '../../i18n';

/** 6. Oczekujące – propozycje, które Nexo znajduje na bieżąco w tle. */
export default function Pending() {
  const router = useRouter();
  const [cards, setCards] = useState<Card[] | null>(() => peekPending());
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.getPending().then(setCards).catch((e) => setError(toNexoError(e).message));
    }, []),
  );

  const decide = async (c: Card, decision: 'approve' | 'reject') => {
    setCards((all) => all?.filter((x) => x.id !== c.id) ?? null);
    try {
      const { matchId } = await api.decide(c.id, decision);
      if (matchId) celebrateMatch({ matchId, name: c.name, photoUrl: c.photoUrl, hue: c.hue, seed: c.id });
      setInfo(matchId ? null : decision === 'approve' ? t('Zatwierdzone. Dopasowanie pojawi się, gdy {name} też zatwierdzi.', { name: c.name }) : null);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const n = cards?.length ?? 0;
  return (
    <Screen header="Oczekujące" tabBar>
      <GlassCard padded={false} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.pill }}>
        <Icon name="sun" size={30} color={colors.sun} />
        <T style={{ fontFamily: font.bold, fontSize: 17, flex: 1 }}>{t('Do zatwierdzenia')}</T>
        <T variant="small" style={{ color: colors.textMuted, maxWidth: 130 }}>{n ? pick({ pl: `${n} ${n === 1 ? 'nowa' : n < 5 ? 'nowe' : 'nowych'} · znalazł Nexo`, es: `${n} ${n === 1 ? 'nueva' : 'nuevas'} · encontradas por Nexo` }) : t('Nic nowego')}</T>
      </GlassCard>
      {info ? <T style={{ color: colors.accent }} accessibilityLiveRegion="polite">{info}</T> : null}
      <ErrorText>{error}</ErrorText>
      <Eyebrow>{t('Pasują do Twojego typu')}</Eyebrow>
      {(cards ?? []).map((c) => (
        <GlassCard key={c.id} padded={false} style={{ padding: space.md }}>
          <Row>
            <Pressable
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}
              accessibilityRole="button"
              accessibilityLabel={t('{who}, {score} procent. Zobacz podobieństwo', { who: `${c.name}, ${c.age}${c.city ? `, ${c.city}` : ''}`, score: c.score })}
              onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } })}
            >
              <Portrait uri={c.photoUrl} hue={c.hue} seed={c.id} style={{ width: 58, height: 58, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: font.bold, fontSize: 19 }}>{c.name}, {c.age}</T>
                <T variant="small" style={{ fontSize: 15 }}>
                  {c.city ? `${c.city} · ` : ''}<T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 15 }}>{c.score}%</T>
                </T>
              </View>
            </Pressable>
            <RoundButton icon="x" label={t('Odrzuć: {name}', { name: c.name })} onPress={() => decide(c, 'reject')} />
            <RoundButton icon="heart" label={t('Zatwierdź: {name}', { name: c.name })} variant="accent" onPress={() => decide(c, 'approve')} />
          </Row>
        </GlassCard>
      ))}
      <T variant="muted">{cards && cards.length === 0 ? `${t('Na razie nikogo nowego.')} ` : ''}{t('Nexo szuka na bieżąco: pierwsza osoba pojawia się od razu, druga po godzinie, potem nowa mniej więcej co 10 minut. Czeka tu najwyżej 10 osób – każde „tak” albo „nie” zwalnia miejsce dla kolejnej.')}</T>
    </Screen>
  );
}
