import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Platform, Pressable, Share, View } from 'react-native';
import { Button } from '../components/Button';
import { GlassCard } from '../components/GlassCard';
import { T } from '../components/Text';
import { Checkbox, Chip, ErrorText, Field, Footer, Row, Screen, ToggleRow } from '../components/ui';
import { REPORT_REASONS } from '../content/copy';
import {
  api, toNexoError, type AccessCode, type AdminStats, type TesterChatMessage, type FeedbackItem, type FeedbackStatus, type ModerationItem, type TesterSignup, type TesterStatus,
} from '../lib/api';
import { useOwnManifest } from '../lib/webManifest';
import { TesterChatInput, TesterChatList } from '../components/TesterChat';
import { FEEDBACK_KIND_LABEL, FEEDBACK_STATUSES, TESTER_PLATFORMS, TESTER_STATUSES, testersCsv, timeAgo } from '../lib/feedback';
import { font, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors, PaletteProvider } from '../theme/palette';

type Tab = 'moderacja' | 'problemy' | 'testerzy';
const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label])) as Record<string, string>;
const ACCOUNT_LABEL: Record<string, string> = { onboarding: 'rejestracja', active: 'aktywne', paused: 'wstrzymane', suspended: 'zawieszone', banned: 'zablokowane' };
const PLATFORM_LABEL = Object.fromEntries(TESTER_PLATFORMS.map((p) => [p.id, p.label])) as Record<string, string>;

/** Panel moderatora: zgłoszenia osób, problemy i pomysły, nabór testerów. */
export default function Admin() {
  return <PaletteProvider value={colors}><AdminInner /></PaletteProvider>;
}

