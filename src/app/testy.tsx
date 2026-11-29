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
  const router = useRouter();
  // Zgłoszenie problemu (z zrzutami ekranu) – jedyne przejście z naboru; „Wróć” w zgłoszeniu wraca tutaj.
  const report = <Button title="Zgłoś problem lub pomysł" variant="secondary" onPress={() => router.push('/menu/feedback')} />;
  useOwnManifest('testy', 'Nexo Testy');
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

  const ready = name.trim().length > 0 && platform && device.trim().length > 0 && adult && consent;

  const send = async () => {
    if (!platform) return;
    setError(null);
    setBusy(true);
    try {
      await api.signupTester({ name, platform, device, city, motivation, consent: consent && adult });
      setDone(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Screen header="Testy" menu={false} footer={<Footer />}>
        <T variant="title" accessibilityRole="header">Jesteś na liście.</T>
        <T variant="muted">Dzięki! Informację o kolejnej turze testów dostaniesz tam, gdzie zobaczyłeś/aś ten nabór.</T>
        <T variant="muted">Coś nie działa albo masz pomysł? Napisz – możesz dołączyć zrzuty ekranu.</T>
        {report}
      </Screen>
    );
  }

  return (
    <Screen
      header="Testy"
      menu={false}
      // Nabór to osobna strona: bez menu i bez przycisku powrotu do aplikacji (zamknięte testy).
      footer={<><Button title="Zapisz mnie" loading={busy} disabled={!ready} onPress={send} />{report}<Footer /></>}
    >
      <T variant="title" accessibilityRole="header">Zostań testerem.</T>
      <T variant="muted">Przed startem (1 kwietnia 2027) szukamy osób 18–35, które sprawdzą Nexo na swoim telefonie i powiedzą szczerze, co działa, a co nie.</T>
      <GlassCard style={{ gap: space.md }}>
        <Field label="Imię" maxLength={60} value={name} onChangeText={setName} autoComplete="given-name" />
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
        <Checkbox label="Zgoda na zapis do testów" checked={consent} onChange={setConsent}>
          <T>Zgadzam się na zapisanie podanych danych na liście testerów Nexo. Mogę poprosić o ich usunięcie w każdej chwili. <Link href="/legal/prywatnosc" style={{ color: colors.accent }}>Polityka prywatności</Link></T>
        </Checkbox>
      </GlassCard>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
