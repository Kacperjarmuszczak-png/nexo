import { goTo } from '../../lib/nav';
import { EmptyState } from '../../components/EmptyState';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Appear } from '../../components/Appear';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Row, Screen } from '../../components/ui';
import { messagesLabel } from '../../content/copy';
import { api, peekMessages, peekSparks, toNexoError, type Spark } from '../../lib/api';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';
import { VerifiedBadge } from '../../components/VerifiedBadge';

function stateLabel(s: Spark, count?: number): string {
  if (s.status !== 'active') return t('Rozmowa zamknięta');
  // 10.12.2026: „Zakończ z szacunkiem”
  if (s.ended) return t('Zakończona z szacunkiem 🤝');
  // 8.12.2026: cicha rozmowa – 2 dni bez Twojej odpowiedzi
  if (s.quiet === 'waiting') return t('{name} czeka na Twoją odpowiedź', { name: s.name });
  if (s.quiet === 'silent') return t('Cisza od 2 dni – napisz pierwszą wiadomość');
  if (count === undefined) return t('Rozmowa');
  return count === 0 ? t('Napisz pierwszą wiadomość') : messagesLabel(count);
}

/** Czaty – pary po obopólnym zatwierdzeniu (dopasowanie) i rozmowy. */
export default function Sparks() {
  const router = useRouter();
  const [sparks, setSparks] = useState<Spark[] | null>(() => peekSparks());
  const [error, setError] = useState<string | null>(null);
  // Liczba wymienionych wiadomości w każdej rozmowie.
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries((peekSparks() ?? []).map((s) => [s.matchId, peekMessages(s.matchId)?.length]).filter(([, n]) => n !== undefined)));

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
      <Eyebrow>{t('Obopólnie zatwierdzone')}</Eyebrow>
      <ErrorText>{error}</ErrorText>
      {sparks && sparks.length === 0 ? (
        <View style={{ marginTop: space.xl }}>
          <EmptyState
            title={t('Tu pojawią się Twoje rozmowy')}
            text={t('Pierwsze dopasowanie jeszcze przed Tobą. Zatwierdzaj osoby w Odkrywaj i Oczekujących – rozmowa zacznie się, gdy obie strony się zgodzą.')}
            action={{ title: t('Przejdź do Odkrywaj'), onPress: () => goTo('/discover', '/sparks') }}
            links={[{ title: t('Zajrzyj do Oczekujących'), onPress: () => goTo('/pending', '/sparks') }]}
          />
        </View>
      ) : null}
      {/* „Wszystko OK?” po randce (8.12.2026) – na górze, dopóki nie padnie odpowiedź. */}
      {(sparks ?? []).filter((s) => s.date?.ask).map((s) => (
        <Pressable key={`ok-${s.matchId}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/spark/[matchId]', params: { matchId: s.matchId } })}>
          <GlassCard style={{ gap: 4, borderColor: colors.accent }}>
            <T style={{ fontFamily: font.bold, fontSize: 17 }}>{t('Jak poszło spotkanie z {name}?', { name: s.name })}</T>
            <T variant="small">{t('Dotknij i daj znać, że wszystko OK.')}</T>
          </GlassCard>
        </Pressable>
      ))}
      {(sparks ?? []).map((s, i) => (
        <Appear key={s.matchId} index={i}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${s.name}${s.score !== null ? `, ${t('{score}% dopasowania', { score: s.score })}` : ''}. ${stateLabel(s, counts[s.matchId])}${s.unread ? `. Nieprzeczytane: ${s.unread}` : ''}`}
          onPress={() => router.push({ pathname: '/spark/[matchId]', params: { matchId: s.matchId } })}
        >
          <GlassCard padded={false} style={{ padding: space.md }}>
            <Row>
              <Portrait uri={s.photoUrl} hue={s.hue} seed={s.otherId} style={{ width: 58, height: 58, borderRadius: radius.md }} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T style={{ fontFamily: font.bold, fontSize: 17, flexShrink: 1 }} numberOfLines={1}>{s.name}</T>
                  {s.verified ? <VerifiedBadge small /> : null}
                </View>
                <T variant="small" numberOfLines={2} style={{ color: !s.ended && (counts[s.matchId] === 0 || s.quiet) ? colors.accent : colors.textMuted }}>{stateLabel(s, counts[s.matchId])}</T>
              </View>
              {/* 7.12.2026: procent zawsze przy osobie (zamiast dawnego ekranu „Podobieństwo”), licznik nieprzeczytanych obok. */}
              {s.score !== null ? (
                <View style={{ alignItems: 'center' }}>
                  <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 17 }}>{s.score}%</T>
                  <T style={{ fontSize: 11, lineHeight: 13, color: colors.textMuted }}>{t('dopasowania')}</T>
                </View>
              ) : null}
              {s.unread ? (
                <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                  <T style={{ fontFamily: font.bold, fontSize: 13, lineHeight: 16, color: '#1a0610' }}>{s.unread > 9 ? '9+' : s.unread}</T>
                </View>
              ) : null}
              <Icon name="chevron-right" size={20} color={colors.textMuted} />
            </Row>
          </GlassCard>
        </Pressable>
        </Appear>
      ))}
    </Screen>
  );
}
