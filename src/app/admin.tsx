import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Platform, Pressable, Share, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { PushCard } from '../components/PushCard';
import { SettingsSheet } from '../components/SettingsSheet';
import { downloadMedia, isVideoUrl, MediaThumb } from '../components/MediaThumb';
import { T } from '../components/Text';
import { Chip, ErrorText, Field, Footer, Row, Screen, ToggleRow, headerSpace } from '../components/ui';
import { api, toNexoError, type AdminFunnel, type AdminProfile, type AdminToday, type ClientErrorGroup, type LaunchChecklist, type PhotoReviewItem, type PhotoReviewAction, type VerificationItem, type FeedbackItem, type ModerationItem, type PrivateThread, type TesterChatMessage, type TesterCodeInfo, type TesterSignup } from '../lib/api';
import { REPORT_REASONS } from '../content/copy';
import { useOwnManifest } from '../lib/webManifest';
import { TesterChatInput, TesterChatList } from '../components/TesterChat';
import { useKeyboardViewport } from '../lib/keyboardViewport';
import { FEEDBACK_KIND_LABEL, FEEDBACK_STATUSES, TESTER_PLATFORMS, timeAgo } from '../lib/feedback';
import { font, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors, PaletteProvider } from '../theme/palette';

type Tab = 'testerzy' | 'czat' | 'prywatne' | 'zgloszenia' | 'osoby' | 'zdjecia' | 'bledy' | 'nowe-zdjecia';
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
  // 10.12.2026 (prośba właściciela – jak na /testy): rozmowa otwiera się na cały ekran z małą wyspą i ‹,
  // a wyspa płynnie przechodzi z dużej w małą i z powrotem (`switched` – tylko po dotknięciu, nie przy wejściu).
  const [chatOpen, setChatOpen] = useState<ChatOpen | null>(null);
  const [switched, setSwitched] = useState(false);
  const openChat = (c: ChatOpen | null) => { setSwitched(true); setChatOpen(c); };
  const writePrivately = (id: number) => { setSettingsOpen(false); setTab('prywatne'); openChat({ kind: 'prywatne', id }); };
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Zębatka (5.12.2026): menu → zarządzanie testerami / szczegóły testera / profile na Nexo / szczegóły profilu
  const [view, setView] = useState<SheetView>({ kind: 'menu' });
  const [profiles, setProfiles] = useState<AdminProfile[] | null>(null);
  const openSheet = (v: SheetView) => { setView(v); setSettingsOpen(true); };
  const [testers, setTesters] = useState<TesterSignup[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [code, setCode] = useState<TesterCodeInfo | null>(null);
  const [moderation, setModeration] = useState<ModerationItem[]>([]);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [newPhotos, setNewPhotos] = useState<PhotoReviewItem[]>([]);
  const [today, setToday] = useState<AdminToday | null>(null);
  const [launch, setLaunch] = useState<LaunchChecklist | null>(null);
  const [funnel, setFunnel] = useState<AdminFunnel | null>(null);
  const [errors, setErrors] = useState<ClientErrorGroup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const ok = await api.admin.isModerator();
      setAllowed(ok);
      if (!ok) return;
      const [t, f, c, m, v, d, l, fu, er, np] = await Promise.all([
        api.admin.listTesters(), api.admin.listFeedback(), api.admin.testerCode(), api.admin.listModeration(),
        api.admin.listVerifications(), api.admin.today(), api.admin.launchChecklist(), api.admin.funnel(), api.admin.clientErrors(),
        api.admin.listNewPhotos(),
      ]);
      setNewPhotos(np);
      setFunnel(fu);
      setErrors(er);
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
      <Screen bigIsland header="Panel" menu={false} footer={<><Button title="Odblokuj" loading={unlocking} disabled={!password} onPress={unlock} /><Button title="Wróć" variant="ghost" onPress={back} /></>}>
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
  const privateUnread = testers.reduce((n, t) => n + (t.privateUnread ?? 0), 0);
  const errorCount = errors.reduce((n, e) => n + e.count, 0);

  const sheet = (
    <>
      {/* Zębatka w wyspie (5.12.2026): zarządzanie testerami, profile na Nexo, powiadomienia na telefon i blokada panelu. */}
      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)}>
        {view.kind === 'menu' ? (
          <>
            <T variant="label">Ustawienia panelu</T>
            <MenuRow title="Zarządzanie testerami" note={`${testers.length} zapisanych · szczegóły, hasła, wyciszanie, usuwanie`} onPress={() => setView({ kind: 'testerzy' })} />
            <MenuRow title="Profile na Nexo" note="Konta założone w aplikacji – zdjęcie, opis, aktywność" onPress={() => setView({ kind: 'profile' })} />
            <View style={{ height: 1, backgroundColor: colors.glassBorder, marginVertical: space.xs }} />
            <PushCard place="admin" bare />
            {!api.demo ? (
              <>
                <View style={{ height: 1, backgroundColor: colors.glassBorder, marginVertical: space.xs }} />
                <Button title="Zablokuj panel na tym urządzeniu" variant="ghost" onPress={async () => { setSettingsOpen(false); await api.admin.lock(); setAllowed(false); }} />
              </>
            ) : null}
          </>
        ) : null}
        {view.kind === 'testerzy' ? <TesterManager items={testers} onBack={() => setView({ kind: 'menu' })} onOpen={(id) => setView({ kind: 'tester', id })} /> : null}
        {view.kind === 'tester' ? (
          <TesterDetails
            tester={testers.find((t) => t.id === view.id) ?? null}
            run={run}
            onBack={() => setView({ kind: 'testerzy' })}
            onProfile={(id) => setView({ kind: 'konto', id, from: view.id })}
            onWrite={writePrivately}
          />
        ) : null}
        {view.kind === 'profile' || view.kind === 'konto' ? (
          <ProfilesView
            profiles={profiles}
            setProfiles={setProfiles}
            openId={view.kind === 'konto' ? view.id : null}
            onOpen={(id) => setView({ kind: 'konto', id })}
            onBack={() => (view.kind === 'konto' ? setView(view.from != null ? { kind: 'tester', id: view.from } : { kind: 'profile' }) : setView({ kind: 'menu' }))}
            backLabel={view.kind === 'konto' ? (view.from != null ? '← Tester' : '← Wszystkie profile') : '← Ustawienia panelu'}
          />
        ) : null}
        <Button title="Zamknij" variant="ghost" onPress={() => setSettingsOpen(false)} />
      </SettingsSheet>
    </>
  );

  if (chatOpen) {
    const person = chatOpen.kind === 'prywatne' ? testers.find((t) => t.id === chatOpen.id) : null;
    return (
      <PanelChat
        key={chatOpen.kind === 'grupa' ? 'grupa' : `p-${chatOpen.id}`}
        chat={chatOpen}
        title={chatOpen.kind === 'grupa' ? 'Czat testerów' : `Prywatnie · ${person?.name ?? 'tester'}`}
        testers={testers}
        islandFrom={switched ? 'large' : undefined}
        onBack={() => openChat(null)}
        onRead={load}
        onDetails={(id) => openSheet({ kind: 'tester', id })}
        onSettings={() => (chatOpen.kind === 'prywatne' ? openSheet({ kind: 'tester', id: chatOpen.id }) : openSheet({ kind: 'menu' }))}
        settingsLabel={chatOpen.kind === 'prywatne' ? 'Szczegóły osoby' : 'Ustawienia panelu'}
        sheet={sheet}
      />
    );
  }

  return (
    <Screen bigIsland header="Panel" menu={false} islandFrom={switched ? 'small' : undefined} onSettings={() => openSheet({ kind: 'menu' })} settingsLabel="Ustawienia panelu: zarządzanie testerami, profile, powiadomienia i blokada">
      {sheet}
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" accessibilityRole="header">Panel.</T>
        <Button title={loading ? '…' : 'Odśwież'} variant="secondary" onPress={load} style={{ minHeight: 40, paddingHorizontal: space.lg }} />
      </Row>
      {api.demo ? <T variant="small" style={{ color: colors.accent2 }}>Wersja demo · przykładowe wpisy, zmiany tylko na tym urządzeniu.</T> : null}
      {today ? <TodayCard data={today} /> : null}
      {code ? <TesterCodeCard info={code} run={run} /> : null}
      <Row style={{ gap: space.sm }}>
        <Stat label={`Testerzy · ${withAccount} z kontem`} value={testers.length} highlight={false} active={tab === 'testerzy'} onPress={() => setTab('testerzy')} />
        <Stat label="Czat testerów" value={null} active={false} onPress={() => openChat({ kind: 'grupa' })} />
      </Row>

      <Row style={{ gap: space.sm }}>
        <Stat label="Nowe błędy i pomysły" value={newReports} highlight={newReports > 0} active={tab === 'zgloszenia'} onPress={() => setTab('zgloszenia')} />
        <Stat label="Zgłoszone osoby" value={openCases} highlight={openCases > 0} active={tab === 'osoby'} onPress={() => setTab('osoby')} />
      </Row>
      <Row style={{ gap: space.sm }}>
        <Stat label="Weryfikacja zdjęć" value={verifications.length} highlight={verifications.length > 0} active={tab === 'zdjecia'} onPress={() => setTab('zdjecia')} />
        <Stat label={privateUnread ? 'Prywatne · nowe' : 'Prywatne rozmowy'} value={privateUnread} highlight={privateUnread > 0} active={tab === 'prywatne'} onPress={() => setTab('prywatne')} />
      </Row>
      <Row style={{ gap: space.sm }}>
        <Stat label="Błędy z telefonów" value={errorCount} highlight={errorCount > 0} active={tab === 'bledy'} onPress={() => setTab('bledy')} />
        <Stat label="Nowe zdjęcia" value={newPhotos.length} highlight={newPhotos.length > 0} active={tab === 'nowe-zdjecia'} onPress={() => setTab('nowe-zdjecia')} />
      </Row>
      <ErrorText>{error}</ErrorText>
      {tab === 'testerzy' ? <TesterList items={testers} onOpen={(id) => openSheet({ kind: 'tester', id })} /> : null}
      {tab === 'prywatne' ? <PrivateChats testers={testers} onOpen={(id) => openChat({ kind: 'prywatne', id })} /> : null}
      {tab === 'zgloszenia' ? <FeedbackList items={feedback} run={run} /> : null}
      {tab === 'osoby' ? <ModerationList items={moderation} run={run} /> : null}
      {tab === 'zdjecia' ? <VerificationList items={verifications} run={run} /> : null}
      {tab === 'bledy' ? <ClientErrors items={errors} run={run} /> : null}
      {tab === 'nowe-zdjecia' ? <NewPhotos items={newPhotos} run={run} /> : null}
      {funnel ? <FunnelCard data={funnel} /> : null}
      {launch ? <LaunchCard data={launch} run={run} /> : null}
      <Settings run={run} />
      <Button title="Wróć" variant="ghost" onPress={back} />
      <Footer polish />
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
      <T style={{ fontFamily: font.bold, fontSize: 22, color: highlight ? colors.accent : colors.text }}>{value === null ? '💬' : value}</T>
      <T variant="small" style={{ fontSize: 13, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

function Empty({ children }: { children: string }) {
  return <GlassCard><T variant="muted" style={{ textAlign: 'center' }}>{children}</T></GlassCard>;
}

function Meta({ children }: { children: string }) {
  return <T variant="small" style={{ fontSize: 13 }}>{children}</T>;
}

function Badge({ label, tone = 'muted' }: { label: string; tone?: 'accent' | 'muted' | 'danger' | 'success' }) {
  const color = tone === 'accent' ? colors.accent : tone === 'danger' ? colors.danger : tone === 'success' ? colors.success : colors.textMuted;
  return (
    <View style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: color, paddingHorizontal: space.sm, paddingVertical: 2 }}>
      <T style={{ color, fontFamily: font.semibold, fontSize: 13 }}>{label}</T>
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
        <T selectable style={{ fontFamily: font.bold, fontSize: 22, color: colors.accent, letterSpacing: 1.5 }}>{info.code}</T>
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

/** Kiedy ostatnio na stronie: „aktywny 5 min temu” / „nie był(a) jeszcze aktywny(a)”. */
function activeLabel(iso: string | null | undefined): string {
  return iso ? `aktywność ${timeAgo(iso)}` : 'brak aktywności od 5.12.2026';
}

/**
 * Lista testerów (od 5.12.2026 bez przycisków – „Wycisz”, „Usuń z zapisu” i „Nowe hasło” są w szczegółach
 * pod zębatką). Dotknięcie osoby otwiera jej szczegóły.
 */
function TesterList({ items, onOpen }: { items: TesterSignup[]; onOpen: (id: number) => void }) {
  const [filter, setFilter] = useState<'all' | 'yes' | 'no'>('all');
  const shown = items.filter((t) => filter === 'all' || (filter === 'yes') === !!t.joined);
  const yes = items.filter((t) => t.joined).length;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label={`Wszyscy · ${items.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip small label={`Mają konto · ${yes}`} selected={filter === 'yes'} onPress={() => setFilter('yes')} />
        <Chip small label={`Bez konta · ${items.length - yes}`} selected={filter === 'no'} onPress={() => setFilter('no')} />
      </View>
      <T variant="small">Dotknij osoby, żeby zobaczyć szczegóły i nią zarządzać (też pod ⚙︎ → „Zarządzanie testerami”).</T>
      {shown.length === 0 ? <Empty>Brak osób w tym widoku.</Empty> : shown.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.name} – szczegóły`} onPress={() => onOpen(t.id)}>
          <GlassCard style={{ gap: 4 }}>
            <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
              <T style={{ fontFamily: font.semibold, flexShrink: 1 }}>{t.name}</T>
              {t.joined ? <Badge label={t.accountName && t.accountName !== t.name ? `Ma konto · ${t.accountName}` : 'Ma konto'} tone="success" /> : <Badge label="Bez konta" />}
            </Row>
            <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
              <ActiveDot iso={t.lastActive} />
              <Meta>{activeLabel(t.lastActive)}</Meta>
              {t.muted ? <Badge label="Wyciszony na czacie" tone="danger" /> : null}
            </Row>
            <Meta>{[PLATFORM_LABEL[t.platform] ?? t.platform, t.device, t.city, `zapis ${timeAgo(t.createdAt)}`].filter(Boolean).join(' · ')}</Meta>
          </GlassCard>
        </Pressable>
      ))}
    </>
  );
}

