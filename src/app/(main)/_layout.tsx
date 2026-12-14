import { Redirect, Slot, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { TabBar } from '../../components/TabBar';
import { DesktopDock } from '../../components/desktop/DesktopDock';
import { NowWindow } from '../../components/desktop/NowWindow';
import { inAppWindow, useDesktop } from '../../lib/desktop';
import { ChatWindow, PendingWindow } from '../../components/desktop/AppWindow';
import { T } from '../../components/Text';
import { Footer, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, space } from '../../theme/tokens';
import { t } from '../../i18n';

export default function MainLayout() {
  const { me, loading } = useSession();
  const router = useRouter();
  // Laptop (opcja C, 14.12.2026): dock na dole i okno „Teraz” zamiast paska zakładek.
  const desktop = useDesktop();
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bgTop }} />;
  if (!me) return <Redirect href="/" />;

  if (me.status === 'suspended' || me.status === 'banned') {
    return (
      <Screen header="Konto" menu={false} footer={<><Button title={t('Ustawienia i usunięcie konta')} variant="secondary" onPress={() => router.push('/menu/settings')} /><Button title={t('Wyloguj')} variant="ghost" onPress={() => api.signOut()} /><Footer /></>}>
        <Eyebrow>{t('Zero tolerancji')}</Eyebrow>
        <T variant="title" accessibilityRole="header">{me.status === 'banned' ? t('Konto zablokowane.') : t('Konto czeka na weryfikację.')}</T>
        <GlassCard style={{ gap: space.md }}>
          <T>
            {me.status === 'banned'
              ? t('Moderator potwierdził naruszenie zasad. Konto zostało zablokowane na stałe.')
              : t('Otrzymaliśmy zgłoszenie albo system wykrył treść, która może łamać zasady. Do decyzji moderatora konto jest niewidoczne, a rozmowy wstrzymane.')}
          </T>
          <T variant="muted">{t('Jeśli to pomyłka, moderator przywróci konto.')}</T>
        </GlassCard>
      </Screen>
    );
  }
  if (me.status === 'paused') {
    return (
      <Screen header="Konto" menu={false} footer={<><Button title={t('Uzupełnij profil')} onPress={() => router.push('/onboarding/profile')} /><Button title={t('Ustawienia i zgody')} variant="secondary" onPress={() => router.push('/menu/settings')} /></>}>
        <T variant="title" accessibilityRole="header">{t('Konto wstrzymane.')}</T>
        <T variant="muted">{t('Wycofano zgodę potrzebną do dobierania osób. Możesz podać dane ponownie albo usunąć konto.')}</T>
      </Screen>
    );
  }
  // Także konta z odpowiedziami na dawne pytania – raz przechodzą nowy quiz.
  if (me.onboardingStep !== 'done' || me.quizOutdated) return <Redirect href={routeFor(me)} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <Slot />
      {desktop ? <><NowWindow /><ChatWindow /><PendingWindow /><DesktopDock /></> : inAppWindow() ? null : <TabBar />}
    </View>
  );
}
