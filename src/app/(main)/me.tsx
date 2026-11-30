import { useRouter } from 'expo-router';
import { goTo } from '../../lib/nav';
import { View } from 'react-native';
import { Eyebrow, IconRow, ProgressRow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Chip, Footer, Row, Screen } from '../../components/ui';
import { describeType, ageFromBirthdate } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { font, radius, space } from '../../theme/tokens';

/** Zakładka „Ty”: profil, Twój typ, granice i ustawienia. */
export default function Me() {
  const router = useRouter();
  const { me } = useSession();
  if (!me) return null;
  const pct = Math.round(me.confidence * 100);
  const traits = me.target ? describeType({ target: me.target, likedTags: me.likedTags }) : [];
  const age = me.birthdate ? ageFromBirthdate(me.birthdate) : null;
  return (
    <Screen header="Ty" tabBar>
      <Row style={{ gap: space.lg }}>
        <Portrait uri={me.photoUrl} hue={330} seed={me.id} style={{ width: 84, height: 84, borderRadius: radius.lg }} />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: font.bold, fontSize: 28 }}>{me.displayName}{age ? `, ${age}` : ''}</T>
          <T variant="muted">{me.city ?? 'Bez miasta'}</T>
        </View>
      </Row>
      <GlassCard style={{ gap: space.md }}>
        <T variant="label">Twój typ · {pct}% poznany</T>
        <ProgressRow value={pct / 100} label="" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {traits.map((t) => <Chip key={t} label={t} selected={false} small />)}
        </View>
      </GlassCard>
      <Eyebrow>Twoje miejsce</Eyebrow>
      <View style={{ gap: space.xs }}>
        <IconRow icon="person" title="Edytuj profil" subtitle="Imię, zdjęcie, miasto, kogo szukasz" onPress={() => router.push('/onboarding/profile')} />
        <IconRow icon="heart" title="Twój gust" subtitle="Wygląd i styl życia: Ty i co Ci się podoba" onPress={() => router.push('/menu/gust')} />
        <IconRow icon="star" title="Podobieństwo" subtitle="Wyniki z Waszych dopasowań" onPress={() => goTo('/results', '/me')} />
        <IconRow icon="shield" title="Granice i zgoda" subtitle="Zasady rozmowy" onPress={() => router.push('/menu/boundaries')} />
        <IconRow icon="settings" title="Ustawienia" subtitle="Konto i powiadomienia" onPress={() => router.push('/menu/settings')} />
      </View>
      <Footer />
    </Screen>
  );
}
