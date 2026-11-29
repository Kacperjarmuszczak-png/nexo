import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { T } from '../../components/Text';
import { ErrorText, Field, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';

export default function Login() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.sendCode(email.trim().toLowerCase());
      router.push({ pathname: '/auth/verify', params: { email: email.trim().toLowerCase() } });
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={mode === 'login' ? 'Logowanie' : 'Nowe konto'}
      footer={<><Button title="Wyślij kod" onPress={submit} loading={busy} disabled={!valid} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>}
    >
      <Eyebrow>Bez haseł</Eyebrow>
      <T variant="title" accessibilityRole="header">{mode === 'login' ? 'Witaj ponownie.' : 'Zaczynamy.'}</T>
      <T variant="muted">Wyślemy Ci jednorazowy kod na e-mail.</T>
      <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="ty@przyklad.pl" onSubmitEditing={() => valid && submit()} />
      <ErrorText>{error}</ErrorText>
      <Button title="Nie dochodzi kod? Zgłoś problem" variant="ghost" onPress={() => router.push('/menu/feedback')} />
    </Screen>
  );
}
