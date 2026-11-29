import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Footer, Screen } from '../../components/ui';
import { api, toNexoError, type FeedbackKind } from '../../lib/api';
import { APP_VERSION, FEEDBACK_KINDS, PLATFORM } from '../../lib/feedback';
import { useSession } from '../../lib/session';
import { colors, space } from '../../theme/tokens';

/** Menu → Zgłoś problem. Działa też bez logowania (np. z ekranu logowania). */
export default function Feedback() {
  const router = useRouter();
  const { me } = useSession();
  const [kind, setKind] = useState<FeedbackKind>('blad');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState(me?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.submitFeedback({ kind, message, contactEmail: contact, platform: PLATFORM, appVersion: APP_VERSION });
      setSent(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Screen header="Zgłoś problem" footer={<><Button title="Wróć" onPress={() => router.back()} /><Footer /></>}>
        <T variant="title" accessibilityRole="header">Dzięki.</T>
        <T variant="muted">Zgłoszenie trafiło do nas. Czytamy każde. {contact.trim() ? 'Jeśli będziemy mieć pytania, odezwiemy się mailowo.' : ''}</T>
        <Button title="Wyślij kolejne" variant="secondary" onPress={() => { setMessage(''); setSent(false); }} />
      </Screen>
    );
  }

  return (
    <Screen
      header="Zgłoś problem"
      footer={<><Button title="Wyślij" loading={busy} disabled={message.trim().length < 3} onPress={send} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>}
    >
      <T variant="title" accessibilityRole="header">Coś nie działa?</T>
      <T variant="muted">Opisz problem, pomysł albo pytanie. Jeśli chodzi o zachowanie konkretnej osoby, użyj „Zgłoś” w rozmowie – wtedy działamy szybciej.</T>
      <GlassCard style={{ gap: space.md }}>
        <T variant="label">Czego dotyczy</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {FEEDBACK_KINDS.map((k) => <Chip key={k.id} small label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />)}
        </View>
        <Field label="Opis" multiline maxLength={2000} value={message} onChangeText={setMessage} placeholder="Co się stało? Na którym ekranie? Co robisz, żeby to powtórzyć?" />
        <Field label="E-mail do odpowiedzi (opcjonalnie)" autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={200} value={contact} onChangeText={setContact} />
        <T variant="small">Dołączymy też: {PLATFORM}{APP_VERSION ? `, wersja ${APP_VERSION}` : ''}. Nic więcej.</T>
      </GlassCard>
      <ErrorText>{error}</ErrorText>
      <T variant="small" style={{ color: colors.textMuted }}>Zagrożenie życia lub zdrowia? Dzwoń pod 112.</T>
    </Screen>
  );
}
