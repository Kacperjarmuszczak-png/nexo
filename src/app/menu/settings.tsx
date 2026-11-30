import { useFocusEffect, useRouter } from 'expo-router';
import { backOr } from '../../lib/nav';
import { useCallback, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { Button } from '../../components/Button';
import { ConsentsSection } from '../../components/ConsentsSection';
import { GlassCard } from '../../components/GlassCard';
import { ScreenDiagnostics } from '../../components/ScreenDiagnostics';
import { T } from '../../components/Text';
import { ErrorText, Footer, Screen, ToggleRow } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { requestPushToken } from '../../lib/push';
import { useSession } from '../../lib/session';
import { openOwnApp } from '../../lib/webManifest';
import { space } from '../../theme/tokens';

function ask(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: 'Anuluj', style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}

/** Menu → Ustawienia. */
export default function Settings() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [push, setPush] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [moderator, setModerator] = useState(false);

  useFocusEffect(useCallback(() => {
    api.getConsents().then((c) => setPush(c.some((x) => x.kind === 'push'))).catch(() => undefined);
    api.admin.isModerator().then(setModerator).catch(() => undefined);
  }, []));

  const togglePush = async (on: boolean) => {
    setError(null);
    try {
      if (on) {
        const token = await requestPushToken();
        if (!token && !api.demo) {
          setError('Nie udało się włączyć powiadomień (wymagane fizyczne urządzenie i zgoda systemu).');
          return;
        }
        await api.setPushEnabled(token ?? 'demo-token');
      } else {
        await api.setPushEnabled(null);
      }
      setPush(on);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const newCode = () =>
    ask('Wygenerować nowy kod?', 'Stary kod przestanie działać, a inne urządzenia zostaną wylogowane.', 'Nowy kod', async () => {
      try {
        const code = await api.newAccountCode();
        router.push({ pathname: '/auth/code', params: { code, from: 'settings' } });
      } catch (e) {
        setError(toNexoError(e).message);
      }
    });

  const deleteAccount = () =>
    ask('Usunąć konto na zawsze?', 'Usuniemy profil, zdjęcia, odpowiedzi, rozmowy i zgody. Tej operacji nie można cofnąć.', 'Usuń konto', async () => {
      try {
        await api.deleteAccount();
        await refresh();
        router.replace('/');
      } catch (e) {
        setError(toNexoError(e).message);
      }
    });

  return (
    <Screen header="Ustawienia">
      <T variant="title" accessibilityRole="header">Ustawienia.</T>
      <GlassCard style={{ gap: space.xs }}>
        <T variant="label">Konto</T>
        <T>{me?.displayName ?? '—'}</T>
        <T variant="small">Logujesz się osobistym kodem konta. Zgubiony lub ktoś go poznał? Wygeneruj nowy – stary przestanie działać.</T>
        <Button title="Nowy kod konta" variant="secondary" onPress={newCode} />
      </GlassCard>
      <GlassCard>
        <ToggleRow label="Powiadomienia" description="Nowe propozycje (najwyżej co kilka godzin) i nowe czaty. Bez reklam." value={push} onChange={togglePush} />
      </GlassCard>
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Nexo</T>
        <T variant="muted">Nexo jest darmowe i nie ma płatnych funkcji. Nie sprzedajemy danych i nie wyświetlamy reklam. Startujemy 1 kwietnia 2027.</T>
      </GlassCard>
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Pomoc i testy</T>
        <Button title="Zgłoś problem lub pomysł" variant="secondary" onPress={() => router.push('/menu/feedback')} />
        <Button title="Zapisz się do testów" variant="secondary" onPress={() => openOwnApp('/testy', router.push)} />
        {moderator ? <Button title="Panel moderatora" variant="secondary" onPress={() => openOwnApp('/admin', router.push)} /> : null}
      </GlassCard>
      <ConsentsSection />
      <ErrorText>{error}</ErrorText>
      <Button title="Wyloguj" variant="secondary" onPress={async () => { await api.signOut(); await refresh(); router.replace('/'); }} />
      <Button title="Usuń konto na zawsze" variant="danger" onPress={deleteAccount} />
      <T variant="small">Jeśli znaleźliście się w Nexo, w rozmowie wybierz „Znaleźliśmy się”, żeby razem potwierdzić przejście na Instagram lub Messengera. Konto usuwasz tutaj.</T>
      <Button title="Wróć" variant="ghost" onPress={() => backOr('/me')} />
      <ScreenDiagnostics />
      <Footer />
    </Screen>
  );
}