/** Zielona kropka: aktywność w ostatnich 10 minutach (jest teraz na stronie). */
function ActiveDot({ iso }: { iso: string | null | undefined }) {
  const now = !!iso && Date.now() - new Date(iso).getTime() < 10 * 60_000;
  return <View accessibilityLabel={now ? 'Teraz na stronie' : undefined} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: now ? colors.success : colors.glassBorder }} />;
}

/* ---------------------------- Zębatka: zarządzanie ---------------------------- */

type SheetView =
  | { kind: 'menu' } | { kind: 'testerzy' } | { kind: 'tester'; id: number }
  | { kind: 'profile' } | { kind: 'konto'; id: string; from?: number };

function MenuRow({ title, note, onPress }: { title: string; note: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, padding: space.md, minHeight: 56 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: font.semibold }}>{title}</T>
        <Meta>{note}</Meta>
      </View>
      <T style={{ color: colors.accent, fontSize: 22 }}>›</T>
    </Pressable>
  );
}

function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
      <T style={{ color: colors.accent, fontFamily: font.semibold }}>{label}</T>
    </Pressable>
  );
}

/** Lista testerów w zębatce: najpierw ostatnio aktywni. */
function TesterManager({ items, onBack, onOpen }: { items: TesterSignup[]; onBack: () => void; onOpen: (id: number) => void }) {
  const [q, setQ] = useState('');
  const sorted = [...items]
    .filter((t) => !q.trim() || t.name.toLocaleLowerCase('pl').includes(q.trim().toLocaleLowerCase('pl')))
    .sort((a, b) => (b.lastActive ?? '').localeCompare(a.lastActive ?? '') || b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <BackLink label="← Ustawienia panelu" onPress={onBack} />
      <T variant="label">{`Zarządzanie testerami · ${items.length}`}</T>
      <Field label="Szukaj nicku" autoCapitalize="none" autoCorrect={false} value={q} onChangeText={setQ} />
      {sorted.length === 0 ? <Meta>Nikogo nie znaleziono.</Meta> : sorted.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.name} – szczegóły`} onPress={() => onOpen(t.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingVertical: space.sm, minHeight: 48 }}>
          <ActiveDot iso={t.lastActive} />
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>{t.name}</T>
            <Meta>{[activeLabel(t.lastActive), t.joined ? 'ma konto' : 'bez konta', t.muted ? 'wyciszony' : null].filter(Boolean).join(' · ')}</Meta>
          </View>
          <T style={{ color: colors.textMuted, fontSize: 17 }}>›</T>
        </Pressable>
      ))}
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', gap: space.md, alignItems: 'flex-start' }}>
      <Meta>{label}</Meta>
      <T selectable style={{ flex: 1, textAlign: 'right', fontSize: 15 }}>{value}</T>
    </Row>
  );
}

const fullDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const whenLabel = (iso: string | null | undefined) => (iso ? `${timeAgo(iso)} (${fullDate(iso)})` : '—');

/** Szczegóły testera: dane z zapisu, ostatnia aktywność, konto w aplikacji i działania (hasło, wyciszenie, usunięcie). */
function TesterDetails({ tester: t, run, onBack, onProfile, onWrite }: { tester: TesterSignup | null; run: Run; onBack: () => void; onProfile: (accountId: string) => void; onWrite: (testerId: number) => void }) {
  // Nowe hasło (4.12.2026): pokazane tylko tutaj, raz – moderator przekazuje je testerowi, który zapomniał swojego.
  const [password, setPassword] = useState<string | null>(null);
  if (!t) return <><BackLink label="← Wszyscy testerzy" onPress={onBack} /><Meta>Tej osoby nie ma już na liście.</Meta></>;
  return (
    <>
      <BackLink label="← Wszyscy testerzy" onPress={onBack} />
      <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
        <T selectable style={{ fontFamily: font.bold, fontSize: 22, flexShrink: 1 }}>{t.name}</T>
        {t.joined ? <Badge label="Ma konto" tone="success" /> : <Badge label="Bez konta" />}
      </Row>
      <Row style={{ gap: space.sm }}>
        <ActiveDot iso={t.lastActive} />
        <T style={{ fontFamily: font.semibold }}>{t.lastActive ? `Ostatnio aktywny(a) ${timeAgo(t.lastActive)}` : 'Brak aktywności od 5.12.2026'}</T>
      </Row>
      {t.muted ? <View style={{ alignSelf: 'flex-start' }}><Badge label="Wyciszony na czacie" tone="danger" /></View> : null}
      <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingTop: space.sm }}>
        <InfoRow label="Strona /testy (czat)" value={whenLabel(t.lastActiveTesty)} />
        <InfoRow label="Aplikacja" value={t.joined ? whenLabel(t.lastActiveApp) : 'bez konta'} />
        <InfoRow label="Zapis do testów" value={fullDate(t.createdAt)} />
        <InfoRow label="Na czym testuje" value={[PLATFORM_LABEL[t.platform] ?? t.platform, t.device].filter(Boolean).join(' · ')} />
        {t.city ? <InfoRow label="Miasto" value={t.city} /> : null}
        <InfoRow label="Hasło do czatu" value={t.hasPassword ? 'ustawione' : 'brak'} />
        <InfoRow label="Wiadomości na czacie" value={String(t.chatMessages ?? 0)} />
        <InfoRow label="Błędy i pomysły" value={String(t.reports ?? 0)} />
        {t.accountName ? <InfoRow label="Imię w aplikacji" value={t.accountName} /> : null}
      </View>
      {t.motivation ? <T variant="muted" selectable>„{t.motivation}”</T> : null}
      {t.accountId ? <Button title="Zobacz profil na Nexo" variant="secondary" onPress={() => onProfile(t.accountId!)} /> : null}
      <View style={{ height: 1, backgroundColor: colors.glassBorder, marginVertical: space.xs }} />
      <T variant="label">Zarządzanie</T>
      <Button title={t.privateUnread ? `Napisz prywatnie · ${t.privateUnread} nowe` : 'Napisz prywatnie'} onPress={() => onWrite(t.id)} />
      {password ? <T selectable style={{ fontFamily: font.semibold }}>{`Nowe hasło: ${password} – przekaż je osobie (nick ${t.name}). Po wejściu może je zmienić na własne.`}</T> : null}
      <Button
        title="Nowe hasło do czatu"
        variant="secondary"
        onPress={() => {
          const ok = Platform.OS !== 'web' || globalThis.confirm?.(`Ustawić nowe hasło dla ${t.name}? Dotychczasowe przestanie działać.`);
          if (ok) void run(async () => { setPassword(await api.admin.resetTesterPassword(t.id)); });
        }}
      />
      <Button
        title={t.muted ? 'Przywróć pisanie na czacie' : 'Wycisz na czacie'}
        variant="secondary"
        onPress={() => {
          const ok = t.muted || Platform.OS !== 'web' || globalThis.confirm?.(`Wyciszyć ${t.name}? Będzie czytać czat, ale nie napisze nic, dopóki nie przywrócisz pisania.`);
          if (ok) void run(() => api.admin.muteTester(t.id, !t.muted));
        }}
      />
      <Button
        title="Usuń z zapisu do testów"
        variant="ghost"
        onPress={() => {
          const ok = Platform.OS !== 'web' || globalThis.confirm?.(`Usunąć ${t.name} z zapisu do testów? Znikną też wiadomości i zdjęcia tej osoby na czacie. Konto w aplikacji zostaje.`);
          if (ok) void run(async () => { await api.admin.deleteTester(t.id); onBack(); });
        }}
      />
    </>
  );
}

const STEP_LABEL: Record<string, string> = { age: 'wiek i zgody', profile: 'profil', quiz: 'quiz', how: 'jak to działa', training: 'nauka gustu', done: 'gotowe' };

/** Profile na Nexo: wszystkie konta z aplikacji (najpierw ostatnio aktywne) i szczegóły jednego. */
function ProfilesView({ profiles, setProfiles, openId, onOpen, onBack, backLabel }: {
  profiles: AdminProfile[] | null; setProfiles: (p: AdminProfile[]) => void; openId: string | null;
  onOpen: (id: string) => void; onBack: () => void; backLabel: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'other'>('all');
  useEffect(() => {
    api.admin.listProfiles().then(setProfiles).catch((e) => setError(toNexoError(e).message));
  }, [setProfiles]);
  if (!profiles) return <><BackLink label={backLabel} onPress={onBack} /><Meta>{error ?? 'Ładowanie profili…'}</Meta></>;
  if (openId) {
    const p = profiles.find((x) => x.id === openId);
    return (
      <>
        <BackLink label={backLabel} onPress={onBack} />
        {p ? <ProfileDetails p={p} /> : <Meta>Nie ma już tego konta.</Meta>}
      </>
    );
  }
  const shown = profiles
    .filter((p) => filter === 'all' || (filter === 'active') === (p.status === 'active'))
    .filter((p) => !q.trim() || `${p.name ?? ''} ${p.city ?? ''} ${p.testerName ?? ''}`.toLocaleLowerCase('pl').includes(q.trim().toLocaleLowerCase('pl')));
  const active = profiles.filter((p) => p.status === 'active').length;
  return (
    <>
      <BackLink label={backLabel} onPress={onBack} />
      <T variant="label">{`Profile na Nexo · ${profiles.length}`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label={`Wszystkie · ${profiles.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip small label={`Aktywne · ${active}`} selected={filter === 'active'} onPress={() => setFilter('active')} />
        <Chip small label={`Pozostałe · ${profiles.length - active}`} selected={filter === 'other'} onPress={() => setFilter('other')} />
      </View>
      <Field label="Szukaj (imię, miasto, nick testera)" autoCorrect={false} value={q} onChangeText={setQ} />
      <ErrorText>{error}</ErrorText>
      {shown.length === 0 ? <Meta>Brak kont w tym widoku.</Meta> : shown.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name ?? 'Konto bez imienia'} – profil`} onPress={() => onOpen(p.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingVertical: space.sm }}>
          {p.photoUrl
            ? <Image source={{ uri: p.photoUrl }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.glass }} accessibilityLabel="Zdjęcie profilu" />
            : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder }} />}
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>{[p.name ?? 'Bez imienia', p.age].filter((x) => x != null).join(', ')}</T>
            <Meta>{[p.city, ACCOUNT_LABEL[p.status] ?? p.status, p.lastActive ? `aktywność ${timeAgo(p.lastActive)}` : null].filter(Boolean).join(' · ')}</Meta>
          </View>
          {p.verified ? <T style={{ color: colors.success, fontFamily: font.bold }}>✓</T> : null}
          <T style={{ color: colors.textMuted, fontSize: 17 }}>›</T>
        </Pressable>
      ))}
    </>
  );
}

function ProfileDetails({ p }: { p: AdminProfile }) {
  return (
    <>
      {p.photoUrl
        ? <Image source={{ uri: p.photoUrl }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel="Zdjęcie profilu" />
        : <View style={{ width: '100%', aspectRatio: 3 / 2, borderRadius: radius.md, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }}><Meta>Bez zdjęcia</Meta></View>}
      <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
        <T selectable style={{ fontFamily: font.bold, fontSize: 22, flexShrink: 1 }}>{[p.name ?? 'Bez imienia', p.age].filter((x) => x != null).join(', ')}</T>
        <Badge label={ACCOUNT_LABEL[p.status] ?? p.status} tone={p.status === 'active' ? 'success' : p.status === 'banned' || p.status === 'suspended' ? 'danger' : 'muted'} />
      </Row>
      {p.verified ? <View style={{ alignSelf: 'flex-start' }}><Badge label="✓ Zweryfikowane" tone="success" /></View> : null}
      {p.bio ? <T selectable variant="muted">„{p.bio}”</T> : <Meta>Bez opisu.</Meta>}
      {p.tags.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {p.tags.map((tag) => <Badge key={tag} label={tag} tone="accent" />)}
        </View>
      ) : null}
      <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingTop: space.sm }}>
        <InfoRow label="Miasto" value={p.city ?? '—'} />
        <InfoRow label="Ostatnia aktywność" value={whenLabel(p.lastActive)} />
        <InfoRow label="Konto założone" value={fullDate(p.createdAt)} />
        <InfoRow label="Rejestracja" value={p.step === 'done' ? 'ukończona' : `w trakcie – ${STEP_LABEL[p.step] ?? p.step}`} />
        <InfoRow label="Skąd" value={[p.joinedVia === 'wspolny' ? 'kod testerów' : p.joinedVia ? 'kod jednorazowy' : 'otwarta rejestracja', p.testerName ? `tester ${p.testerName}` : null].filter(Boolean).join(' · ')} />
        <InfoRow label="Język" value={p.lang === 'es' ? 'hiszpański' : 'polski'} />
        <InfoRow label="„Tak” / „Nie”" value={`${p.yes} / ${p.no}`} />
        <InfoRow label="Dopasowania" value={String(p.matches)} />
        <InfoRow label="Wysłane wiadomości" value={String(p.messages)} />
        <InfoRow label="Zgłoszenia na tę osobę" value={String(p.reported)} />
      </View>
      <Meta>Płci i tego, kogo ktoś szuka, panel nie pokazuje – to dane szczególne, zaszyfrowane (RODO art. 9).</Meta>
    </>
  );
}

/* ---------------------------- Czat testerów ---------------------------- */

type ChatOpen = { kind: 'grupa' } | { kind: 'prywatne'; id: number };

/**
 * Rozmowa na cały ekran (10.12.2026, jak na /testy): wspólny czat testerów albo prywatna rozmowa z jedną osobą.
 * U góry mała wyspa z ‹ (przechodzi płynnie z dużej wyspy panelu), przewijają się tylko wiadomości, pole na dole;
 * przy klawiaturze cały ekran przyklejony do widocznej części (useKeyboardViewport). Kółko „⋯” przy wiadomości:
 * „Usuń z czatu” i „Szczegóły osoby” (wyciszanie i reszta pod zębatką).
 */
function PanelChat({ chat, title, testers, islandFrom, onBack, onRead, onDetails, onSettings, settingsLabel, sheet }: {
  chat: ChatOpen; title: string; testers: TesterSignup[]; islandFrom?: 'large';
  onBack: () => void; onRead: () => void; onDetails: (testerId: number) => void; onSettings: () => void; settingsLabel: string; sheet: React.ReactNode;
}) {
  const privateId = chat.kind === 'prywatne' ? chat.id : null;
  const muted = new Set(testers.filter((t) => t.muted).map((t) => t.id));
  const [messages, setMessages] = useState<TesterChatMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kb = useKeyboardViewport();
  const load = useCallback(async () => {
    try {
      if (privateId == null) {
        setMessages(await api.admin.groupChat());
        return;
      }
      const list = await api.admin.privateChat(privateId);
      setMessages(list);
      if (list.some((m) => m.from === 'tester')) await api.admin.privateRead(privateId);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  }, [privateId]);
  useEffect(() => {
    void load().then(() => { if (privateId != null) onRead(); });
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void load(); }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  const person = privateId != null ? testers.find((t) => t.id === privateId) : null;
  const pinned = Platform.OS === 'web' && kb.open;
  const input = privateId == null
    ? <TesterChatInput key="grupa" photos onSend={async (body, photos) => { await api.admin.groupSend(body, photos); await load(); }} />
    : <TesterChatInput key={`pole-${privateId}`} photos placeholder="Wiadomość prywatna…" onSend={async (body, photos) => { await api.admin.privateSend(privateId, body, photos); await load(); }} />;
  return (
    <View style={pinned ? ({ position: 'fixed', left: 0, right: 0, top: kb.top, height: kb.height } as object) : { flex: 1 }}>
      <Screen scroll={false} keyboardOpen={pinned} header={title} menu={false} onBack={onBack} islandFrom={islandFrom} onSettings={onSettings} settingsLabel={settingsLabel} footer={input}>
        <ErrorText>{error}</ErrorText>
        <View style={{ flex: 1, minHeight: 0 }}>
          {messages === null ? <Meta>Ładowanie…</Meta> : messages.length ? (
            <TesterChatList
              messages={messages}
              me="admin"
              fill
              moderate={{
                muted: privateId == null ? muted : new Set(),
                onDelete: (m) => {
                  const ok = Platform.OS !== 'web' || globalThis.confirm?.(privateId == null ? 'Usunąć tę wiadomość u wszystkich?' : 'Usunąć tę wiadomość z rozmowy prywatnej?');
                  if (!ok) return;
                  const del = privateId == null ? api.admin.deleteGroupMessage(m.id) : api.admin.privateDelete(m.id);
                  void del.then(load).catch((e) => setError(toNexoError(e).message));
                },
                onDetails,
              }}
            />
          ) : (
            <T variant="muted" style={{ textAlign: 'center', paddingVertical: space.xl }}>
              {privateId == null
                ? 'Nikt jeszcze nie napisał. Wszyscy zapisani do testów widzą każdą wiadomość, Twoje podpisane są „Nexo”.'
                : `Jeszcze nic nie napisaliście. Widzi to tylko ${person?.name ?? 'ta osoba'} – na /testy w „Nexo · prywatnie”, z powiadomieniem na telefon.`}
            </T>
          )}
        </View>
        {sheet}
      </Screen>
    </View>
  );
}

/* ---------------------------- Rozmowy prywatne (7.12.2026) ---------------------------- */

/**
 * Prywatne rozmowy z testerami: lista rozmów (od najnowszej, z licznikiem nieprzeczytanych) i „Nowa rozmowa” z wyborem osoby.
 * Otwarta rozmowa: tylko ta osoba ją widzi (na /testy w „Prywatnie z Nexo”) i może odpisać; dostaje powiadomienie na telefon.
 */
function PrivateChats({ testers, onOpen }: { testers: TesterSignup[]; onOpen: (id: number) => void }) {
  const [threads, setThreads] = useState<PrivateThread[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setThreads(await api.admin.privateThreads());
    } catch (e) {
      setError(toNexoError(e).message);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!globalThis.document || globalThis.document.visibilityState === 'visible') void load(); }, 5000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = globalThis.document?.getElementById('panel-prywatne');
    if (!el) return;
    el.style.scrollMarginTop = `${headerSpace(0, true)}px`; // pod dużą wyspą (10.12.2026)
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const withThread = new Set((threads ?? []).map((t) => t.testerId));
  const candidates = testers
    .filter((t) => !q.trim() || t.name.toLocaleLowerCase('pl').includes(q.trim().toLocaleLowerCase('pl')))
    .sort((a, b) => (b.lastActive ?? '').localeCompare(a.lastActive ?? ''));
  return (
    <GlassCard nativeID="panel-prywatne" style={{ gap: space.md }}>
      <T variant="label">Rozmowy prywatne</T>
      <T variant="small">Piszesz do jednej osoby – nikt inny tego nie widzi. Tester dostaje wiadomość na /testy (rozmowa „Nexo · prywatnie”) i może odpisać.</T>
      <Button title={picking ? 'Anuluj' : '+ Napisz do testera'} variant={picking ? 'ghost' : 'secondary'} onPress={() => { setPicking(!picking); setQ(''); }} />
      {picking ? (
        <>
          <Field label="Szukaj nicku" autoCapitalize="none" autoCorrect={false} value={q} onChangeText={setQ} />
          {candidates.length === 0 ? <Meta>Nikogo nie znaleziono.</Meta> : candidates.slice(0, 30).map((t) => (
            <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Napisz do ${t.name}`} onPress={() => { setPicking(false); onOpen(t.id); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingVertical: space.sm, minHeight: 48 }}>
              <ActiveDot iso={t.lastActive} />
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: font.semibold }}>{t.name}</T>
                <Meta>{[activeLabel(t.lastActive), withThread.has(t.id) ? 'jest już rozmowa' : null].filter(Boolean).join(' · ')}</Meta>
              </View>
              <T style={{ color: colors.textMuted, fontSize: 17 }}>›</T>
            </Pressable>
          ))}
        </>
      ) : threads === null ? <Meta>Ładowanie…</Meta> : threads.length === 0 ? <Empty>Nie ma jeszcze rozmów prywatnych.</Empty> : threads.map((th) => (
        <Pressable key={th.testerId} accessibilityRole="button" accessibilityLabel={`Rozmowa z ${th.name}${th.unread ? `, ${th.unread} nowe` : ''}`} onPress={() => onOpen(th.testerId)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.glassBorder, paddingVertical: space.sm, minHeight: 56 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Row style={{ gap: space.sm }}>
              <T style={{ fontFamily: font.semibold, flexShrink: 1 }}>{th.name}</T>
              {th.last ? <Meta>{timeAgo(th.last.createdAt)}</Meta> : null}
            </Row>
            {th.last ? <T numberOfLines={1} style={{ fontSize: 15, color: th.unread ? colors.text : colors.textMuted }}>{`${th.last.from === 'admin' ? 'Ty: ' : ''}${th.last.body}`}</T> : null}
          </View>
          {th.unread ? <Badge label={th.unread > 9 ? '9+' : String(th.unread)} tone="accent" /> : null}
          <T style={{ color: colors.textMuted, fontSize: 17 }}>›</T>
        </Pressable>
      ))}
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
                const label = `${video ? 'Nagranie' : 'Zdjęcie'} ${i + 1}`;
                const ext = /\.(\w+)(&|$)/.exec(uri)?.[1] ?? (video ? 'mp4' : 'jpg');
                return (
                  <View key={uri} style={{ gap: space.xs, alignItems: 'center' }}>
                    <MediaThumb uri={uri} video={video} width={video ? 150 : 84} height={video ? 200 : 112} label={label} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Pobierz: ${label}`}
                      onPress={() => downloadMedia(uri, `nexo-zgloszenie-${item.id}-${i + 1}.${ext}`)}
                      style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
                    >
                      <T variant="small" style={{ color: colors.accent, fontFamily: font.bold }}>⬇ Pobierz</T>
                    </Pressable>
                  </View>
                );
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
          {item.reason === 'osoba_niepelnoletnia' && item.status === 'open' ? <T variant="small" style={{ color: colors.accent }}>Pilne: sprawdź zdjęcia i opis. Jeśli to osoba poniżej 18 lat – „Zablokuj konto” (Nexo jest tylko dla pełnoletnich).</T> : null}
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
            <T style={{ fontFamily: font.bold, fontSize: 17, color: data.dzis[k] > 0 ? colors.accent : colors.text }}>{String(data.dzis[k])}</T>
            <Meta>{`wczoraj ${data.wczoraj[k]}`}</Meta>
          </Row>
        </Row>
      ))}
    </GlassCard>
  );
}

/* ---------------------------- Lejek ---------------------------- */

/** Lejek (10.12.2026): ile kont doszło do każdego kroku – gdzie ludzie odpadają. Procent liczony od założonych kont. */
function FunnelCard({ data }: { data: AdminFunnel }) {
  const top = Math.max(1, data.steps[0]?.n ?? 0);
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">Lejek</T>
        <Meta>{`aktywni 7 dni: ${data.aktywni7} · przerwa: ${data.przerwa}`}</Meta>
      </Row>
      {data.steps.map((st, i) => {
        const pct = Math.round((st.n / top) * 100);
        const prev = i > 0 ? data.steps[i - 1].n : st.n;
        const lost = prev - st.n;
        return (
          <View key={st.key} style={{ gap: 3 }} accessible accessibilityLabel={`${st.label}: ${st.n}, ${pct}%`}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontSize: 15 }}>{st.label}</T>
              <Row style={{ gap: space.sm }}>
                {i > 0 && lost > 0 ? <Meta>{`−${lost}`}</Meta> : null}
                <T style={{ fontFamily: font.bold, fontSize: 15 }}>{`${st.n} · ${pct}%`}</T>
              </Row>
            </Row>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.glass, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', borderRadius: 3, backgroundColor: colors.accent }} />
            </View>
          </View>
        );
      })}
    </GlassCard>
  );
}

/* ---------------------------- Błędy z telefonów ---------------------------- */

const ERROR_KIND: Record<string, string> = { js: 'Błąd JS', promise: 'Błąd w tle', api: 'API', render: 'Ekran', server: 'Serwer' };

/** Błędy zgłoszone automatycznie przez aplikację (i serwer), zgrupowane po treści i ekranie; ostatnie 30 dni. */
function ClientErrors({ items, run }: { items: ClientErrorGroup[]; run: Run }) {
  const clearAll = () => {
    const ok = Platform.OS !== 'web' || globalThis.confirm?.('Wyczyścić wszystkie błędy z listy?');
    if (ok) run(() => api.admin.clearClientErrors());
  };
  return (
    <>
      <T variant="small">Aplikacja sama zgłasza błędy, które wyskoczyły u kogoś na telefonie – z ekranem, urządzeniem i wersją. Bez treści wiadomości ani danych z formularzy. Starsze niż 30 dni znikają same.</T>
      {items.length === 0 ? <Empty>Żadnych błędów. 🎉</Empty> : (
        <>
          {items.map((e) => (
            <GlassCard key={`${e.kind}|${e.message}|${e.screen}`} style={{ gap: space.xs }}>
              <Row style={{ gap: space.xs, flexWrap: 'wrap' }}>
                <Badge label={ERROR_KIND[e.kind] ?? e.kind} tone={e.kind === 'server' ? 'danger' : 'accent'} />
                <Badge label={`${e.count}×`} />
                {e.people > 1 ? <Badge label={`${e.people} osoby`} /> : null}
              </Row>
              <T selectable style={{ fontFamily: font.semibold, fontSize: 15 }}>{e.message}</T>
              <Meta>{[e.screen ? `ekran ${e.screen}` : null, e.device, e.version ? `wersja ${e.version}` : null].filter(Boolean).join(' · ')}</Meta>
              <Row style={{ justifyContent: 'space-between' }}>
                <Meta>{e.count > 1 ? `pierwszy ${timeAgo(e.first)}, ostatni ${timeAgo(e.last)}` : timeAgo(e.last)}</Meta>
                <Chip small selected={false} label="Usuń" onPress={() => run(() => api.admin.clearClientErrors({ message: e.message, screen: e.screen }))} />
              </Row>
            </GlassCard>
          ))}
          <Button title="Wyczyść wszystkie" variant="ghost" onPress={clearAll} />
        </>
      )}
    </>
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

/* ---------------------------- Nowe zdjęcia (12.12.2026) ---------------------------- */

/**
 * Każde nowe zdjęcie profilu: zdjęcie, obok pozostałe tej osoby. „W porządku” zdejmuje z listy, „Usuń zdjęcie” usuwa je
 * z profilu, „Usuń i zablokuj” dodatkowo blokuje konto.
 */
function NewPhotos({ items, run }: { items: PhotoReviewItem[]; run: Run }) {
  const decide = (item: PhotoReviewItem, action: PhotoReviewAction) => {
    const who = item.name ?? 'tej osoby';
    const q = action === 'remove' ? `Usunąć to zdjęcie z profilu: ${who}?` : action === 'ban' ? `Usunąć zdjęcie i zablokować konto: ${who}?` : null;
    const ok = !q || Platform.OS !== 'web' || globalThis.confirm?.(q);
    if (ok) run(() => api.admin.resolveNewPhoto(item.key, action));
  };
  return (
    <>
      <T variant="small">Sprawdź nowe zdjęcia profilu: bez nagości, cudzych zdjęć (np. znanych osób), dzieci, przemocy i danych kontaktowych na zdjęciu. Zdjęcie widać w aplikacji od razu – usunięcie zdejmuje je z profilu.</T>
      {items.length === 0 ? <Empty>Nic nie czeka na przejrzenie.</Empty> : items.map((item) => (
        <GlassCard key={item.key} style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ fontFamily: font.semibold }} selectable>{item.name ?? 'Konto bez imienia'}</T>
            <Meta>{`${item.main ? 'główne · ' : ''}${timeAgo(item.createdAt)}`}</Meta>
          </Row>
          {item.url ? <Image source={{ uri: item.url }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel="Nowe zdjęcie" /> : null}
          {item.others.length ? (
            <Row style={{ gap: 6, flexWrap: 'wrap' }}>
              {item.others.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 56, height: 75, borderRadius: radius.sm, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel="Inne zdjęcie tej osoby" />)}
            </Row>
          ) : null}
          {item.status === 'banned' ? <Meta>Konto zablokowane.</Meta> : null}
          <Button title="W porządku" onPress={() => decide(item, 'ok')} />
          <Row style={{ gap: space.sm }}>
            <Button title="Usuń zdjęcie" variant="secondary" style={{ flex: 1 }} onPress={() => decide(item, 'remove')} />
            <Button title="Usuń i zablokuj" variant="ghost" style={{ flex: 1 }} onPress={() => decide(item, 'ban')} />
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
    [!data.noweZdjecia, 'Nowe zdjęcia przejrzane', data.noweZdjecia ? `Czeka: ${data.noweZdjecia}.` : 'Nic nie czeka.'],
    [data.przyklad === false, 'Profil przykładowy wyłączony', data.przyklad === false ? 'Szymona nie ma w aplikacji.' : 'Szymon (prawdziwa osoba, za zgodą) pokazuje się w Odkrywaj i Czatach – na premierę przełącznik niżej.'],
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
      <ToggleRow
        label={data.przyklad !== false ? 'Profil przykładowy włączony' : 'Profil przykładowy wyłączony'}
        description={data.przyklad !== false ? 'Szymon jest w Odkrywaj i w Czatach u wszystkich – dobre na testy, żeby było z kim wypróbować dopasowanie i rozmowę.' : 'Szymona nie ma w aplikacji – znika u wszystkich przy następnym wejściu.'}
        value={data.przyklad !== false}
        onChange={(on) => run(() => api.admin.setPreviewProfile(on))}
      />
      <View style={{ gap: space.xs }}>
        <T style={{ fontFamily: font.semibold }}>Blokady po złych kodach</T>
        <Meta>{data.blokady ? `${data.blokady} złych prób w ostatniej godzinie. Po 8 złych kodach logowania adres czeka 15 minut – także z dobrym kodem.` : 'Brak złych prób w ostatniej godzinie.'}</Meta>
        <Button title="Zdejmij blokady logowania" variant="secondary" onPress={() => run(() => api.admin.clearLocks())} />
      </View>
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