function AdminInner() {
  useOwnManifest('panel', 'Nexo Panel');
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('moderacja');
  const [moderation, setModeration] = useState<ModerationItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [testers, setTesters] = useState<TesterSignup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const ok = await api.admin.isModerator();
      setAllowed(ok);
      if (!ok) return;
      const [m, f, t, s] = await Promise.all([api.admin.listModeration(), api.admin.listFeedback(), api.admin.listTesters(), api.admin.stats().catch(() => null)]);
      setStats(s);
      setModeration(m);
      setFeedback(f);
      setTesters(t);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (fn: () => Promise<void>) => {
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
  const lock = async () => {
    await api.admin.lock();
    setAllowed(false);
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

  const openCases = moderation.filter((m) => m.status === 'open').length;
  const newFeedback = feedback.filter((f) => f.status === 'nowe').length;
  const newTesters = testers.filter((t) => t.status === 'nowy').length;

  return (
    <Screen header="Panel" menu={false}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title" accessibilityRole="header">Panel.</T>
        <Button title={loading ? '…' : 'Odśwież'} variant="secondary" onPress={load} style={{ minHeight: 40, paddingHorizontal: space.lg }} />
      </Row>
      {api.demo ? <T variant="small" style={{ color: colors.accent2 }}>Wersja demo · przykładowe wpisy, zmiany tylko na tym urządzeniu.</T> : null}
      <SiteSwitch run={run} />
      {stats ? <T variant="small">{`Konta: ${stats.konta} (aktywne ${stats.aktywne}) · iskry: ${stats.iskry} · wiadomości: ${stats.wiadomosci} · usunięte: ${stats.usuniete}`}</T> : null}
      <Row style={{ gap: space.sm }}>
        <Stat label="Sprawy" value={openCases} active={tab === 'moderacja'} onPress={() => setTab('moderacja')} />
        <Stat label="Problemy" value={newFeedback} active={tab === 'problemy'} onPress={() => setTab('problemy')} />
        <Stat label="Testerzy" value={newTesters} active={tab === 'testerzy'} onPress={() => setTab('testerzy')} />
      </Row>
      <ErrorText>{error}</ErrorText>
      {tab === 'moderacja' ? <ModerationList items={moderation} run={run} /> : null}
      {tab === 'problemy' ? <FeedbackList items={feedback} run={run} /> : null}
      {tab === 'testerzy' ? <TesterList items={testers} run={run} /> : null}
      {!api.demo ? <WipeAccounts run={run} /> : null}
      {!api.demo ? <Button title="Zablokuj panel na tym urządzeniu" variant="ghost" onPress={lock} /> : null}
      <Button title="Wróć" variant="ghost" onPress={back} />
      <Footer />
    </Screen>
  );
}

const WIPE_TEXT = 'USUŃ WSZYSTKIE KONTA';

/** Strefa niebezpieczna: usunięcie wszystkich kont (np. po testach). Trzeba przepisać zdanie i potwierdzić. */
function WipeAccounts({ run }: { run: Run }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [done, setDone] = useState<number | null>(null);
  if (!open) return <Button title="Usuń wszystkie konta…" variant="danger" onPress={() => { setOpen(true); setDone(null); }} />;
  const wipe = () => {
    const ok = Platform.OS !== 'web' || globalThis.confirm?.('Na pewno usunąć WSZYSTKIE konta? Tego nie da się cofnąć.');
    if (!ok) return;
    run(async () => {
      setDone(await api.admin.deleteAllAccounts(text.trim()));
      setText('');
    });
  };
  return (
    <GlassCard style={{ gap: space.sm, borderColor: colors.danger, borderWidth: 1 }}>
      <T variant="label" style={{ color: colors.danger }}>Strefa niebezpieczna</T>
      <T variant="small">Usuwa wszystkie konta: profile, zdjęcia, iskry, wiadomości i sprawy moderacji. Zapisy testerów i zgłoszenia problemów zostają. Tego nie da się cofnąć.</T>
      {done !== null ? <T style={{ color: colors.success }}>{`Usunięto kont: ${done}.`}</T> : null}
      <Field label={`Przepisz: ${WIPE_TEXT}`} value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} />
      <Row style={{ gap: space.sm }}>
        <Button style={{ flex: 1 }} variant="secondary" title="Anuluj" onPress={() => { setOpen(false); setText(''); }} />
        <Button style={{ flex: 1 }} variant="danger" title="Usuń konta" disabled={text.trim() !== WIPE_TEXT} onPress={wipe} />
      </Row>
    </GlassCard>
  );
}

function Stat({ label, value, active, onPress }: { label: string; value: number; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={`${label}: ${value} nowych`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        flex: 1, minHeight: 72, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2,
        backgroundColor: active ? colors.accentSoft : colors.glass, borderWidth: active ? 1.5 : 1, borderColor: active ? colors.accent : colors.glassBorder,
      }}
    >
      <T style={{ fontFamily: font.bold, fontSize: 24, color: value ? colors.accent : colors.text }}>{value}</T>
      <T variant="small">{label}</T>
    </Pressable>
  );
}

function Filter<S extends string>({ options, value, onChange, counts }: { options: { id: S; label: string }[]; value: S | 'all'; onChange: (v: S | 'all') => void; counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      <Chip small label={`Wszystkie · ${total}`} selected={value === 'all'} onPress={() => onChange('all')} />
      {options.map((o) => <Chip key={o.id} small label={`${o.label} · ${counts[o.id] ?? 0}`} selected={value === o.id} onPress={() => onChange(o.id)} />)}
    </View>
  );
}

