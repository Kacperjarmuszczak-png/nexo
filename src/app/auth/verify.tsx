import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { T } from '../../components/Text';
import { ErrorText, Field, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { DEMO_CODE } from '../../lib/api/demo';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';

export default function Verify() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const router = useRouter();
  const { refresh } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.verifyCode(email, code.trim());
      const me = await refresh();
      router.replace(routeFor(me));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header="Logowanie"
      footer={<><Button title="Dalej" onPress={submit} loading={busy} disabled={code.trim().length !== 6} /><Button title="Wyślij kod ponownie" variant="ghost" onPress={() => api.sendCode(email).catch(() => undefined)} /></>}
    >
      <Eyebrow>Sprawdź skrzynkę</Eyebrow>
      <T variant="title" accessibilityRole="header">Wpisz kod.</T>
      <T variant="muted">Wysłaliśmy 6 cyfr na {email}.{api.demo ? ` W wersji demo wpisz ${DEMO_CODE}.` : ''}</T>
      <Field label="Kod" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} placeholder="000000" onSubmitEditing={() => code.trim().length === 6 && submit()} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
