import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { GlassCard } from '../../components/GlassCard';
import { MenuPill } from '../../components/MenuPill';
import { T } from '../../components/Text';
import { Footer, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, space } from '../../theme/tokens';

const TITLES: Record<string, string> = { '/discover': 'Odkrywaj', '/pending': 'Oczekujące', '/sparks': 'Iskry' };

export default function MainLayout() {
  const { me, loading } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bgTop }} />;
  if (!me) return <Redirect href="/" />;

  if (me.status === 'suspended' || me.status === 'banned') {
    return (
      <Screen style={{ flexGrow: 1, justifyContent: 'center' }}>
        <T variant="title" accessibilityRole="header">{me.status === 'banned' ? 'Konto zablokowane' : 'Konto czeka na weryfikację'}</T>
        <GlassCard style={{ gap: space.md }}>
          <T>
            {me.status === 'banned'
              ? 'Moderator potwierdził naruszenie zasad. Konto zostało zablokowane na stałe.'
              : 'Twoje konto jest wstrzymane, bo otrzymaliśmy zgłoszenie albo system wykrył treść, która może łamać zasady. Moderator sprawdzi sprawę – do tego czasu konto jest niewidoczne, a rozmowy wstrzymane.'}
          </T>
          <T variant="muted">Nexo ma zero tolerancji dla złego traktowania. Jeśli to pomyłka, moderator przywróci konto.</T>
        </GlassCard>
        <Button title="Ustawienia i usunięcie konta" variant="secondary" onPress={() => router.push('/menu/settings')} />
        <Button title="Wyloguj" variant="ghost" onPress={() => api.signOut()} />
        <Footer />
      </Screen>
    );
  }
  if (me.status === 'paused') {
    return (
      <Screen style={{ flexGrow: 1, justifyContent: 'center' }}>
        <T variant="title" accessibilityRole="header">Konto wstrzymane</T>
        <T variant="muted">Wycofano zgodę potrzebną do dobierania osób. Możesz ją wyrazić ponownie, uzupełniając profil, albo usunąć konto.</T>
        <Button title="Uzupełnij profil" onPress={() => router.push('/onboarding/age-consent')} />
        <Button title="Granice i zgoda" variant="secondary" onPress={() => router.push('/menu/boundaries')} />
      </Screen>
    );
  }
  if (me.onboardingStep !== 'done') return <Redirect href={routeFor(me)} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <Slot />
      <MenuPill title={TITLES[pathname] ?? 'Nexo'} />
      <FloatingTabBar />
    </View>
  );
}
