import { Link, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { T } from '../components/Text';
import { ErrorText, Field, Footer, Screen } from '../components/ui';
import { api, toNexoError, type TesterChat, type TesterChatMessage, type TesterPlatform } from '../lib/api';
import { Avatar, TesterChatInput, TesterChatList } from '../components/TesterChat';
import { Icon } from '../components/Icon';
import { PushCard } from '../components/PushCard';
import { SettingsSheet } from '../components/SettingsSheet';
import { TestyHero } from '../components/TestyHero';
import { GoldButton, Group, GroupNote, GroupTitle, InputRow, Segmented, SwitchRow, TextLink } from '../components/IosForm';
import { DEVICE_FIELD, TESTER_PLATFORMS } from '../lib/feedback';
import { normalizeTesterNick } from '../../shared/testerNick.ts';
import { useOwnManifest } from '../lib/webManifest';
import { useKeyboardViewport } from '../lib/keyboardViewport';
import { useSession } from '../lib/session';
import { font, space } from '../theme/tokens';
import { GOLD_PALETTE } from '../theme/palette';
import { TESTY_PALETTE as colors, PaletteProvider } from '../theme/palette';

/** „Co będziesz testować?” – osobna strona poza aplikacją (public/o-nexo.html), więc pełne przejście, nie ekran routera. */
const openAbout = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign('/o-nexo');
  else void Linking.openURL('https://nexo-1sr.pages.dev/o-nexo');
};

const SEEN_KEY = 'nexo-czat-grupa-widziane';
/** null = ten telefon jeszcze nie otwierał listy – dawne wiadomości nie liczą się wtedy jako nowe. */
const readSeen = (): number | null => { try { const v = globalThis.localStorage?.getItem(SEEN_KEY); return v ? Number(v) || 0 : null; } catch { return null; } };
const writeSeen = (id: number) => { try { globalThis.localStorage?.setItem(SEEN_KEY, String(id)); } catch { /* tryb prywatny */ } };
const previewOf = (m: TesterChatMessage) => m.body.trim() || (m.photos?.length ? '📷 Zdjęcie' : '');
/** „14:05” dziś, „wczoraj”, „3 gru” – jak na liście czatów w Messengerze. */
function when(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86400000);
  if (diff === 0) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (diff === 1) return 'wczoraj';
  return `${d.getDate()} ${['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'][d.getMonth()]}`;
}

