import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, Pressable, Share, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { PushCard } from '../components/PushCard';
import { SettingsSheet } from '../components/SettingsSheet';
import { isVideoUrl, MediaThumb } from '../components/MediaThumb';
import { T } from '../components/Text';
import { Chip, ErrorText, Field, Footer, Row, Screen, ToggleRow } from '../components/ui';
import { api, toNexoError, type AdminToday, type LaunchChecklist, type VerificationItem, type FeedbackItem, type ModerationItem, type TesterChatMessage, type TesterCodeInfo, type TesterSignup } from '../lib/api';
import { REPORT_REASONS } from '../content/copy';
import { useOwnManifest } from '../lib/webManifest';
import { TesterChatInput, TesterChatList } from '../components/TesterChat';
import { FEEDBACK_KIND_LABEL, FEEDBACK_STATUSES, TESTER_PLATFORMS, timeAgo } from '../lib/feedback';
import { font, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors, PaletteProvider } from '../theme/palette';

type Tab = 'testerzy' | 'czat' | 'zgloszenia' | 'osoby' | 'zdjecia';
const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label])) as Record<string, string>;
const PLATFORM_LABEL = Object.fromEntries(TESTER_PLATFORMS.map((p) => [p.id, p.label])) as Record<string, string>;
const ACCOUNT_LABEL: Record<string, string> = { onboarding: 'w trakcie rejestracji', active: 'aktywne', paused: 'wstrzymane', suspended: 'zawieszone', banned: 'zablokowane' };

/**
 * Panel (uproszczony 3.12.2026): wspólny kod dla testerów z listą założonych nim kont, osoby zapisane do testów
 * (czy mają konto w aplikacji), wspólny czat testerów (z usuwaniem wiadomości i wyciszaniem), zgłoszenia błędów
 * (opis + zdjęcia / nagrania) i od 3.12.2026 zgłoszone osoby (moderacja kont: zablokuj / w porządku).
 */
export default function Admin() {
  return <PaletteProvider value={colors}><AdminInner /></PaletteProvider>;
}

type Run = (fn: () => Promise<void>) => Promise<void>;

