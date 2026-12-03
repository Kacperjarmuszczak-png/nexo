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
import { t } from '../../i18n';

/** Nowe konto (osobisty kod zamiast maila i hasła) albo logowanie tym kodem. */
export default function Login() {
  const { mode, kod } = useLocalSearchParams<{ mode?: string; kod?: string }>();
  const router = useRouter();
  const { refresh } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const login = mode === 'login';
  // Zamknięte testy: przy zamkniętej rejestracji konto tylko z kodem dostępu (link z kodem wpisuje go sam).
  const [open, setOpen] = useState<boolean | null>(null);
  const [access, setAccess] = useState(kod ?? '');
  const accessValid = access.replace(/[^a-z0-9]/gi, '').replace(/^dost/i, '').length === 8;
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
    const newCode = await api.createAccount(open ? undefined : access.trim());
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
        header={t('Nowe konto')}
        footer={<><Button title={t('Załóż konto')} onPress={create} loading={busy || open === null} disabled={closed && !accessValid} /><Button title={t('Mam już konto')} variant="ghost" onPress={() => router.replace({ pathname: '/auth/login', params: { mode: 'login' } })} /></>}
      >
        <Eyebrow>{closed ? t('Zamknięte testy') : t('Bez maila i hasła')}</Eyebrow>
        <T variant="title" accessibilityRole="header">{t('Zaczynamy.')}</T>
        {closed ? (
          <>
            <T variant="muted">{t('Nexo jest teraz w zamkniętych testach. Konto założysz z kodem dostępu.')}</T>
            <Field
              label={t('Kod dostępu')} value={access} onChangeText={setAccess} autoCapitalize="characters" autoCorrect={false}
              placeholder="DOST-XXXX-XXXX" maxLength={20} onSubmitEditing={() => accessValid && create()}
            />
            <Button title={t('Nie masz kodu? Zapisz się do testów')} variant="secondary" onPress={() => openOwnApp('/testy', router.push)} />
          </>
        ) : null}
        {open === null ? null : (
          <>
            <T variant="muted">{t('Konto nie wymaga e-maila ani numeru telefonu. Dostaniesz osobisty kod konta – nim zalogujesz się na innym urządzeniu.')}</T>
            <T variant="muted">{t('Kod pokażemy tylko raz. Zapisz go w bezpiecznym miejscu (np. w menedżerze haseł). Bez niego nie odzyskamy konta.')}</T>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }

  return (
    <Screen
      header={t('Logowanie')}
      footer={<><Button title={t('Zaloguj')} onPress={signIn} loading={busy} disabled={!valid} /><Button title={t('Wróć')} variant="ghost" onPress={() => router.back()} /></>}
    >
      <Eyebrow>{t('Kod konta')}</Eyebrow>
      <T variant="title" accessibilityRole="header">{t('Witaj ponownie.')}</T>
      <T variant="muted">{t('Wpisz osobisty kod, który dostałeś/aś przy zakładaniu konta.')}</T>
      <Field
        label={t('Kod konta')} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} autoComplete="password"
        placeholder="NEXO-XXXX-XXXX-XXXX" maxLength={24} onSubmitEditing={() => valid && signIn()}
      />
      <ErrorText>{error}</ErrorText>
      <Button title={t('Zgubiony kod? Zgłoś problem')} variant="ghost" onPress={() => router.push('/menu/feedback')} />
    </Screen>
  );
}