/** Wiersz listy czatów (10.12.2026): kółko, nazwa, ostatnia wiadomość, godzina, licznik nowych – nowe pogrubione. */
function ChatRow({ title, preview, time, unread, avatar, onPress, gold = false }: { title: string; preview: string; time?: string; unread: number; avatar: React.ReactNode; onPress: () => void; gold?: boolean }) {
  const fresh = unread > 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}${fresh ? `, nowe: ${unread}` : ''}. ${preview}`} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: pressed ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
      {avatar}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <T numberOfLines={1} style={{ flex: 1, fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: gold ? GOLD_PALETTE.accent2 : colors.text }}>{title}</T>
          <T style={{ fontFamily: fresh ? font.semibold : font.regular, fontSize: 12, lineHeight: 16, color: fresh ? colors.accent : colors.textMuted }}>{when(time)}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <T numberOfLines={1} style={{ flex: 1, fontFamily: fresh ? font.semibold : font.regular, fontSize: 14, lineHeight: 19, color: fresh ? colors.text : colors.textMuted }}>{preview}</T>
          {fresh ? (
            <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
              <T style={{ fontFamily: font.bold, fontSize: 11, lineHeight: 14, color: colors.textOnAccent }}>{unread > 9 ? '9+' : String(unread)}</T>
            </View>
          ) : null}
        </View>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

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
  // 10.12.2026 (prośba właściciela, jak w Messengerze): najpierw lista rozmów – „Czat testerów” i „Nexo · prywatnie” –
  // dotknięcie otwiera rozmowę na cały ekran, ‹ wraca do listy. Wcześniej przełącznik nad jednym okienkiem czatu (7.12.2026).
  const [open, setOpenRaw] = useState<'grupa' | 'prywatne' | null>(null);
  // Po dotknięciu (nie przy pierwszym wejściu) wyspa przechodzi płynnie: duża z pociągiem ↔ mała z ‹ (10.12.2026, z nagrania).
  const [switched, setSwitched] = useState(false);
  const setOpen = useCallback((v: 'grupa' | 'prywatne' | null) => {
    setSwitched(true);
    setOpenRaw(v);
  }, []);
  const [priv, setPriv] = useState<TesterChatMessage[]>([]);
  const [groupSeen, setGroupSeen] = useState(() => readSeen());
  const kb = useKeyboardViewport();
  const autoPrivate = useRef(false);
  const loadPrivate = useCallback(async (markRead = false) => {
    try {
      setPriv(await api.testerPrivate());
      if (markRead) await api.testerPrivateRead();
    } catch {
      // brak sieci – kolejne odświeżenie
    }
  }, []);
  // Nowa wiadomość od moderatora przy wejściu na stronę – od razu otwiera rozmowę prywatną (raz).
  useEffect(() => {
    if (chat && !autoPrivate.current) {
      autoPrivate.current = true;
      if ((chat.privateUnread ?? 0) > 0) setOpenRaw('prywatne');
    }
  }, [chat]);
  useEffect(() => {
    if (!chat) return undefined;
    const reading = open === 'prywatne';
    void loadPrivate(reading).then(() => (reading ? loadChat() : undefined));
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void loadPrivate(reading); }, reading ? 5000 : 15000);
    return () => clearInterval(timer);
  }, [open, !!chat, loadPrivate, loadChat]);
  // Wspólny czat: przeczytane do ostatniej wiadomości zapamiętuje ten telefon (serwer nie liczy nieprzeczytanych na grupie).
  const lastGroupId = chat?.messages.length ? chat.messages[chat.messages.length - 1].id : 0;
  useEffect(() => {
    if (!lastGroupId) return;
    if (groupSeen === null || (open === 'grupa' && lastGroupId > groupSeen)) { setGroupSeen(lastGroupId); writeSeen(lastGroupId); }
  }, [open, lastGroupId, groupSeen]);
  // Otwarta rozmowa zaczyna się od góry ekranu (lista mogła być przewinięta).
  useEffect(() => {
    if (Platform.OS === 'web') globalThis.scrollTo?.(0, 0);
  }, [open]);
  useEffect(() => {
    void loadChat();
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void loadChat(); }, 5000);
    return () => clearInterval(timer);
  }, [loadChat, done]);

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
    const settings = { onSettings: () => { setPwSaved(false); setAccount(true); }, settingsLabel: 'Konto testera: powiadomienia, hasło i wylogowanie' };
    const accountSheet = (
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
    );
    if (open) {
      const group = open === 'grupa';
      const input = !group
        ? <TesterChatInput key="prywatne" photos placeholder="Wiadomość do Nexo…" onSend={async (body, photos) => { await api.testerPrivateSend(body, photos); await loadPrivate(true); }} />
        : chat.muted
        ? <T variant="small" style={{ textAlign: 'center' }}>Moderator wyłączył Ci pisanie na wspólnym czacie. Nadal możesz czytać, pisać prywatnie do Nexo i wysyłać zgłoszenia.</T>
        : <TesterChatInput key="grupa" photos onSend={async (body, photos) => { await api.testerSend(body, photos); await loadChat(); }} />;
      const pinned = Platform.OS === 'web' && kb.open;
      return (
        <View style={pinned ? ({ position: 'fixed', left: 0, right: 0, top: kb.top, height: kb.height } as object) : { flex: 1 }}>
        {/* 10.12.2026 (drugie nagranie właściciela – nad klawiaturą Safari zostaje ok. 320 px): w rozmowie zwykła wyspa z ‹ i nazwą czatu,
            bez dużej wyspy z pociągiem i bez osobnego nagłówka – jak w Messengerze. Pociąg zostaje na liście czatów.
            Trzecie nagranie: przy klawiaturze cały ekran rozmowy przyklejony do widocznej części (useKeyboardViewport). */}
        <Screen scroll={false} keyboardOpen={pinned} header={group ? 'Czat testerów' : 'Nexo · prywatnie'} menu={false} onBack={() => setOpen(null)} islandFrom={switched ? 'large' : undefined} {...settings} footer={input}>
          <ErrorText>{error}</ErrorText>
          {/* 10.12.2026 (z nagrania): stoją wyspa, nagłówek i pole wiadomości, przewijają się tylko wiadomości – też przy klawiaturze */}
          <View style={{ flex: 1, minHeight: 0 }}>
          {group ? (
            <TesterChatList
              key="grupa"
              messages={chat.messages}
              me="tester"
              fill
              onDeleteOwn={(m) => {
                const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość? Zniknie u wszystkich.');
                if (ok) void api.testerDeleteMessage(m.id).then(loadChat).catch((e) => setError(toNexoError(e).message));
              }}
            />
          ) : priv.length ? (
            <TesterChatList
              key="prywatne"
              messages={priv}
              me="tester"
              fill
              onDeleteOwn={(m) => {
                const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość?');
                if (ok) void api.testerPrivateDelete(m.id).then(() => loadPrivate(true)).catch((e) => setError(toNexoError(e).message));
              }}
            />
          ) : <T variant="muted" style={{ textAlign: 'center', paddingVertical: space.xl }}>Napisz do zespołu Nexo – tę rozmowę widzisz tylko Ty i my.</T>}
          </View>
          {accountSheet}
        </Screen>
        </View>
      );
    }
    const lastGroup = chat.messages[chat.messages.length - 1];
    const lastPriv = priv[priv.length - 1];
    const groupUnread = chat.messages.filter((m) => m.id > (groupSeen ?? Infinity) && !m.mine).length;
    return (
      <Screen bigIsland header="Testy" menu={false} islandFrom={switched ? 'small' : undefined} {...settings}>
        <T variant="title" accessibilityRole="header">{`Cześć, ${chat.name}.`}</T>
        <T variant="muted">{chat.joined
          ? 'Masz już konto w aplikacji. Testuj śmiało – a gdy coś nie działa, zgłoś to ze zrzutem albo nagraniem ekranu.'
          : 'Jesteś na liście testerów. Kod dostępu do założenia konta dostaniesz 1 stycznia – wpiszesz go po „Otwórz aplikację”.'}</T>
        {openApp}
        {report}
        <GlassCard padded={false} style={{ paddingVertical: space.sm }}>
          <T variant="label" style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xs }}>Czaty</T>
          <ChatRow
            title="Czat testerów"
            preview={lastGroup ? `${lastGroup.mine ? 'Ty' : lastGroup.author ?? (lastGroup.from === 'admin' ? 'Nexo' : 'Tester')}: ${previewOf(lastGroup)}` : 'Nikt jeszcze nie napisał'}
            time={lastGroup?.createdAt}
            unread={groupUnread}
            avatar={<Avatar name="Czat" nexo={false} group size={52} />}
            onPress={() => setOpen('grupa')}
          />
          <View style={{ height: 1, marginLeft: space.lg + 52 + space.md, backgroundColor: colors.glassBorder }} />
          <ChatRow
            title="Nexo · prywatnie"
            preview={lastPriv ? `${lastPriv.mine ? 'Ty' : 'Nexo'}: ${previewOf(lastPriv)}` : 'Tylko Ty i zespół Nexo – napisz, jeśli wolisz na osobności'}
            time={lastPriv?.createdAt}
            unread={chat.privateUnread ?? 0}
            gold
            avatar={<Avatar name="Nexo" nexo size={52} />}
            onPress={() => setOpen('prywatne')}
          />
        </GlassCard>
        {accountSheet}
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