function AdminInner() {
  useOwnManifest('panel', 'Nexo Panel');
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('testerzy');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [testers, setTesters] = useState<TesterSignup[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [code, setCode] = useState<TesterCodeInfo | null>(null);
  const [moderation, setModeration] = useState<ModerationItem[]>([]);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [today, setToday] = useState<AdminToday | null>(null);
  const [launch, setLaunch] = useState<LaunchChecklist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const ok = await api.admin.isModerator();
      setAllowed(ok);
      if (!ok) return;
      const [t, f, c, m, v, d, l] = await Promise.all([
        api.admin.listTesters(), api.admin.listFeedback(), api.admin.testerCode(), api.admin.listModeration(),
        api.admin.listVerifications(), api.admin.today(), api.admin.launchChecklist(),
      ]);
      setTesters(t);
      setFeedback(f);
      setCode(c);
      setModeration(m);
      setVerifications(v);
      setToday(d);
      setLaunch(l);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run: Run = async (fn) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const unlock = async () => {
    setError(null);
    setUnlocking(true);
    try {
      await api.admin.unlock(password);
      setPassword('');
      await load();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setUnlocking(false);
    }
  };

  if (allowed === false) {
    return (
      <Screen header="Panel" menu={false} footer={<><Button title="Odblokuj" loading={unlocking} disabled={!password} onPress={unlock} /><Button title="Wróć" variant="ghost" onPress={back} /></>}>
        <T variant="title" accessibilityRole="header">Panel moderatora.</T>
        <T variant="muted">Wpisz hasło panelu (ADMIN_KEY z ustawień Cloudflare). Zapamiętamy je tylko na tym urządzeniu.</T>
        <Field label="Hasło panelu" secureTextEntry autoCapitalize="none" autoCorrect={false} value={password} onChangeText={setPassword} onSubmitEditing={() => password && unlock()} />
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }

  const withAccount = testers.filter((t) => t.joined).length;
  const newReports = feedback.filter((f) => f.status === 'nowe').length;
  const openCases = moderation.filter((m) => m.status === 'open').length;

  return (
    <Screen header="Panel" menu={false} onSettings={() => setSettingsOpen(true)} settingsLabel="Ustawienia panelu: powiadomienia i blokada">
      {/* Zębatka w wyspie (5.12.2026): powiadomienia na telefon i blokada panelu – poza głównym widokiem. */}
      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <T variant="label">Ustawienia panelu</T>
        <PushCard place="admin" bare />
        {!api.demo ? (
          <>
            <View style={{ height: 1, backgroundColor: colors.glassBorder, marginVertical: space.xs }} />
            <Button title="Zablokuj panel na tym urządzeniu" variant="ghost" onPress={async () => { setSettingsOpen(false); await api.admin.lock(); setAllowed(false); }} />
          </>
        ) : null}
        <Button title="Zamknij" variant="ghost" onPress={() => setSettingsOpen(false)} />
      </SettingsSheet>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" accessibilityRole="header">Panel.</T>
        <Button title={loading ? '…' : 'Odśwież'} variant="secondary" onPress={load} style={{ minHeight: 40, paddingHorizontal: space.lg }} />
      </Row>
      {api.demo ? <T variant="small" style={{ color: colors.accent2 }}>Wersja demo · przykładowe wpisy, zmiany tylko na tym urządzeniu.</T> : null}
      {today ? <TodayCard data={today} /> : null}
      {code ? <TesterCodeCard info={code} run={run} /> : null}
      <Row style={{ gap: space.sm }}>
        <Stat label={`Testerzy · ${withAccount} z kontem`} value={testers.length} highlight={false} active={tab === 'testerzy'} onPress={() => setTab('testerzy')} />
        <Stat label="Czat" value={null} active={tab === 'czat'} onPress={() => setTab('czat')} />
      </Row>
      <Row style={{ gap: space.sm }}>
        <Stat label="Nowe błędy i pomysły" value={newReports} highlight={newReports > 0} active={tab === 'zgloszenia'} onPress={() => setTab('zgloszenia')} />
        <Stat label="Zgłoszone osoby" value={openCases} highlight={openCases > 0} active={tab === 'osoby'} onPress={() => setTab('osoby')} />
      </Row>
      <Row style={{ gap: space.sm }}>
        <Stat label="Weryfikacja zdjęć" value={verifications.length} highlight={verifications.length > 0} active={tab === 'zdjecia'} onPress={() => setTab('zdjecia')} />
      </Row>
      <ErrorText>{error}</ErrorText>
      {tab === 'testerzy' ? <TesterList items={testers} run={run} /> : null}
      {tab === 'czat' ? <GroupChat testers={testers} run={run} /> : null}
      {tab === 'zgloszenia' ? <FeedbackList items={feedback} run={run} /> : null}
      {tab === 'osoby' ? <ModerationList items={moderation} run={run} /> : null}
      {tab === 'zdjecia' ? <VerificationList items={verifications} run={run} /> : null}
      {launch ? <LaunchCard data={launch} run={run} /> : null}
      <Settings run={run} />
      <Button title="Wróć" variant="ghost" onPress={back} />
      <Footer />
    </Screen>
  );
}

function Stat({ label, value, active, highlight = false, onPress }: { label: string; value: number | null; active: boolean; highlight?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={value === null ? label : `${label}: ${value}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        flex: 1, minHeight: 72, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4,
        backgroundColor: active ? colors.accentSoft : colors.glass, borderWidth: active ? 1.5 : 1, borderColor: active ? colors.accent : colors.glassBorder,
      }}
    >
      <T style={{ fontFamily: font.bold, fontSize: 24, color: highlight ? colors.accent : colors.text }}>{value === null ? '💬' : value}</T>
      <T variant="small" style={{ fontSize: 12, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

function Empty({ children }: { children: string }) {
  return <GlassCard><T variant="muted" style={{ textAlign: 'center' }}>{children}</T></GlassCard>;
}

function Meta({ children }: { children: string }) {
  return <T variant="small" style={{ fontSize: 12 }}>{children}</T>;
}

function Badge({ label, tone = 'muted' }: { label: string; tone?: 'accent' | 'muted' | 'danger' | 'success' }) {
  const color = tone === 'accent' ? colors.accent : tone === 'danger' ? colors.danger : tone === 'success' ? colors.success : colors.textMuted;
  return (
    <View style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: color, paddingHorizontal: space.sm, paddingVertical: 2 }}>
      <T style={{ color, fontFamily: font.semibold, fontSize: 12 }}>{label}</T>
    </View>
  );
}

/* ---------------------------- Wspólny kod testerów ---------------------------- */

/** Gotowa wiadomość z kodem i linkiem, który sam wpisuje kod. */
function accessMessage(code: string) {
  const site = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://nexo-1sr.pages.dev';
  return `Kod dostępu do testów Nexo: ${code}\nZałóż konto (kod wpisze się sam): ${site}/auth/login?mode=signup&kod=${encodeURIComponent(code)}`;
}

/** Udostępnianie (iPhone / Android: Messenger, SMS…), a gdy go nie ma – kopiowanie. */
async function shareText(message: string): Promise<'shared' | 'copied'> {
  const nav = globalThis.navigator as (Navigator & { share?: (d: { text: string }) => Promise<void> }) | undefined;
  if (Platform.OS !== 'web') {
    await Share.share({ message }).catch(() => undefined);
    return 'shared';
  }
  if (nav?.share && typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
    try {
      await nav.share({ text: message });
      return 'shared';
    } catch {
      // anulowane – kopiujemy
    }
  }
  await nav?.clipboard?.writeText(message).catch(() => undefined);
  return 'copied';
}

/** Jeden kod dla wszystkich testerów (do podania 1 stycznia) i konta nim założone. */
function TesterCodeCard({ info, run }: { info: TesterCodeInfo; run: Run }) {
  const [done, setDone] = useState<'shared' | 'copied' | null>(null);
  const [showAll, setShowAll] = useState(false);
  const renew = () => {
    const ok = Platform.OS !== 'web' || globalThis.confirm?.('Utworzyć nowy kod? Stary przestanie działać (założone konta zostają).');
    if (ok) run(async () => { await api.admin.testerCode(true); setDone(null); });
  };
  const shown = showAll ? info.accounts : info.accounts.slice(0, 8);
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Kod dostępu dla testerów</T>
      <T variant="small">Jeden kod dla wszystkich – każdy może nim założyć konto. Podaj go testerom (np. 1 stycznia na czacie).</T>
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, padding: space.md, alignItems: 'center' }}>
        <T selectable style={{ fontFamily: font.bold, fontSize: 24, color: colors.accent, letterSpacing: 1.5 }}>{info.code}</T>
      </View>
      <Button title={done === 'copied' ? 'Skopiowano ✓' : 'Kopiuj / wyślij kod z linkiem'} variant="secondary" onPress={async () => setDone(await shareText(accessMessage(info.code)))} />
      <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
        <T style={{ fontFamily: font.semibold }}>{`Założone tym kodem: ${info.count}`}</T>
        <Meta>{`wszystkich kont: ${info.total}`}</Meta>
      </Row>
      {info.accounts.length === 0 ? <Meta>Nikt jeszcze nie założył konta tym kodem.</Meta> : null}
      {shown.map((a) => (
        <Row key={a.id} style={{ justifyContent: 'space-between', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingTop: space.sm }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>{a.name ?? 'Bez imienia'}</T>
            <Meta>{[ACCOUNT_LABEL[a.status] ?? a.status, a.testerName ? `z zapisu: ${a.testerName}` : null, timeAgo(a.createdAt)].filter(Boolean).join(' · ')}</Meta>
          </View>
          <Badge label={a.status === 'active' ? 'Aktywne' : 'Rejestracja'} tone={a.status === 'active' ? 'success' : 'muted'} />
        </Row>
      ))}
      {info.accounts.length > 8 ? <Button title={showAll ? 'Zwiń' : `Pokaż wszystkie (${info.accounts.length})`} variant="ghost" onPress={() => setShowAll(!showAll)} /> : null}
      <Button title="Nowy kod (stary przestanie działać)" variant="ghost" onPress={renew} />
    </GlassCard>
  );
}

/* ---------------------------- Testerzy ---------------------------- */

function TesterList({ items, run }: { items: TesterSignup[]; run: Run }) {
  const [filter, setFilter] = useState<'all' | 'yes' | 'no'>('all');
  // Nowe hasło (4.12.2026): pokazane tylko tutaj, raz – moderator przekazuje je testerowi, który zapomniał swojego.
  const [passwords, setPasswords] = useState<Record<number, string>>({});
  const shown = items.filter((t) => filter === 'all' || (filter === 'yes') === !!t.joined);
  const yes = items.filter((t) => t.joined).length;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label={`Wszyscy · ${items.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip small label={`Mają konto · ${yes}`} selected={filter === 'yes'} onPress={() => setFilter('yes')} />
        <Chip small label={`Bez konta · ${items.length - yes}`} selected={filter === 'no'} onPress={() => setFilter('no')} />
      </View>
      <T variant="small">„Ma konto” – konto założone na tym samym telefonie co zapis do testów (albo tester wszedł na /testy, będąc zalogowanym w aplikacji).</T>
      {shown.length === 0 ? <Empty>Brak osób w tym widoku.</Empty> : shown.map((t) => (
        <GlassCard key={t.id} style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
            <T style={{ fontFamily: font.semibold, flexShrink: 1 }} selectable>{t.name}</T>
            {t.joined ? <Badge label={t.accountName && t.accountName !== t.name ? `Ma konto · ${t.accountName}` : 'Ma konto'} tone="success" /> : <Badge label="Bez konta" />}
          </Row>
          {t.muted ? <View style={{ alignSelf: 'flex-start' }}><Badge label="Wyciszony na czacie" tone="danger" /></View> : null}
          <Meta>{[PLATFORM_LABEL[t.platform] ?? t.platform, t.device, t.city, `zapis ${timeAgo(t.createdAt)}`].filter(Boolean).join(' · ')}</Meta>
          {t.motivation ? <T variant="muted">„{t.motivation}”</T> : null}
          {passwords[t.id] ? (
            <T selectable style={{ fontFamily: font.semibold }}>{`Nowe hasło: ${passwords[t.id]} – przekaż je osobie (nick ${t.name}). Po wejściu może je zmienić na własne.`}</T>
          ) : null}
          <Row style={{ justifyContent: 'flex-end', gap: space.sm, flexWrap: 'wrap' }}>
          <Button
            title="Nowe hasło"
            variant="ghost"
            style={{ minHeight: 36, paddingHorizontal: space.sm }}
            onPress={() => {
              const ok = Platform.OS !== 'web' || globalThis.confirm?.(`Ustawić nowe hasło dla ${t.name}? Dotychczasowe przestanie działać.`);
              if (ok) void run(async () => { const pw = await api.admin.resetTesterPassword(t.id); setPasswords((all) => ({ ...all, [t.id]: pw })); });
            }}
          />
          <Button
            title={t.muted ? 'Przywróć pisanie' : 'Wycisz na czacie'}
            variant="ghost"
            style={{ minHeight: 36, paddingHorizontal: space.sm }}
            onPress={() => run(() => api.admin.muteTester(t.id, !t.muted))}
          />
          <Button
            title="Usuń z zapisu"
            variant="ghost"
            style={{ minHeight: 36, paddingHorizontal: space.sm }}
            onPress={() => {
              const ok = Platform.OS !== 'web' || globalThis.confirm?.(`Usunąć ${t.name} z zapisu do testów? Znikną też wiadomości tej osoby na czacie. Konto w aplikacji zostaje.`);
              if (ok) run(() => api.admin.deleteTester(t.id));
            }}
          />
          </Row>
        </GlassCard>
      ))}
    </>
  );
}

/* ---------------------------- Czat testerów ---------------------------- */

function GroupChat({ testers, run }: { testers: TesterSignup[]; run: Run }) {
  const muted = new Set(testers.filter((t) => t.muted).map((t) => t.id));
  const [messages, setMessages] = useState<TesterChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setMessages(await api.admin.groupChat());
    } catch (e) {
      setError(toNexoError(e).message);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void load(); }, 5000);
    return () => clearInterval(timer);
  }, [load]);
  // 6.12.2026: po dotknięciu „Czat” strona sama zjeżdża do czatu (bez przewijania przez kartę „Dziś” i kod)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = globalThis.document?.getElementById('panel-czat');
    if (!el) return;
    el.style.scrollMarginTop = '96px';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  return (
    <GlassCard nativeID="panel-czat" style={{ gap: space.md }}>
      <T variant="label">Czat testerów</T>
      <T variant="small">Wszyscy zapisani do testów piszą tu razem i widzą każdą wiadomość. Twoje wiadomości podpisane są „Nexo”. Pod wiadomościami: „Usuń” (znika u wszystkich) i „Wycisz” (osoba dalej czyta, ale nie pisze).</T>
      <TesterChatList
        messages={messages}
        me="admin"
        reserve={470}
        moderate={{
          muted,
          onDelete: (m) => {
            const ok = Platform.OS !== 'web' || globalThis.confirm?.('Usunąć tę wiadomość u wszystkich?');
            if (ok) void api.admin.deleteGroupMessage(m.id).then(load).catch((e) => setError(toNexoError(e).message));
          },
          onMute: (m, mute) => {
            const ok = !mute || Platform.OS !== 'web' || globalThis.confirm?.(`Wyciszyć ${m.author ?? 'tę osobę'}? Będzie czytać czat, ale nie napisze nic, dopóki nie przywrócisz pisania.`);
            if (ok && m.testerId != null) void run(() => api.admin.muteTester(m.testerId!, mute));
          },
        }}
      />
      <TesterChatInput onSend={async (body) => { await api.admin.groupSend(body); await load(); }} />
      <ErrorText>{error}</ErrorText>
    </GlassCard>
  );
}

