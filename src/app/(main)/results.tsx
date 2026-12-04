import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Row, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

interface Item { id: string; name: string; photoUrl: string | null; hue: number; score: number | null; note: string }

/** Menu → Podobieństwo: wyniki z Waszych dopasowań (pary i dzisiejsze propozycje). */
export default function Results() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);

  useFocusEffect(
    useCallback(() => {
      Promise.all([api.listSparks(), api.getPending()]).then(([sparks, pending]) => {
        setItems([
          ...sparks.map((s) => ({ id: s.otherId, name: s.name, photoUrl: s.photoUrl, hue: s.hue, score: s.score, note: 'Dopasowanie' })),
          ...pending.map((c) => ({ id: c.id, name: c.name, photoUrl: c.photoUrl, hue: c.hue, score: c.score, note: 'Oczekuje' })),
        ]);
      }).catch(() => setItems([]));
    }, []),
  );

  return (
    <Screen header="Podobieństwo" tabBar>
      <Eyebrow>{t('Wyniki z Waszych dopasowań')}</Eyebrow>
      {items.length === 0 ? <GlassCard><T variant="muted">{t('Tu pojawią się wyniki, gdy Nexo znajdzie dla Ciebie osoby.')}</T></GlassCard> : null}
      {items.map((i) => (
        <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={i.score == null ? i.name : t('{name}, {score} procent', { name: i.name, score: i.score })} onPress={() => router.push({ pathname: '/similarity/[userId]', params: { userId: i.id } })}>
          <GlassCard padded={false} style={{ padding: space.md }}>
            <Row>
              <Portrait uri={i.photoUrl} hue={i.hue} seed={i.id} style={{ width: 48, height: 48, borderRadius: radius.md }} />
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: font.bold, fontSize: 17 }}>{i.name}</T>
                <T variant="small">{t(i.note)}</T>
              </View>
              {i.score == null ? null : <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 18 }}>{i.score}%</T>}
              <Icon name="chevron-right" size={20} color={colors.textMuted} />
            </Row>
          </GlassCard>
        </Pressable>
      ))}
    </Screen>
  );
}
