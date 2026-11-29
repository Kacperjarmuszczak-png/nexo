import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { T } from '../../components/Text';
import { ErrorText, Field, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { openOwnApp } from '../../lib/webManifest';

/** Nowe konto (osobisty kod zamiast maila i hasła) albo logowanie tym kodem. */
export default function Login() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const { refresh } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const login = mode === 'login';
  // Zamknięte testy: przy zamkniętej rejestracji nie da się założyć konta (przełącznik w panelu).
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!login) api.registrationOpen().then(setOpen).catch(() => setOpen(false));
  }, [login]);
  const valid = code.replace(/[^a-z0-9]/gi, '').replace(/^nexo/i, '').length === 12;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(async () => {
    const newCode = await api.createAccount();
    router.replace({ pathname: '/auth/code', params: { code: newCode } });
  });
  const signIn = () => run(async () => {
    await api.signInWithCode(code.trim());
    router.replace(routeFor(await refresh()));
  });

  if (!login) {
    const closed = open === false;
    return (
      <Screen
        header="Nowe konto"
        footer={<>{!closed ? <Button title="Załóż konto" onPress={create} loading={busy || open === null} /> : <Button title="Zapisz się do testów" onPress={() => openOwnApp('/testy', router.push)} />}<Button title="Mam już konto" variant="ghost" onPress={() => router.replace({ pathname: '/auth/login', params: { mode: 'login' } })} /></>}
      >
        <Eyebrow>{closed ? 'Zamknięte testy' : 'Bez maila i hasła'}</Eyebrow>
        <T variant="title" accessibilityRole="header">Zaczynamy.</T>
        {closed ? (
          <T variant="muted">Nexo jest teraz w zamkniętych testach – zakładanie kont jest wyłączone. Zapisz się do testów, a damy znać, gdy ruszy kolejna tura.</T>
        ) : (
          <>
            <T variant="muted">Konto nie wymaga e-maila ani numeru telefonu. Dostaniesz osobisty kod konta – nim zalogujesz się na innym urządzeniu.</T>
            <T variant="muted">Kod pokażemy tylko raz. Zapisz go w bezpiecznym miejscu (np. w menedżerze haseł). Bez niego nie odzyskamy konta.</T>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }

  return (
    <Screen
      header="Logowanie"
      footer={<><Button title="Zaloguj" onPress={signIn} loading={busy} disabled={!valid} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>}
    >
      <Eyebrow>Kod konta</Eyebrow>
      <T variant="title" accessibilityRole="header">Witaj ponownie.</T>
      <T variant="muted">Wpisz osobisty kod, który dostałeś/aś przy zakładaniu konta.</T>
      <Field
        label="Kod konta" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} autoComplete="password"
        placeholder="NEXO-XXXX-XXXX-XXXX" maxLength={24} onSubmitEditing={() => valid && signIn()}
      />
      <ErrorText>{error}</ErrorText>
      <Button title="Zgubiony kod? Zgłoś problem" variant="ghost" onPress={() => router.push('/menu/feedback')} />
    </Screen>
  );
}