/* ---------------------------- Zgłoszenia błędów ---------------------------- */

function FeedbackList({ items, run }: { items: FeedbackItem[]; run: Run }) {
  const [filter, setFilter] = useState<FeedbackItem['status'] | 'all'>('nowe');
  const shown = items.filter((i) => filter === 'all' || i.status === filter);
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label={`Wszystkie · ${items.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        {FEEDBACK_STATUSES.map((s) => <Chip key={s.id} small label={`${s.label} · ${items.filter((i) => i.status === s.id).length}`} selected={filter === s.id} onPress={() => setFilter(s.id)} />)}
      </View>
      {shown.length === 0 ? <Empty>Brak zgłoszeń w tym widoku.</Empty> : shown.map((item) => (
        <GlassCard key={item.id} style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Badge label={FEEDBACK_KIND_LABEL[item.kind] ?? item.kind} tone={item.kind === 'blad' || item.kind === 'konto' ? 'danger' : 'accent'} />
            <Meta>{timeAgo(item.createdAt)}</Meta>
          </Row>
          <T selectable>{item.message}</T>
          {item.photos?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {item.photos.map((uri, i) => {
                const video = isVideoUrl(uri);
                return <MediaThumb key={uri} uri={uri} video={video} width={video ? 150 : 84} height={video ? 200 : 112} label={`${video ? 'Nagranie' : 'Zdjęcie'} ${i + 1}`} />;
              })}
            </View>
          ) : <Meta>Bez zdjęć i nagrań (zgłoszenie sprzed 3.12.2026 albo plik nie doszedł).</Meta>}
          <Meta>{[`#${item.id}`, item.testerName ? `tester: ${item.testerName}` : item.fromUser ? 'zalogowana osoba' : null, item.platform, item.appVersion && `v${item.appVersion}`].filter(Boolean).join(' · ')}</Meta>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {FEEDBACK_STATUSES.map((s) => (
              <Chip key={s.id} small label={s.label} selected={item.status === s.id} onPress={() => run(() => api.admin.setFeedbackStatus(item.id, s.id, item.notes ?? ''))} />
            ))}
          </View>
        </GlassCard>
      ))}
    </>
  );
}

