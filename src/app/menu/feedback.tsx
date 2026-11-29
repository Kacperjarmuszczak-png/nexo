import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image, Pressable, View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Footer, Screen } from '../../components/ui';
import { api, toNexoError, type FeedbackKind } from '../../lib/api';
import { APP_VERSION, FEEDBACK_KINDS, PLATFORM } from '../../lib/feedback';
import { useSession } from '../../lib/session';
import { space } from '../../theme/tokens';
import { GOLD_PALETTE as colors, PaletteProvider } from '../../theme/palette';

/** Menu → Zgłoś problem. Działa też bez logowania (np. z ekranu logowania). */
export default function Feedback() {
  return <PaletteProvider value={colors}><FeedbackInner /></PaletteProvider>;
}

function FeedbackInner() {
  const router = useRouter();
  const { me } = useSession();
  const [kind, setKind] = useState<FeedbackKind>('blad');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState(me?.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  // Zgłoszenia tylko od testerów: zalogowane konto albo zapis do testów na tym urządzeniu.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    api.canReport().then(setAllowed).catch(() => setAllowed(false));
  }, [me]);

  const addPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, exif: false, allowsMultipleSelection: true, selectionLimit: 3 - photos.length });
    if (!res.canceled) setPhotos((p) => [...p, ...res.assets.map((a) => a.uri)].slice(0, 3));
  };

  const send = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.submitFeedback({ kind, message, contactEmail: contact, platform: PLATFORM, appVersion: APP_VERSION }, photos);
      setSent(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (allowed === false) {
    return (
      <Screen header="Zgłoś problem" footer={<><Button title="Zapisz się do testów" onPress={() => router.replace('/testy')} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>}>
        <T variant="title" accessibilityRole="header">Tylko dla testerów.</T>
        <T variant="muted">Błędy i pomysły przyjmujemy od osób zapisanych do testów. Zapisz się – zajmie to minutę – a potem wyślij zgłoszenie (także ze zrzutami ekranu).</T>
        <T variant="small">Masz już konto w Nexo? Zaloguj się, a zgłoszenia będą działać od razu.</T>
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen header="Zgłoś problem" footer={<><Button title="Wróć" onPress={() => router.back()} /><Footer /></>}>
        <T variant="title" accessibilityRole="header">Dzięki.</T>
        <T variant="muted">Zgłoszenie trafiło do nas. Czytamy każde. {contact.trim() ? 'Jeśli będziemy mieć pytania, odezwiemy się mailowo.' : ''}</T>
        <Button title="Wyślij kolejne" variant="secondary" onPress={() => { setMessage(''); setPhotos([]); setSent(false); }} />
      </Screen>
    );
  }

  return (
    <Screen
      header="Zgłoś problem"
      footer={<><Button title="Wyślij" loading={busy || allowed === null} disabled={message.trim().length < 3} onPress={send} /><Button title="Wróć" variant="ghost" onPress={() => router.back()} /></>}
    >
      <T variant="title" accessibilityRole="header">Coś nie działa?</T>
      <T variant="muted">Opisz problem, pomysł albo pytanie. Jeśli chodzi o zachowanie konkretnej osoby, użyj „Zgłoś” w rozmowie – wtedy działamy szybciej.</T>
      <GlassCard style={{ gap: space.md }}>
        <T variant="label">Czego dotyczy</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {FEEDBACK_KINDS.map((k) => <Chip key={k.id} small label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />)}
        </View>
        <Field label="Opis" multiline maxLength={2000} value={message} onChangeText={setMessage} placeholder="Co się stało? Na którym ekranie? Co robisz, żeby to powtórzyć?" />
        <T variant="label">Zdjęcia / zrzuty ekranu (opcjonalnie, do 3)</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {photos.map((uri) => (
            <Pressable key={uri} accessibilityRole="button" accessibilityLabel="Usuń zdjęcie" onPress={() => setPhotos((p) => p.filter((x) => x !== uri))}>
              <Image source={{ uri }} style={{ width: 84, height: 112, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder }} />
              <T variant="small" style={{ textAlign: 'center' }}>Usuń</T>
            </Pressable>
          ))}
          {photos.length < 3 ? <Button title="+ Dodaj" variant="secondary" onPress={addPhoto} style={{ minHeight: 112, width: 112, paddingHorizontal: space.sm, borderRadius: 12 }} /> : null}
        </View>
        <Field label="E-mail do odpowiedzi (opcjonalnie)" autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={200} value={contact} onChangeText={setContact} />
        <T variant="small">Dołączymy też: {PLATFORM}{APP_VERSION ? `, wersja ${APP_VERSION}` : ''}. Nic więcej.</T>
      </GlassCard>
      <ErrorText>{error}</ErrorText>
      <T variant="small" style={{ color: colors.textMuted }}>Zagrożenie życia lub zdrowia? Dzwoń pod 112.</T>
    </Screen>
  );
}
