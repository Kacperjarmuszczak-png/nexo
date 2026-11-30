import { Redirect, Slot, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { TabBar } from '../../components/TabBar';
import { T } from '../../components/Text';
import { Footer, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, space } from '../../theme/tokens';

export default function MainLayout() {
  const { me, loading } = useSession();
  const router = useRouter();
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bgTop }} />;
  if (!me) return <Redirect href="/" />;

  if (me.status === 'suspended' || me.status === 'banned') {
    return (
      <Screen header="Konto" menu={false} footer={<><Button title="Ustawienia i usunięcie konta" variant="secondary" onPress={() => router.push('/menu/settings')} /><Button title="Wyloguj" variant="ghost" onPress={() => api.signOut()} /><Footer /></>}>
        <Eyebrow>Zero tolerancji</Eyebrow>
        <T variant="title" accessibilityRole="header">{me.status === 'banned' ? 'Konto zablokowane.' : 'Konto czeka na weryfikację.'}</T>
        <GlassCard style={{ gap: space.md }}>
          <T>
            {me.status === 'banned'
              ? 'Moderator potwierdził naruszenie zasad. Konto zostało zablokowane na stałe.'
              : 'Otrzymaliśmy zgłoszenie albo system wykrył treść, która może łamać zasady. Do decyzji moderatora konto jest niewidoczne, a rozmowy wstrzymane.'}
          </T>
          <T variant="muted">Jeśli to pomyłka, moderator przywróci konto.</T>
        </GlassCard>
      </Screen>
    );
  }
  if (me.status === 'paused') {
    return (
      <Screen header="Konto" menu={false} footer={<><Button title="Uzupełnij profil" onPress={() => router.push('/onboarding/profile')} /><Button title="Ustawienia i zgody" variant="secondary" onPress={() => router.push('/menu/settings')} /></>}>
        <T variant="title" accessibilityRole="header">Konto wstrzymane.</T>
        <T variant="muted">Wycofano zgodę potrzebną do dobierania osób. Możesz podać dane ponownie albo usunąć konto.</T>
      </Screen>
    );
  }
  if (me.onboardingStep !== 'done') return <Redirect href={routeFor(me)} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <Slot />
      <TabBar />
    </View>
  );
}