/* ---------------------------- Zgłoszone osoby ---------------------------- */

const DECISION_LABEL: Record<ModerationItem['status'], string> = { open: 'Czeka na decyzję', cleared: 'W porządku', banned: 'Zablokowane' };

/**
 * Zgłoszenia osób z aplikacji („Zgłoś” w rozmowie) i wiadomości zatrzymane automatycznie (obelgi, groźby).
 * Zgłoszone konto jest od razu zawieszone – nie widać go w Odkrywaj ani nie pisze – do decyzji tutaj.
 */
function ModerationList({ items, run }: { items: ModerationItem[]; run: Run }) {
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const shown = items.filter((i) => filter === 'all' || i.status === 'open');
  const open = items.filter((i) => i.status === 'open').length;
  const decide = (item: ModerationItem, decision: 'cleared' | 'banned', flagReporter = false) => {
    const who = item.userName ?? 'to konto';
    const q = decision === 'banned'
      ? `Zablokować ${who} na stałe? Nie będzie się już nikomu pojawiać ani pisać.`
      : flagReporter ? `Uznać zgłoszenie za fałszywe? ${who} wraca do aplikacji, a zgłaszający dostaje ostrzeżenie (po 3 nie może już zgłaszać).` : `Wszystko w porządku? ${who} wraca do aplikacji.`;
    const ok = Platform.OS !== 'web' || globalThis.confirm?.(q);
    if (ok) run(() => api.admin.resolveModeration(item.id, decision, '', flagReporter));
  };
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label={`Czekają · ${open}`} selected={filter === 'open'} onPress={() => setFilter('open')} />
        <Chip small label={`Wszystkie · ${items.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
      </View>
      <T variant="small">Zgłoszona osoba jest od razu zawieszona (nie pojawia się innym i nie pisze), dopóki tu nie zdecydujesz.</T>
      {shown.length === 0 ? <Empty>{filter === 'open' ? 'Nic nie czeka na decyzję.' : 'Nie było jeszcze żadnych zgłoszeń.'}</Empty> : shown.map((item) => (
        <GlassCard key={item.id} style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
            <Badge label={item.source === 'auto' ? 'Zatrzymane automatycznie' : REASON_LABEL[item.reason ?? ''] ?? 'Zgłoszenie'} tone="danger" />
            <Meta>{timeAgo(item.createdAt)}</Meta>
          </Row>
          <T style={{ fontFamily: font.semibold }} selectable>{item.userName ?? 'Konto bez imienia'}</T>
          <Meta>{[ACCOUNT_LABEL[item.userStatus ?? ''] ?? item.userStatus, item.reporterName ? `zgłasza: ${item.reporterName}` : null, `#${item.id}`].filter(Boolean).join(' · ')}</Meta>
          {item.details ? <T variant="muted" selectable>„{item.details}”</T> : null}
          {item.message ? (
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, padding: space.md, gap: 4 }}>
              <Meta>Zatrzymana wiadomość</Meta>
              <T selectable>{item.message}</T>
              {item.matchedTerms?.length ? <Meta>{`wykryte: ${item.matchedTerms.join(', ')}`}</Meta> : null}
            </View>
          ) : null}
          {item.status === 'open' ? (
            <View style={{ gap: space.sm }}>
              <Button title="Zablokuj konto" onPress={() => decide(item, 'banned')} />
              <Row style={{ gap: space.sm }}>
                <Button title="W porządku" variant="secondary" style={{ flex: 1 }} onPress={() => decide(item, 'cleared')} />
                {item.source === 'report' ? <Button title="Fałszywe zgłoszenie" variant="ghost" style={{ flex: 1 }} onPress={() => decide(item, 'cleared', true)} /> : null}
              </Row>
            </View>
          ) : (
            <Row style={{ justifyContent: 'space-between' }}>
              <Badge label={DECISION_LABEL[item.status]} tone={item.status === 'banned' ? 'danger' : 'success'} />
              {item.reviewedAt ? <Meta>{`decyzja ${timeAgo(item.reviewedAt)}`}</Meta> : null}
            </Row>
          )}
        </GlassCard>
      ))}
    </>
  );
}