function countBy<T>(items: T[], key: (t: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[key(i)] = (out[key(i)] ?? 0) + 1;
  return out;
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

type Run = (fn: () => Promise<void>) => Promise<void>;

/* ---------------------------- Zgłoszenia osób ---------------------------- */

const MOD_STATUSES = [{ id: 'open', label: 'Otwarte' }, { id: 'cleared', label: 'Przywrócone' }, { id: 'banned', label: 'Zablokowane' }] as const;

function ModerationList({ items, run }: { items: ModerationItem[]; run: Run }) {
  const [filter, setFilter] = useState<ModerationItem['status'] | 'all'>('open');
  const shown = items.filter((i) => filter === 'all' || i.status === filter);
  return (
    <>
      <Filter options={[...MOD_STATUSES]} value={filter} onChange={setFilter} counts={countBy(items, (i) => i.status)} />
      <T variant="small">Zgłoszona osoba jest od razu zawieszona. „Przywróć” odwiesza konto (gdy nie ma innych otwartych spraw), „Zablokuj” – na stałe.</T>
      {shown.length === 0 ? <Empty>Brak spraw w tym widoku.</Empty> : shown.map((i) => <ModerationCard key={i.id} item={i} run={run} />)}
    </>
  );
}

function ModerationCard({ item, run }: { item: ModerationItem; run: Run }) {
  const [notes, setNotes] = useState(item.notes ?? '');
  const [falseReport, setFalseReport] = useState(false);
  const open = item.status === 'open';
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm }}>
        <T style={{ fontFamily: font.semibold }}>{item.userName ?? 'Bez imienia'}</T>
        <Row style={{ gap: space.xs }}>
          <Badge label={item.source === 'auto' ? 'Filtr' : 'Zgłoszenie'} tone="accent" />
          {!open ? <Badge label={item.status === 'banned' ? 'Zablokowane' : 'Przywrócone'} tone={item.status === 'banned' ? 'danger' : 'success'} /> : null}
        </Row>
      </Row>
      {item.reason ? <T>{REASON_LABEL[item.reason] ?? item.reason}{item.reporterName ? ` · zgłasza ${item.reporterName}` : ''}</T> : null}
      {item.details ? <T variant="muted">„{item.details}”</T> : null}
      {item.message ? <T variant="muted">Wiadomość: „{item.message}”</T> : null}
      {item.matchedTerms?.length ? <Meta>{`Wykryte: ${item.matchedTerms.join(', ')}`}</Meta> : null}
      <Meta>{`#${item.id} · ${timeAgo(item.createdAt)} · konto: ${item.userStatus ? ACCOUNT_LABEL[item.userStatus] ?? item.userStatus : '—'}`}</Meta>
      {open ? (
        <>
          <Field label="Notatka (widzą tylko moderatorzy)" value={notes} onChangeText={setNotes} maxLength={2000} />
          {item.source === 'report' ? (
            <Checkbox label="Zgłoszenie było fałszywe" checked={falseReport} onChange={setFalseReport}><T variant="small">Zgłoszenie było fałszywe (3 takie blokują zgłaszanie).</T></Checkbox>
          ) : null}
          <Row style={{ gap: space.sm }}>
            <Button style={{ flex: 1 }} variant="secondary" title="Przywróć" onPress={() => run(() => api.admin.resolveModeration(item.id, 'cleared', notes, falseReport))} />
            <Button style={{ flex: 1 }} variant="danger" title="Zablokuj" onPress={() => run(() => api.admin.resolveModeration(item.id, 'banned', notes, false))} />
          </Row>
        </>
      ) : item.notes ? <Meta>{`Notatka: ${item.notes}`}</Meta> : null}
    </GlassCard>
  );
}

/* ---------------------------- Problemy i pomysły ---------------------------- */

function FeedbackList({ items, run }: { items: FeedbackItem[]; run: Run }) {
  const [filter, setFilter] = useState<FeedbackStatus | 'all'>('nowe');
  const shown = items.filter((i) => filter === 'all' || i.status === filter);
  return (
    <>
      <Filter options={FEEDBACK_STATUSES} value={filter} onChange={setFilter} counts={countBy(items, (i) => i.status)} />
      {shown.length === 0 ? <Empty>Brak zgłoszeń w tym widoku.</Empty> : shown.map((i) => <FeedbackCard key={i.id} item={i} run={run} />)}
    </>
  );
}

