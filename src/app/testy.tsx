import { Link, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { T } from '../components/Text';
import { ErrorText, Field, Footer, Screen, headerSpace } from '../components/ui';
import { api, toNexoError, type TesterChat, type TesterChatMessage, type TesterPlatform } from '../lib/api';
import { TesterChatInput, TesterChatList } from '../components/TesterChat';
import { PushCard } from '../components/PushCard';
import { SettingsSheet } from '../components/SettingsSheet';
import { TestyHero } from '../components/TestyHero';
import { GoldButton, Group, GroupNote, GroupTitle, InputRow, Segmented, SwitchRow, TextLink } from '../components/IosForm';
import { DEVICE_FIELD, TESTER_PLATFORMS } from '../lib/feedback';
import { normalizeTesterNick } from '../../shared/testerNick.ts';
import { useOwnManifest } from '../lib/webManifest';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { TESTY_PALETTE as colors, PaletteProvider } from '../theme/palette';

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
      // brak sieci – spróbujemy przy kolejnym odświeżeniu (przy starcie pokażemy zapis zamiast pustego ekranu)
      setChat((c) => (c === undefined ? null : c));
    }
  }, []);
  // 7.12.2026: rozmowa prywatna z moderatorem obok wspólnego czatu (przełącznik nad okienkiem czatu)
  const [tab, setTab] = useState<'grupa' | 'prywatne'>('grupa');
  const [priv, setPriv] = useState<TesterChatMessage[]>([]);
  const autoPrivate = useRef(false);
  const loadPrivate = useCallback(async () => {
    try {
      setPriv(await api.testerPrivate());
      await api.testerPrivateRead();
    } catch {
      // brak sieci – kolejne odświeżenie
    }
  }, []);
  // Nowa wiadomość od moderatora przy wejściu na stronę – od razu otwiera rozmowę prywatną (raz).
  useEffect(() => {
    if (chat && !autoPrivate.current) {
      autoPrivate.current = true;
      if ((chat.privateUnread ?? 0) > 0) setTab('prywatne');
    }
  }, [chat]);
  useEffect(() => {
    if (tab !== 'prywatne' || !chat) return undefined;
    void loadPrivate().then(loadChat);
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void loadPrivate(); }, 5000);
    return () => clearInterval(timer);
  }, [tab, !!chat, loadPrivate, loadChat]);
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
      el.style.scrollMarginTop = `${headerSpace(0, true)}px`; // pod dużą wyspą (10.12.2026)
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

  // Start (6.12.2026, z nagrania właściciela): dopóki nie wiadomo, czy telefon ma zapis, pusty ekran –
  // inaczej przez chwilę migał formularz zapisu, zanim pojawił się czat.
  if (chat === undefined) return <Screen bigIsland header="Testy" menu={false}>{null}</Screen>;

  if (chat) {
    return (
      <Screen bigIsland glassFooter header="Testy" menu={false} onSettings={() => { setPwSaved(false); setAccount(true); }} settingsLabel="Konto testera: powiadomienia, hasło i wylogowanie" footer={tab === 'prywatne'
        ? <TesterChatInput key="prywatne" photos placeholder="Wiadomość do Nexo…" onSend={async (body, photos) => { await api.testerPrivateSend(body, photos); await loadPrivate(); }} />
        : chat.muted
        ? <T variant="small" style={{ textAlign: 'center' }}>Moderator wyłączył Ci pisanie na wspólnym czacie. Nadal możesz czytać, pisać prywatnie do Nexo i wysyłać zgłoszenia.</T>
        : <TesterChatInput key="grupa" photos onSend={async (body, photos) => { await api.testerSend(body, photos); await loadChat(); }} />}>
        <T variant="title" accessibilityRole="header">{`Cześć, ${chat.name}.`}</T>
        <T variant="muted">{chat.joined
          ? 'Masz już konto w aplikacji. Testuj śmiało – a gdy coś nie działa, zgłoś to ze zrzutem albo nagraniem ekranu.'
          : 'Jesteś na liście testerów. Kod dostępu do założenia konta dostaniesz 1 stycznia – wpiszesz go po „Otwórz aplikację”.'}</T>
        {openApp}
        {report}
        <GlassCard nativeID="testy-czat" style={{ gap: space.md }}>
          <Segmented
            label="Rozmowa"
            value={tab}
            onChange={setTab}
            options={[
              { id: 'grupa', label: 'Wspólny czat' },
              { id: 'prywatne', label: tab !== 'prywatne' && (chat.privateUnread ?? 0) > 0 ? `Prywatnie · ${chat.privateUnread} nowe` : 'Prywatnie z Nexo' },
            ]}
          />
          {tab === 'grupa' ? (
            <>
              <T variant="label">Czat testerów</T>
              <T variant="small">Wspólna rozmowa wszystkich testerów i zespołu Nexo – każdy widzi każdą wiadomość. 📷 obok pola dodaje zdjęcia (np. zrzuty ekranu) – przed wysłaniem zobaczysz podgląd i możesz dopisać tekst. Dotknij swojej wiadomości, żeby ją usunąć.</T>
              <ErrorText>{error}</ErrorText>
              <TesterChatList
                key="grupa"
                messages={chat.messages}
                me="tester"
                reserve={444}
                onDeleteOwn={(m) => {
                  const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość? Zniknie u wszystkich.');
                  if (ok) void api.testerDeleteMessage(m.id).then(loadChat).catch((e) => setError(toNexoError(e).message));
                }}
              />
            </>
          ) : (
            <>
              <T variant="label">Prywatnie z Nexo</T>
              <T variant="small">Tę rozmowę widzisz tylko Ty i zespół Nexo – nikt z testerów jej nie zobaczy. Napisz, jeśli wolisz coś zgłosić albo zapytać na osobności.</T>
              <ErrorText>{error}</ErrorText>
              {priv.length ? (
                <TesterChatList
                  key="prywatne"
                  messages={priv}
                  me="tester"
                  reserve={444}
                  onDeleteOwn={(m) => {
                    const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość?');
                    if (ok) void api.testerPrivateDelete(m.id).then(loadPrivate).catch((e) => setError(toNexoError(e).message));
                  }}
                />
              ) : <T variant="muted" style={{ textAlign: 'center', paddingVertical: space.lg }}>Jeszcze nic tu nie ma.</T>}
            </>
          )}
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
      <Screen bigIsland
        header="Testy"
        menu={false}
        footer={<><GoldButton title="Wejdź" loading={busy} disabled={!name.trim() || password.length < 6} onPress={login} /><TextLink title="Nie mam zapisu – zapisz mnie" muted onPress={() => { setLoginMode(false); setError(null); }} /></>}
      >
        <T variant="title" accessibilityRole="header">Masz już zapis?</T>
        <T variant="muted">Wpisz nick i hasło z zapisu do testów – wejdziesz do czatu testerów.</T>
        <View style={{ gap: space.sm }}>
          <GroupTitle>Wejście</GroupTitle>
          <Group>
            <InputRow label="Nick" placeholder="WiktoriaN20" maxLength={60} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} />
            <InputRow label="Hasło" placeholder="z zapisu" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" maxLength={100} value={password} onChangeText={setPassword} onSubmitEditing={login} />
          </Group>
          <GroupNote tone={nick ? 'ok' : 'muted'}>{nick ? `Twój nick: ${nick}` : 'Imię, pierwsza litera nazwiska i wiek razem, np. WiktoriaN20. Wielkość liter i spacje nie mają znaczenia.'}</GroupNote>
        </View>
        <ErrorText>{error}</ErrorText>
        <T variant="small">Nie pamiętasz hasła? Napisz do moderatora Nexo – ustawi Ci nowe.</T>
        {accountEntry}
      </Screen>
    );
  }

  if (done) {
    return (
      <Screen bigIsland header="Testy" menu={false} footer={<Footer polish />}>
        <T variant="title" accessibilityRole="header">Jesteś na liście.</T>
        <T variant="muted">Dzięki! Kod dostępu dostaniesz 1 stycznia na czacie testerów.</T>
        {openApp}
        {report}
      </Screen>
    );
  }

  return (
    <Screen bigIsland
      header="Testy"
      menu={false}
      // Nabór to osobna strona: bez menu i bez przycisku powrotu do aplikacji (zamknięte testy).
      footer={<><GoldButton title="Zapisz się do testów" loading={busy} disabled={!ready} onPress={send} /><Footer polish /></>}
    >
      {/* 6.12.2026: wygląd B (wizualizacja jak na /o-nexo), formularz i przyciski w stylu A (grupy jak w ustawieniach iPhone'a) */}
      <TestyHero />
      <TextLink title="Zobacz, jak działa Nexo ›" onPress={openAbout} />
      <View style={{ gap: space.sm, marginTop: space.sm }}>
        <GroupTitle>Twój zapis</GroupTitle>
        <Group>
          <InputRow label="Nick" placeholder="WiktoriaN20" maxLength={40} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} />
          <InputRow label="Hasło" placeholder="min. 6 znaków" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" maxLength={100} value={password} onChangeText={setPassword} />
        </Group>
        <GroupNote tone={nick ? 'ok' : 'muted'}>{!name.trim() ? 'Nick: imię, pierwsza litera nazwiska i wiek (18–35) razem. Nickiem i hasłem wejdziesz też do czatu testerów na innym telefonie.' : nick ? `Twój nick: ${nick}` : 'Jeszcze nie pasuje – wpisz imię, literę nazwiska i wiek, np. WiktoriaN20.'}</GroupNote>
      </View>
      <View style={{ gap: space.sm }}>
        <GroupTitle>Na czym testujesz</GroupTitle>
        <Segmented label="Na czym testujesz" options={TESTER_PLATFORMS} value={platform} onChange={setPlatform} />
        <Group>
          <InputRow label={platform === 'web' ? 'Przegląd.' : 'Model'} placeholder={platform ? DEVICE_FIELD[platform].placeholder : 'najpierw wybierz wyżej'} editable={!!platform} maxLength={80} value={device} onChangeText={setDevice} />
          <InputRow label="Miasto" placeholder="opcjonalnie" maxLength={60} value={city} onChangeText={setCity} />
          <InputRow label="Dlaczego chcesz testować? (opcjonalnie)" multiline maxLength={1000} value={motivation} onChangeText={setMotivation} />
        </Group>
      </View>
      <Group>
        <SwitchRow label="Mam 18–35 lat" value={adult} onChange={setAdult}><T style={{ fontSize: 16 }}>Mam 18–35 lat</T></SwitchRow>
        <SwitchRow label="Zgoda na zapis do testów" value={consent} onChange={setConsent}>
          <T style={{ fontSize: 15, lineHeight: 21 }}>Zgoda na zapis na liście testerów (możesz poprosić o usunięcie w każdej chwili) · <Link href="/legal/prywatnosc" style={{ color: colors.accent }}>Prywatność</Link></T>
        </SwitchRow>
      </Group>
      <ErrorText>{error}</ErrorText>
      <TextLink title="Mam już zapis – wejdź nickiem" onPress={() => { setLoginMode(true); setError(null); }} />
      {accountEntry}
    </Screen>
  );
}