/* ---------------------------- Dziś ---------------------------- */

/** Licznik dnia (doba w Polsce) z wczorajszą liczbą obok – czy ktoś w ogóle korzysta z aplikacji. */
function TodayCard({ data }: { data: AdminToday }) {
  const rows: [string, keyof AdminToday['dzis']][] = [
    ['Osoby w aplikacji', 'osoby'], ['Decyzje „tak / nie”', 'decyzje'], ['Dopasowania', 'dopasowania'], ['Wiadomości', 'wiadomosci'], ['Nowe konta', 'noweKonta'],
  ];
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">Dziś</T>
        <Meta>{`aktywne konta: ${data.wszystkieKonta}`}</Meta>
      </Row>
      {rows.map(([label, k]) => (
        <Row key={k} style={{ justifyContent: 'space-between' }}>
          <T>{label}</T>
          <Row style={{ gap: space.sm }}>
            <T style={{ fontFamily: font.bold, fontSize: 18, color: data.dzis[k] > 0 ? colors.accent : colors.text }}>{String(data.dzis[k])}</T>
            <Meta>{`wczoraj ${data.wczoraj[k]}`}</Meta>
          </Row>
        </Row>
      ))}
    </GlassCard>
  );
}

/* ---------------------------- Weryfikacja zdjęć ---------------------------- */