function FeedbackCard({ item, run }: { item: FeedbackItem; run: Run }) {
  const [notes, setNotes] = useState(item.notes ?? '');
  const dirty = notes !== (item.notes ?? '');
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={FEEDBACK_KIND_LABEL[item.kind] ?? item.kind} tone={item.kind === 'blad' || item.kind === 'konto' ? 'danger' : 'accent'} />
        <Meta>{timeAgo(item.createdAt)}</Meta>
      </Row>
      <T>{item.message}</T>
      {item.photos?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {item.photos.map((uri, i) => (
            <Pressable key={uri} accessibilityRole="imagebutton" accessibilityLabel={`Zdjęcie ${i + 1} – otwórz`} onPress={() => Linking.openURL(uri)}>
              <Image source={{ uri }} style={{ width: 84, height: 112, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder }} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <Meta>{[`#${item.id}`, item.contactEmail ?? 'bez e-maila', item.platform, item.appVersion && `v${item.appVersion}`, item.testerName ? `tester: ${item.testerName}` : item.fromUser ? 'zalogowana osoba' : 'bez logowania'].filter(Boolean).join(' · ')}</Meta>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {FEEDBACK_STATUSES.map((s) => (
          <Chip key={s.id} small label={s.label} selected={item.status === s.id} onPress={() => run(() => api.admin.setFeedbackStatus(item.id, s.id, notes))} />
        ))}
      </View>
      <Field label="Notatka" value={notes} onChangeText={setNotes} maxLength={2000} />
      {dirty ? <Button variant="secondary" title="Zapisz notatkę" onPress={() => run(() => api.admin.setFeedbackStatus(item.id, item.status, notes))} /> : null}
    </GlassCard>
  );
}

/* ---------------------------- Nabór testerów ---------------------------- */

async function exportCsv(rows: TesterSignup[]) {
  const csv = testersCsv(rows);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexo-testerzy-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ message: csv, title: 'Testerzy Nexo' });
}

/** Wyłączenie całej strony przez programistę (ekran „Do zobaczenia!”); panel działa dalej. */
function SiteSwitch({ run }: { run: Run }) {
  const [offline, setOffline] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => { api.siteOffline().then(setOffline).catch(() => undefined); }, []));
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Strona</T>
      <ToggleRow
        label={offline ? 'Wyłączona' : 'Włączona'}
        description={offline
          ? 'Wszyscy widzą ekran „Do zobaczenia!” (wyłączone przez twórcę do startu dla testerów) z datami startu (testerzy 1.01.2027, premiera 1.04.2027) – aplikacja nie działa. Działają: panel, zapisy do testów (/testy) z czatem i zgłoszenia. Przełącz, żeby włączyć.'
          : 'Aplikacja działa normalnie. Przełącz, żeby ją wyłączyć: zamiast niej pojawi się ekran „Do zobaczenia!” (konta i dane zostają).'}
        value={offline === false}
        disabled={offline === null}
        onChange={(on) => run(async () => { await api.admin.setSiteOffline(!on); setOffline(!on); })}
      />
    </GlassCard>
  );
}

