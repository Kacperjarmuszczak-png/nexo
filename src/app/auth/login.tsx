import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { T } from '../../components/Text';
import { ErrorText, Field, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';

export default function Login() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <Screen>
      <T variant="title" accessibilityRole="header">{mode === 'login' ? 'Witaj ponownie' : 'Zakładamy konto'}</T>
      <T variant="muted">Bez haseł. Wyślemy Ci jednorazowy kod na e-mail.</T>
      <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="ty@przyklad.pl" />
      <ErrorText>{error}</ErrorText>
      <Button title="Wyślij kod" onPress={submit} loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} />
      <Button title="Wróć" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