/** Selfie z gestem ✌️ obok zdjęcia profilu. Decyzja usuwa selfie; „Potwierdź” daje znaczek „Zweryfikowane zdjęcie”. */
function VerificationList({ items, run }: { items: VerificationItem[]; run: Run }) {
  const decide = (item: VerificationItem, approve: boolean) => {
    const who = item.name ?? 'tej osoby';
    const q = approve ? `Potwierdzić zdjęcie: ${who}? Na karcie pojawi się „Zweryfikowane zdjęcie”.` : `Odrzucić selfie: ${who}? Osoba może wysłać nowe.`;
    const ok = Platform.OS !== 'web' || globalThis.confirm?.(q);
    if (ok) run(() => api.admin.resolveVerification(item.userId, approve));
  };
  const img = { flex: 1, aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.glass } as const;
  return (
    <>
      <T variant="small">Sprawdź, czy na selfie jest ta sama osoba co na zdjęciu profilu i czy pokazuje dwa palce (✌️) – to chroni przed użyciem cudzego zdjęcia. Selfie usuwamy zaraz po decyzji.</T>
      {items.length === 0 ? <Empty>Nic nie czeka na sprawdzenie.</Empty> : items.map((item) => (
        <GlassCard key={item.userId} style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ fontFamily: font.semibold }} selectable>{item.name ?? 'Konto bez imienia'}</T>
            <Meta>{timeAgo(item.createdAt)}</Meta>
          </Row>
          <Row style={{ gap: space.sm, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Meta>Zdjęcie profilu</Meta>
              {item.photoUrl ? <Image source={{ uri: item.photoUrl }} style={img} resizeMode="cover" accessibilityLabel="Zdjęcie profilu" /> : <View style={img} />}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Meta>Selfie</Meta>
              {item.selfieUrl ? <Image source={{ uri: item.selfieUrl }} style={img} resizeMode="cover" accessibilityLabel="Selfie" /> : <View style={img} />}
            </View>
          </Row>
          <Row style={{ gap: space.sm }}>
            <Button title="Potwierdź" style={{ flex: 1 }} onPress={() => decide(item, true)} />
            <Button title="Odrzuć" variant="secondary" style={{ flex: 1 }} onPress={() => decide(item, false)} />
          </Row>
        </GlassCard>
      ))}
    </>
  );
}

