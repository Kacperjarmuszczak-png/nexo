import { goTo } from '../../lib/nav';
import { EmptyState } from '../../components/EmptyState';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Appear, Removable } from '../../components/Appear';
import { Eyebrow, RoundButton } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Portrait } from '../../components/Portrait';
import { BreakBanner } from '../../components/BreakBanner';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { api, peekPending, toNexoError, type Card } from '../../lib/api';
import { celebrateMatch } from '../../lib/celebrate';
import { colors, font, radius, space } from '../../theme/tokens';
import { pick, t } from '../../i18n';
import { markPendingSeen } from '../../lib/liveIsland';
import { SecondChanceCard } from '../../components/SecondChance';

/** 6. Oczekujące – propozycje, które Nexo znajduje na bieżąco w tle. */
export default function Pending() {
  const router = useRouter();
  const [cards, setCards] = useState<Card[] | null>(() => peekPending());
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [second, setSecond] = useState<Card | null>(null);
  const answerSecond = async (c: Card, decision: 'approve' | 'reject') => {
    setSecond(null);
    try {
      const { matchId } = await api.answerSecondChance(c.id, decision);
      if (matchId) celebrateMatch({ matchId, name: c.name, photoUrl: c.photoUrl, hue: c.hue, seed: c.id });
      setInfo(decision === 'approve' && !matchId ? t('Zatwierdzone. Dopasowanie pojawi się, gdy {name} też zatwierdzi.', { name: c.name }) : null);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  useFocusEffect(
    useCallback(() => {
      api
        .getPending()
        .then((list) => {
          setCards(list);
          markPendingSeen(list.length); // wyspa na żywo: te osoby nie są już „nowe”
        })
        .catch((e) => setError(toNexoError(e).message));
      api.secondChance().then(setSecond).catch(() => setSecond(null));
    }, []),
  );

  // Karta po decyzji odjeżdża (w prawo „tak”, w lewo „nie”) i zwija się, dopiero potem znika z listy (7.12.2026).
  const [leaving, setLeaving] = useState<Record<string, 'left' | 'right'>>({});
  const gone = (id: string) => {
    setCards((all) => all?.filter((x) => x.id !== id) ?? null);
    setLeaving(({ [id]: _, ...rest }) => rest);
  };
  const decide = async (c: Card, decision: 'approve' | 'reject') => {
    if (leaving[c.id]) return;
    setLeaving((l) => ({ ...l, [c.id]: decision === 'approve' ? 'right' : 'left' }));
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
      <BreakBanner onBack={() => api.getPending().then(setCards).catch(() => undefined)} />
      {info ? <T style={{ color: colors.accent }} accessibilityLiveRegion="polite">{info}</T> : null}
      <ErrorText>{error}</ErrorText>
      {second ? (
        <Appear index={0}>
          <SecondChanceCard card={second} onOpen={() => router.push({ pathname: '/similarity/[userId]', params: { userId: second.id } })} onAnswer={(d) => answerSecond(second, d)} />
        </Appear>
      ) : null}
      <Eyebrow>{t('Pasują do Twojego typu')}</Eyebrow>
      {(cards ?? []).map((c, i) => (
        <Removable key={c.id} leaving={leaving[c.id] ?? null} onGone={() => gone(c.id)}>
        <Appear index={i}>
        <GlassCard padded={false} style={{ padding: space.md }}>
          <Row>
            <Pressable
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}
              accessibilityRole="button"
              accessibilityLabel={t('{who}, {score}% dopasowania. Zobacz profil', { who: `${c.name}, ${c.age}${c.city ? `, ${c.city}` : ''}`, score: c.score })}
              onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: c.id } })}
            >
              <Portrait uri={c.photoUrl} hue={c.hue} seed={c.id} style={{ width: 58, height: 58, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: font.bold, fontSize: 17 }}>{c.name}, {c.age}</T>
                <T variant="small" style={{ fontSize: 15 }}>
                  {c.city ? `${c.city} · ` : ''}<T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 15 }}>{c.score}%</T>
                </T>
              </View>
            </Pressable>
            <RoundButton icon="x" label={t('Odrzuć: {name}', { name: c.name })} onPress={() => decide(c, 'reject')} />
            <RoundButton icon="heart" label={t('Zatwierdź: {name}', { name: c.name })} variant="accent" onPress={() => decide(c, 'approve')} />
          </Row>
        </GlassCard>
        </Appear>
        </Removable>
      ))}
      {cards && cards.length === 0 ? (
        <View style={{ marginVertical: space.lg }}>
          <EmptyState
            title={t('Na razie nikt nie czeka')}
            text={t('Nexo dokłada tu osoby po kolei. Im lepiej zna Twój gust, tym trafniejsze propozycje.')}
            action={{ title: t('Uzupełnij gust'), onPress: () => goTo('/menu/gust', '/pending') }}
            links={[{ title: t('Przejdź do Odkrywaj'), onPress: () => goTo('/discover', '/pending') }]}
          />
        </View>
      ) : null}
      <T variant="muted">{t('Nexo szuka na bieżąco: pierwsza osoba pojawia się od razu, druga po godzinie, potem nowa mniej więcej co 10 minut. Czeka tu najwyżej 10 osób – każde „tak” albo „nie” zwalnia miejsce dla kolejnej.')}</T>
    </Screen>
  );
}