/** Zamknięte testy: czy można zakładać konta. */
function Registration({ run }: { run: Run }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const reload = useCallback(() => {
    api.registrationOpen().then(setOpen).catch(() => undefined);
    api.admin.listAccessCodes().then(setCodes).catch(() => undefined);
  }, []);
  useFocusEffect(reload);
  const generate = () => run(async () => {
    setFresh(await api.admin.createAccessCode(note));
    setNote('');
    setCodes(await api.admin.listAccessCodes());
  });
  const unused = codes.filter((c) => !c.usedAt && !c.revoked).length;
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Rejestracja</T>
      <ToggleRow
        label={open ? 'Otwarta' : 'Tylko z kodem dostępu'}
        description={open ? 'Każdy może założyć konto.' : 'Nowe konto założy tylko osoba z kodem dostępu (zamknięte testy). Istniejące konta działają normalnie.'}
        value={!!open}
        disabled={open === null}
        onChange={(v) => run(async () => { await api.admin.setRegistrationOpen(v); setOpen(v); })}
      />
      <T variant="label" style={{ marginTop: space.sm }}>Kody dostępu</T>
      <T variant="small">Jednorazowy kod do założenia konta. Pełny kod widać tylko teraz – skopiuj i wyślij (np. Messengerem).</T>
      <Field label="Dla kogo (opcjonalnie, tylko dla Ciebie)" value={note} onChangeText={setNote} maxLength={80} />
      <Button title="Wygeneruj kod" onPress={generate} />
      {fresh ? <AccessCodeBox code={fresh} /> : null}
      {codes.length ? <T variant="small">{`Niewykorzystane: ${unused} · wszystkie: ${codes.length}`}</T> : null}
      {codes.slice(0, 30).map((c) => (
        <Row key={c.id} style={{ justifyContent: 'space-between', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: font.semibold }}>{`…${c.hint}${c.note ? ` · ${c.note}` : ''}`}</T>
            <Meta>{c.usedAt ? `użyty ${timeAgo(c.usedAt)}` : c.revoked ? 'unieważniony' : `wolny · ${timeAgo(c.createdAt)}`}</Meta>
          </View>
          {!c.usedAt && !c.revoked ? (
            <Button title="Unieważnij" variant="ghost" style={{ minHeight: 36, paddingHorizontal: space.sm }} onPress={() => run(async () => { await api.admin.revokeAccessCode(c.id); setCodes(await api.admin.listAccessCodes()); })} />
          ) : null}
        </Row>
      ))}
    </GlassCard>
  );
}

/** Gotowa wiadomość z kodem dostępu i linkiem, który sam wpisuje kod. */
function accessMessage(code: string, name?: string | null) {
  const site = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://nexo-1sr.pages.dev';
  return `${name ? `Cześć ${name}! ` : ''}Twój kod dostępu do testów Nexo: ${code}\nZałóż konto (kod wpisze się sam): ${site}/auth/login?mode=signup&kod=${encodeURIComponent(code)}\nKod działa jeden raz.`;
}

/** Udostępnianie (iPhone / Android: Messenger, SMS…), a gdy go nie ma – kopiowanie. Zwraca, co się stało. */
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

/** Świeżo wygenerowany kod + wysłanie wiadomości. */
function AccessCodeBox({ code, name }: { code: string; name?: string | null }) {
  const [done, setDone] = useState<'shared' | 'copied' | null>(null);
  return (
    <View style={{ gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, padding: space.md }}>
      <T selectable style={{ fontFamily: font.bold, fontSize: 18, color: colors.accent, textAlign: 'center', letterSpacing: 1 }}>{code}</T>
      <Button title={done === 'copied' ? 'Skopiowano ✓' : 'Wyślij wiadomość z kodem'} variant="secondary" onPress={async () => setDone(await shareText(accessMessage(code, name)))} />
      <Meta>Pełny kod widać tylko teraz. Kod działa jeden raz.</Meta>
    </View>
  );
}