/* ---------------------------- Przed premierą ---------------------------- */

/** Lista na premierę 1.04.2027: co jest już ustawione (✓), co zostało, i rzeczy do zrobienia poza panelem. */
function LaunchCard({ data, run }: { data: LaunchChecklist; run: Run }) {
  const auto: [boolean, string, string][] = [
    [data.stronaWlaczona, 'Strona włączona', 'Przełącznik „Strona” niżej.'],
    [data.rejestracjaOtwarta, 'Rejestracja dla wszystkich', 'Przełącznik „Rejestracja” niżej – bez kodu testerów.'],
    [data.karencja, 'Karencja nowych kont', 'Nowe konto pojawia się innym dopiero po godzinie (mniej fałszywych kont).'],
    [data.zgloszoneOsoby === 0, 'Zgłoszone osoby przejrzane', data.zgloszoneOsoby ? `Czeka: ${data.zgloszoneOsoby}.` : 'Nic nie czeka.'],
    [data.weryfikacje === 0, 'Selfie sprawdzone', data.weryfikacje ? `Czeka: ${data.weryfikacje}.` : 'Nic nie czeka.'],
    [data.noweBledy === 0, 'Błędy i pomysły przejrzane', data.noweBledy ? `Nowe: ${data.noweBledy}.` : 'Nic nowego.'],
  ];
  const manual = [
    'Dokumenty prawne (regulamin, prywatność) w wersji końcowej zamiast szkicu – nowa wersja w LEGAL_VERSION.',
    'Powiadomienia w aplikacji na telefon: projectId z EAS w app.json (bez niego push nie działa).',
    'Usunąć konta testowe, jeśli nie mają zostać (API: /api/panel/usun-wszystkie-konta).',
    'Sprawdzić sekrety w Cloudflare (CODE_PEPPER, ATTR_KEY, ADMIN_KEY) – nie zmieniać po starcie.',
  ];
  const done = auto.filter(([ok]) => ok).length;
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">Przed premierą · 1.04.2027</T>
        <Meta>{`${done} z ${auto.length}`}</Meta>
      </Row>
      {auto.map(([ok, title, note]) => (
        <Row key={title} style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <T style={{ fontFamily: font.bold, color: ok ? colors.success : colors.accent, width: 18 }}>{ok ? '✓' : '○'}</T>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>{title}</T>
            <Meta>{note}</Meta>
          </View>
        </Row>
      ))}
      <ToggleRow
        label={data.karencja ? 'Karencja włączona' : 'Karencja wyłączona (testy)'}
        description={data.karencja ? 'Nowe konta są proponowane innym po godzinie od założenia.' : 'Nowe konta są proponowane od razu – wygodne na czas testów.'}
        value={data.karencja}
        onChange={(on) => run(() => api.admin.setGrace(on))}
      />
      <T variant="label" style={{ marginTop: space.sm }}>Poza panelem</T>
      {manual.map((m) => (
        <Row key={m} style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <T style={{ width: 18 }}>•</T>
          <T variant="small" style={{ flex: 1 }}>{m}</T>
        </Row>
      ))}
    </GlassCard>
  );
}

