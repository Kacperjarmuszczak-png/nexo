import { Link, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { T } from '../components/Text';
import { Checkbox, Chip, ErrorText, Field, Footer, Screen } from '../components/ui';
import { api, toNexoError, type TesterChat, type TesterPlatform } from '../lib/api';
import { TesterChatInput, TesterChatList } from '../components/TesterChat';
import { PushCard } from '../components/PushCard';
import { SettingsSheet } from '../components/SettingsSheet';
import { TestyHero } from '../components/TestyHero';
import { DEVICE_FIELD, TESTER_PLATFORMS } from '../lib/feedback';
import { normalizeTesterNick } from '../../shared/testerNick.ts';
import { useOwnManifest } from '../lib/webManifest';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { GOLD_PALETTE as colors, PaletteProvider } from '../theme/palette';

/** „Co będziesz testować?” – osobna strona poza aplikacją (public/o-nexo.html), więc pełne przejście, nie ekran routera. */
const openAbout = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign('/o-nexo');
  else void Linking.openURL('https://nexo-1sr.pages.dev/o-nexo');
};

/** Nabór testerów – publiczny formularz, bez zakładania konta. */
export default function Testers() {
  return <PaletteProvider value={colors}><TestersInner /></PaletteProvider>;
}

function TestersInner() {
  const router = useRouter();
  // Po zapisie: przejście do aplikacji i zgłoszenie błędu (opis + zdjęcie lub nagranie); „Wróć” wraca tutaj.
  const report = <Button title="Zgłoś błąd lub pomysł" variant="secondary" onPress={() => router.push('/menu/feedback')} />;
  const openApp = <Button title="Otwórz aplikację" onPress={() => router.push('/')} />;
  useOwnManifest('testy', 'Nexo Testy');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  // wejście do istniejącego zapisu (inne urządzenie)
  const [loginMode, setLoginMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwSaved, setPwSaved] = useState(false);
  // „Konto testera” (5.12.2026, wariant 1): hasło i wylogowanie pod ikoną ustawień w wyspie, nie na ekranie czatu
  const [account, setAccount] = useState(false);
  const [platform, setPlatform] = useState<TesterPlatform | null>(null);
  const [device, setDevice] = useState('');
  const [city, setCity] = useState('');
  const [motivation, setMotivation] = useState('');
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Wspólny czat testerów: po zapisie telefon pamięta przepustkę (albo wejście imieniem i hasłem).
  const [chat, setChat] = useState<TesterChat | null | undefined>(undefined);
  const loadChat = useCallback(async () => {
    try {
      setChat(await api.testerChat());
    } catch {
      // brak sieci – spróbujemy przy kolejnym odświeżeniu
    }
  }, []);
  useEffect(() => {
    void loadChat();
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void loadChat(); }, 5000);
    return () => clearInterval(timer);
  }, [loadChat, done]);

  // 6.12.2026: po wejściu strona sama zjeżdża do czatu (okienko czatu otwiera się na najnowszych wiadomościach)
  const chatShown = !!chat;
  useEffect(() => {
    if (!chatShown || Platform.OS !== 'web') return undefined;
    const timer = setTimeout(() => {
      const el = globalThis.document?.getElementById('testy-czat');
      if (!el) return;
      el.style.scrollMarginTop = '84px';
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 300);
    return () => clearTimeout(timer);
  }, [chatShown]);

  const nick = normalizeTesterNick(name);
  // Zalogowany w aplikacji? Konto połączone z zapisem wchodzi do czatu bez hasła (4.12.2026 – po przypadkowym wylogowaniu).
  const { me } = useSession();
  const fromAccount = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.testerFromAccount();
      await loadChat();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const accountEntry = me ? (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Masz konto w aplikacji</T>
      <T variant="small">{`Konto: ${me.displayName ?? 'bez imienia'}. Jeśli to konto testera, wejdziesz do czatu bez hasła.`}</T>
      <Button title="Wejdź kontem z aplikacji" variant="secondary" loading={busy} onPress={fromAccount} />
    </GlassCard>
  ) : null;
  const ready = !!nick && password.length >= 6 && platform && device.trim().length > 0 && adult && consent;

  const send = async () => {
    if (!platform) return;
    setError(null);
    setBusy(true);
    try {
      await api.signupTester({ name: nick ?? name, password, platform, device, city, motivation, consent: consent && adult });
      setDone(true);
      await loadChat();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (chat) {
    return (
      <Screen header="Testy" menu={false} onSettings={() => { setPwSaved(false); setAccount(true); }} settingsLabel="Konto testera: powiadomienia, hasło i wylogowanie" footer={chat.muted
        ? <T variant="small" style={{ textAlign: 'center' }}>Moderator wyłączył Ci pisanie na czacie. Nadal możesz czytać i wysyłać zgłoszenia.</T>
        : <TesterChatInput photos onSend={async (body, photos) => { await api.testerSend(body, photos); await loadChat(); }} />}>
        <T variant="title" accessibilityRole="header">{`Cześć, ${chat.name}.`}</T>
        <T variant="muted">{chat.joined
          ? 'Masz już konto w aplikacji. Testuj śmiało – a gdy coś nie działa, zgłoś to ze zrzutem albo nagraniem ekranu.'
          : 'Jesteś na liście testerów. Kod dostępu do założenia konta dostaniesz 1 stycznia – wpiszesz go po „Otwórz aplikację”.'}</T>
        {openApp}
        {report}
        <GlassCard nativeID="testy-czat" style={{ gap: space.md }}>
          <T variant="label">Czat testerów</T>
          <T variant="small">Wspólna rozmowa wszystkich testerów i zespołu Nexo – każdy widzi każdą wiadomość. 📷 obok pola dodaje zdjęcia (np. zrzuty ekranu) – przed wysłaniem zobaczysz podgląd i możesz dopisać tekst. Dotknij swojej wiadomości, żeby ją usunąć.</T>
          <ErrorText>{error}</ErrorText>
          <TesterChatList
            messages={chat.messages}
            me="tester"
            reserve={320}
            onDeleteOwn={(m) => {
              const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość? Zniknie u wszystkich.');
              if (ok) void api.testerDeleteMessage(m.id).then(loadChat).catch((e) => setError(toNexoError(e).message));
            }}
          />
        </GlassCard>
        <SettingsSheet visible={account} onClose={() => setAccount(false)}>
              <T variant="label">{`Konto testera · ${chat.name}`}</T>
              {/* Powiadomienia też tutaj (5.12.2026, prośba właściciela) – ekran czatu bez dodatkowych kart. */}
              <PushCard place="tester" bare />
              <View style={{ height: 1, backgroundColor: colors.glassBorder, marginVertical: space.xs }} />
              {/* Zawsze można zmienić hasło – np. na własne po haśle tymczasowym od moderatora. */}
              <T variant="label">{chat.hasPassword ? 'Zmień hasło' : 'Ustaw hasło'}</T>
              <T variant="small">{`Z hasłem wejdziesz do tego czatu na innym telefonie albo po wylogowaniu (nick ${chat.name} + hasło).`}</T>
              <Field label="Nowe hasło (min. 6 znaków)" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" maxLength={100} value={newPassword} onChangeText={setNewPassword} />
              <Button title="Zapisz hasło" variant="secondary" disabled={newPassword.length < 6} onPress={async () => { try { await api.testerSetPassword(newPassword); setNewPassword(''); setPwSaved(true); await loadChat(); } catch (e) { setError(toNexoError(e).message); } }} />
              {pwSaved ? <T variant="small" style={{ color: colors.success }}>Hasło zapisane.</T> : null}
              <ErrorText>{error}</ErrorText>
              <Button title="Wyloguj z czatu na tym urządzeniu" variant="ghost" onPress={async () => { setAccount(false); await api.testerLogout(); setChat(null); setDone(false); }} />
              <Button title="Zamknij" variant="ghost" onPress={() => { setAccount(false); setPwSaved(false); }} />
        </SettingsSheet>
      </Screen>
    );
  }

  const login = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.testerLogin(normalizeTesterNick(name) ?? name.trim(), password);
      await loadChat();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (!chat && loginMode) {
    return (
      <Screen
        header="Testy"
        menu={false}
        footer={<><Button title="Wejdź" loading={busy} disabled={!name.trim() || password.length < 6} onPress={login} /><Button title="Nie mam zapisu – zapisz mnie" variant="ghost" onPress={() => { setLoginMode(false); setError(null); }} /></>}
      >
        <T variant="title" accessibilityRole="header">Masz już zapis?</T>
        <T variant="muted">Wpisz nick i hasło z zapisu do testów – wejdziesz do czatu testerów.</T>
        <GlassCard style={{ gap: space.md }}>
          <Field
            label="Nick z zapisu (np. WiktoriaN20)" placeholder="np. WiktoriaN20" maxLength={60} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false}
            hint={nick ? `Twój nick: ${nick}` : 'Imię, pierwsza litera nazwiska i wiek razem, np. WiktoriaN20.'}
          />
          <Field
            label="Hasło z zapisu" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" maxLength={100} value={password} onChangeText={setPassword} onSubmitEditing={login}
            hint="To samo hasło co przy zapisie (min. 6 znaków). Wielkość liter ma znaczenie."
          />
        </GlassCard>
        <ErrorText>{error}</ErrorText>
        <T variant="small">Nie pamiętasz hasła? Napisz do moderatora Nexo – ustawi Ci nowe. Wielkość liter i spacje w nicku nie mają znaczenia.</T>
        {accountEntry}
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen header="Testy" menu={false} footer={<Footer />}>
        <T variant="title" accessibilityRole="header">Jesteś na liście.</T>
        <T variant="muted">Dzięki! Kod dostępu dostaniesz 1 stycznia na czacie testerów.</T>
        {openApp}
        {report}
      </Screen>
    );
  }

  return (
    <Screen
      header="Testy"
      menu={false}
      // Nabór to osobna strona: bez menu i bez przycisku powrotu do aplikacji (zamknięte testy).
      footer={<><Button title="Zapisz się do testów" loading={busy} disabled={!ready} onPress={send} /><Footer /></>}
    >
      {/* 6.12.2026: wejście w stylu B (wizualizacja jak na /o-nexo) – zamiast samego nagłówka „Zostań testerem.” */}
      <TestyHero />
      <Button title="Zobacz, jak działa Nexo" variant="secondary" onPress={openAbout} />
      <T variant="label" style={{ marginTop: space.md }}>Twój zapis</T>
      <GlassCard style={{ gap: space.md }}>
        <Field
          label="Nick: imię + pierwsza litera nazwiska + wiek"
          placeholder="np. WiktoriaN20"
          maxLength={40} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false}
          hint={!name.trim() ? 'Imię, pierwsza litera nazwiska i wiek (18–35) razem, np. WiktoriaN20.' : nick ? `Twój nick: ${nick}` : 'Jeszcze nie pasuje – wpisz imię, literę nazwiska i wiek, np. WiktoriaN20.'}
        />
        <Field label="Hasło (min. 6 znaków)" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" maxLength={100} value={password} onChangeText={setPassword} hint="Min. 6 znaków. Zapamiętaj je – nickiem (np. WiktoriaN20) i tym hasłem wejdziesz do czatu testerów na innym telefonie albo po wylogowaniu." />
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
      <Button title="Masz już zapis? Wejdź nickiem i hasłem" variant="ghost" onPress={() => { setLoginMode(true); setError(null); }} />
      {accountEntry}
    </Screen>
  );
}
