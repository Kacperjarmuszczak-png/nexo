import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { T } from '../components/Text';
import { Checkbox, Chip, ErrorText, Field, Footer, Screen } from '../components/ui';
import { api, toNexoError, type TesterPlatform } from '../lib/api';
import { DEVICE_FIELD, TESTER_PLATFORMS } from '../lib/feedback';
import { useOwnManifest } from '../lib/webManifest';
import { colors, space } from '../theme/tokens';

/** Nabór testerów – publiczny formularz, bez zakładania konta. */
export default function Testers() {
  useOwnManifest('testy', 'Nexo Testy');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<TesterPlatform | null>(null);
  const [device, setDevice] = useState('');
  const [city, setCity] = useState('');
  const [motivation, setMotivation] = useState('');
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const ready = email.includes('@') && platform && device.trim().length > 0 && adult && consent;

  const send = async () => {
    if (!platform) return;
    setError(null);
    setBusy(true);
    try {
      await api.signupTester({ email, name, platform, device, city, motivation, consent: consent && adult });
      setDone(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Screen header="Testy" menu={false} footer={<><Button title="Gotowe" onPress={back} /><Footer /></>}>
        <T variant="title" accessibilityRole="header">Jesteś na liście.</T>
        <T variant="muted">Gdy ruszy kolejna tura testów, wyślemy zaproszenie na {email.trim().toLowerCase()}. Bez spamu – tylko wiadomości o testach.</T>
        <T variant="small">Chcesz się wypisać? Odpisz na dowolną wiadomość od nas, a usuniemy adres.</T>
      </Screen>
    );
  }

  return (
    <Screen
      header="Testy"
      menu={false}
      footer={<><Button title="Zapisz mnie" loading={busy} disabled={!ready} onPress={send} /><Button title="Wróć" variant="ghost" onPress={back} /></>}
    >
      <T variant="title" accessibilityRole="header">Zostań testerem.</T>
      <T variant="muted">Przed startem (1 kwietnia 2027) szukamy osób 18–35, które sprawdzą Nexo na swoim telefonie i powiedzą szczerze, co działa, a co nie.</T>
      <GlassCard style={{ gap: space.md }}>
        <Field label="E-mail" autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={200} value={email} onChangeText={setEmail} hint="Na ten adres wyślemy zaproszenie (TestFlight / Google Play)." />
        <Field label="Imię (opcjonalnie)" maxLength={60} value={name} onChangeText={setName} />
        <T variant="label">Na czym testujesz</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {TESTER_PLATFORMS.map((p) => <Chip key={p.id} small label={p.label} selected={platform === p.id} onPress={() => setPlatform(p.id)} />)}
        </View>
        {platform ? (
          <Field label={DEVICE_FIELD[platform].label} maxLength={80} value={device} onChangeText={setDevice} placeholder={DEVICE_FIELD[platform].placeholder} />
        ) : null}
        <Field label="Miasto (opcjonalnie)" maxLength={60} value={city} onChangeText={setCity} />
        <Field label="Dlaczego chcesz testować? (opcjonalnie)" multiline maxLength={1000} value={motivation} onChangeText={setMotivation} />
      </GlassCard>
      <GlassCard style={{ gap: space.sm }}>
        <Checkbox label="Mam 18–35 lat" checked={adult} onChange={setAdult}><T>Mam 18–35 lat.</T></Checkbox>
        <Checkbox label="Zgoda na kontakt w sprawie testów" checked={consent} onChange={setConsent}>
          <T>Zgadzam się, żeby Nexo napisało do mnie w sprawie testów. Zgodę mogę wycofać w każdej chwili. <Link href="/legal/prywatnosc" style={{ color: colors.accent }}>Polityka prywatności</Link></T>
        </Checkbox>
      </GlassCard>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