/* ---------------------------- Ustawienia ---------------------------- */

/** Strona (ekran „Do zobaczenia!”) i rejestracja (tylko z kodem albo dla wszystkich). */
function Settings({ run }: { run: Run }) {
  const [offline, setOffline] = useState<boolean | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => {
    api.siteOffline().then(setOffline).catch(() => undefined);
    api.registrationOpen().then(setOpen).catch(() => undefined);
  }, []));
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Ustawienia</T>
      <ToggleRow
        label={offline ? 'Strona wyłączona' : 'Strona włączona'}
        description={offline
          ? 'Wszyscy widzą ekran „Do zobaczenia!” – aplikacja i zakładanie kont nie działają. Działają: panel, /testy z czatem i zgłoszenia. Włącz 1 stycznia, żeby testerzy mogli założyć konta.'
          : 'Aplikacja działa. Wyłączenie pokaże ekran „Do zobaczenia!” (konta i dane zostają).'}
        value={offline === false}
        disabled={offline === null}
        onChange={(on) => run(async () => { await api.admin.setSiteOffline(!on); setOffline(!on); })}
      />
      <ToggleRow
        label={open ? 'Rejestracja dla wszystkich' : 'Rejestracja tylko z kodem'}
        description={open ? 'Każdy może założyć konto, bez kodu.' : 'Nowe konto tylko z kodem dostępu dla testerów (wyżej).'}
        value={!!open}
        disabled={open === null}
        onChange={(v) => run(async () => { await api.admin.setRegistrationOpen(v); setOpen(v); })}
      />
    </GlassCard>
  );
}