/** Czat z osobą z zapisów: rozmowa, odpowiedź i kod dostępu wysyłany prosto do rozmowy. */
function TesterChatBox({ item, run }: { item: TesterSignup; run: Run }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<TesterChatMessage[]>([]);
  const load = useCallback(async () => setMessages(await api.admin.testerChat(item.id)), [item.id]);
  useEffect(() => {
    if (!open) return;
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [open, load]);
  if (!open) {
    return <Button title={item.unread ? `Czat · ${item.unread} nowe` : 'Czat'} variant={item.unread ? 'primary' : 'secondary'} onPress={() => setOpen(true)} />;
  }
  return (
    <View style={{ gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, padding: space.md }}>
      <TesterChatList messages={messages} me="admin" />
      {!item.joined ? (
        <Button
          title={item.hasCode ? 'Wyślij nowy kod na czat' : 'Wyślij kod dostępu na czat'}
          onPress={() => run(async () => { await api.admin.testerSend(item.id, '', true); await load(); })}
        />
      ) : null}
      <TesterChatInput placeholder={`Napisz do: ${item.name}`} onSend={async (body) => { await api.admin.testerSend(item.id, body); await load(); }} />
      <Button title="Zwiń czat" variant="ghost" onPress={() => setOpen(false)} />
    </View>
  );
}

function TesterList({ items, run }: { items: TesterSignup[]; run: Run }) {
  const [filter, setFilter] = useState<TesterStatus | 'all'>('all');
  const [platform, setPlatform] = useState<TesterSignup['platform'] | 'all'>('all');
  const shown = useMemo(
    () => items.filter((i) => (filter === 'all' || i.status === filter) && (platform === 'all' || i.platform === platform)),
    [items, filter, platform],
  );
  const byPlatform = countBy(items, (i) => i.platform);
  return (
    <>
      <Registration run={run} />
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Zapisy</T>
        <Row style={{ justifyContent: 'space-between' }}>
          {TESTER_PLATFORMS.map((p) => (
            <View key={p.id} style={{ alignItems: 'center', flex: 1 }}>
              <T style={{ fontFamily: font.bold, fontSize: 24, color: colors.accent }}>{byPlatform[p.id] ?? 0}</T>
              <Meta>{p.label}</Meta>
            </View>
          ))}
        </Row>
        <T variant="small">Formularz zapisu: /testy (link do udostępnienia).</T>
      </GlassCard>
      <Filter options={TESTER_STATUSES} value={filter} onChange={setFilter} counts={countBy(items, (i) => i.status)} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Chip small label="Każda platforma" selected={platform === 'all'} onPress={() => setPlatform('all')} />
        {TESTER_PLATFORMS.map((p) => <Chip key={p.id} small label={p.label} selected={platform === p.id} onPress={() => setPlatform(p.id)} />)}
      </View>
      <Button variant="secondary" title={`Eksportuj CSV (${shown.length})`} disabled={shown.length === 0} onPress={() => exportCsv(shown)} />
      {shown.length === 0 ? <Empty>Brak zapisów w tym widoku.</Empty> : shown.map((t) => <TesterCard key={t.id} item={t} run={run} />)}
    </>
  );
}

function TesterCard({ item, run }: { item: TesterSignup; run: Run }) {
  const [notes, setNotes] = useState(item.notes ?? '');
  const [code, setCode] = useState<string | null>(null);
  const dirty = notes !== (item.notes ?? '');
  return (
    <GlassCard style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ fontFamily: font.semibold, flexShrink: 1 }} selectable>{item.name}</T>
        <Badge label={PLATFORM_LABEL[item.platform] ?? item.platform} tone="accent" />
      </Row>
      <Meta>{[item.device, item.city, timeAgo(item.createdAt)].filter(Boolean).join(' · ')}</Meta>
      {item.motivation ? <T variant="muted">„{item.motivation}”</T> : null}
      {item.joined || item.hasCode ? <Row>{item.joined ? <Badge label="Ma konto" tone="success" /> : <Badge label="Kod wysłany" tone="accent" />}</Row> : null}
      {item.hasChat ? (
        <TesterChatBox item={item} run={run} />
      ) : code ? <AccessCodeBox code={code} name={item.name} /> : item.joined ? null : (
        // zapisy sprzed czatu (29.11.2026): kod do wysłania np. Messengerem
        <Button
          title={item.hasCode ? 'Wyślij nowy kod dostępu' : 'Wyślij kod dostępu'}
          variant={item.hasCode ? 'secondary' : 'primary'}
          onPress={() => run(async () => setCode(await api.admin.createAccessCode(undefined, item.id)))}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {TESTER_STATUSES.map((s) => (
          <Chip key={s.id} small label={s.label} selected={item.status === s.id} onPress={() => run(() => api.admin.setTesterStatus(item.id, s.id, notes))} />
        ))}
      </View>
      <Field label="Notatka" value={notes} onChangeText={setNotes} maxLength={2000} />
      {dirty ? <Button variant="secondary" title="Zapisz notatkę" onPress={() => run(() => api.admin.setTesterStatus(item.id, item.status, notes))} /> : null}
    </GlassCard>
  );
}
