import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
import { api, toNexoError } from '../../lib/api';
import { peekPending, peekSparks } from '../../lib/api/cache';
import type { Card, Message, Spark } from '../../lib/api/types';
import { celebrateMatch } from '../../lib/celebrate';
import { patchWindow, useWindowState, type WinState } from '../../lib/desktop';
import { liveItem, useLiveStatus, WEEKDAYS } from '../../lib/liveIsland';
import { useSession } from '../../lib/session';
import { refreshUnread, unreadLabel } from '../../lib/unread';
import { Icon } from '../Icon';
import { Portrait } from '../Portrait';
import { T } from '../Text';
import { TypeRing } from '../TypeRing';
import { t } from '../../i18n';
import { DeskWindow, EDGE } from './DeskWindow';

export const NOW_WIN = 'teraz';
export const CHAT_WIN = 'rozmowa';
export const PENDING_WIN = 'oczekujace';
/** Domyślnie jak w projekcie C: „Teraz” i rozmowa otwarte, Oczekujące schowane. */
export const NOW_INIT: WinState = { x: -1, y: -1, open: true };
export const CHAT_INIT: WinState = { x: -1, y: -1, open: true };
export const PENDING_INIT: WinState = { x: -1, y: -1, open: false };

const PINK = '#FF6BB5';
const GRAD = ['#FF9A7B', '#FF6BB5'];

/** Lista rozmów (wspólna dla okien), odświeżana co 20 s. */
function useSparks(active: boolean): Spark[] | null {
  const [s, setS] = useState<Spark[] | null>(() => peekSparks());
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const load = () => api.listSparks().then((x) => alive && setS(x)).catch(() => {});
    load();
    const id = setInterval(load, 20_000);
    return () => { alive = false; clearInterval(id); };
  }, [active]);
  return s;
}

export function openChatWindow(matchId: string): void {
  patchWindow(CHAT_WIN, CHAT_INIT, { open: true, ref: matchId });
}

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
function dateChip(at: string): string {
  const d = new Date(at);
  const today = new Date().toDateString() === d.toDateString();
  return `${today ? t('dziś') : t(WEEKDAYS[d.getDay()])} ${hhmm(d)}`;
}

/* ---------------- Teraz ---------------- */

/** Okno „Teraz” (projekt C): Twój typ, rzeczy na żywo i rozmowy. Wiersz rozmowy otwiera ją w oknie „Rozmowa”. */
export function NowWindow() {
  const { me } = useSession();
  const router = useRouter();
  const [win] = useWindowState(NOW_WIN, NOW_INIT);
  const [chat] = useWindowState(CHAT_WIN, CHAT_INIT);
  const live = useLiveStatus(true);
  const sparks = useSparks(win.open);
  const pct = Math.round((me?.confidence ?? 0) * 100);
  const typing = live?.typing ?? null;
  const date = live?.date ? liveItem({ typing: null, date: live.date, pending: 0 }, '') : null;
  const chats = (sparks ?? []).filter((s) => !s.ended).slice(0, 8);

  return (
    <DeskWindow id={NOW_WIN} initial={NOW_INIT} title={t('Wyspa · Teraz')} w={316} h={700} place={({ width }) => ({ x: width - 316 - EDGE, y: EDGE })}>
      <ScrollView contentContainerStyle={styles.nowBody}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/menu/gust')} style={styles.row12}>
          <TypeRing pct={pct} size={54} stroke={5} />
          <View>
            <T style={styles.h16}>{t('Twój typ')}</T>
            <T style={styles.sub12}>{t('Nexo zna go w {pct}%', { pct })}</T>
          </View>
        </Pressable>

        <T style={styles.caps}>{t('Teraz')}</T>
        <View style={{ gap: 8 }}>
          {typing ? (
            <Pressable accessibilityRole="link" onPress={() => openChatWindow(typing.matchId)} style={(s: object) => [styles.liveRow, (s as { hovered?: boolean }).hovered && styles.hover]}>
              <View style={styles.glowDot} />
              <T style={styles.liveText}>{t('{name} pisze…', { name: typing.name })}</T>
              <Icon name="chat" size={16} color={colors.text} />
            </Pressable>
          ) : null}
          {date && live?.date ? (
            <Pressable accessibilityRole="link" onPress={() => openChatWindow(live.date!.matchId)} style={(s: object) => [styles.liveRow, (s as { hovered?: boolean }).hovered && styles.hover]}>
              <Icon name="calendar" size={16} color="#FFB3D1" />
              <T style={styles.liveText}>{date.short}</T>
            </Pressable>
          ) : null}
          {live?.pending ? (
            <Pressable accessibilityRole="link" onPress={() => patchWindow(PENDING_WIN, PENDING_INIT, { open: true })} style={(s: object) => [styles.liveRow, (s as { hovered?: boolean }).hovered && styles.hover]}>
              <Icon name="list" size={16} color="#FFB3D1" />
              <T style={styles.liveText}>{t('Nowe w Oczekujących')}</T>
              <Badge n={live.pending} />
            </Pressable>
          ) : null}
          {!typing && !date && !live?.pending ? <T style={styles.sub12}>{t('Na razie cisza – nic nowego.')}</T> : null}
        </View>

        <T style={styles.caps}>{t('Rozmowy')}</T>
        <View style={{ gap: 4 }}>
          {chats.map((c) => {
            const isTyping = typing?.matchId === c.matchId;
            const on = chat.open && chat.ref === c.matchId;
            return (
              <Pressable key={c.matchId} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => openChatWindow(c.matchId)}
                style={(s: object) => [styles.chatRow, ((s as { hovered?: boolean }).hovered || on) && styles.chatOn]}>
                <Avatar spark={c} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <T style={styles.name15} numberOfLines={1}>{c.name}</T>
                  <T style={[styles.sub13, isTyping && { color: '#FF9CC6', opacity: 1 }]} numberOfLines={1}>
                    {isTyping ? t('pisze…') : c.quiet === 'waiting' ? t('{name} czeka na Twoją odpowiedź', { name: c.name }) : c.score != null ? t('{score}% dopasowania', { score: c.score }) : ' '}
                  </T>
                </View>
                {c.unread ? <Badge n={c.unread} /> : null}
              </Pressable>
            );
          })}
          {sparks && !chats.length ? <T style={styles.sub12}>{t('Tu pojawią się rozmowy po dopasowaniu.')}</T> : null}
        </View>
      </ScrollView>
    </DeskWindow>
  );
}

/* ---------------- Rozmowa ---------------- */

/** Okno „Rozmowa” (projekt C): nagłówek z osobą, dymki, „Przeczytane”, „pisze…” i pole wiadomości. */
export function ChatWindow() {
  const { me } = useSession();
  const [win] = useWindowState(CHAT_WIN, CHAT_INIT);
  const sparks = useSparks(win.open);
  const active = (sparks ?? []).filter((s) => !s.ended);
  const spark = active.find((s) => s.matchId === win.ref) ?? active[0] ?? null;
  const matchId = spark?.matchId ?? null;
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [state, setState] = useState<{ readUpTo: string | null; typing: boolean }>({ readUpTo: null, typing: false });
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (!win.open || !matchId) return undefined;
    let alive = true;
    let lastSeen = '';
    setMsgs([]);
    const load = async () => {
      try {
        const [m, s] = await Promise.all([api.listMessages(matchId), api.chatState(matchId).catch(() => ({ readUpTo: null, typing: false }))]);
        if (!alive) return;
        setMsgs(m);
        setState(s);
        // Otwarte okno = rozmowa przeczytana, także wiadomości, które doszły w trakcie (licznik w docku gaśnie).
        const last = m.at(-1)?.id ?? '';
        if (last !== lastSeen) {
          lastSeen = last;
          api.markRead(matchId).then(refreshUnread).catch(() => {});
        }
      } catch {
        // spróbujemy przy następnym odświeżeniu
      }
    };
    void load();
    const id = setInterval(load, 4000);
    return () => { alive = false; clearInterval(id); };
  }, [win.open, matchId]);

  const send = async () => {
    const body = text.trim();
    if (!body || !matchId) return;
    setText('');
    setErr(null);
    try {
      await api.sendMessage(matchId, body);
      setMsgs(await api.listMessages(matchId));
    } catch (e) {
      setText(body);
      setErr(toNexoError(e).message);
    }
  };

  const mine = (m: Message) => m.senderId === me?.id;
  const lastMine = [...msgs].reverse().find(mine);
  const read = !!lastMine && !!state.readUpTo && msgs.findIndex((m) => m.id === state.readUpTo) >= msgs.indexOf(lastMine);
  const shown = msgs.slice(-40);

  return (
    <DeskWindow id={CHAT_WIN} initial={CHAT_INIT} title={spark ? t('Rozmowa · {name}', { name: spark.name }) : t('Rozmowa')} w={400} h={480} place={() => ({ x: 40, y: 200 })}>
      {spark ? (
        <View style={{ flex: 1 }}>
          <View style={styles.chatHead}>
            <Avatar spark={spark} size={36} ring={spark.verified} />
            <View>
              <T style={styles.name15b}>{spark.name}</T>
              {spark.score != null ? <T style={styles.sub12}>{t('{score}% dopasowania', { score: spark.score })}</T> : null}
            </View>
            <View style={{ flex: 1 }} />
            {spark.date?.at ? <View style={styles.chip}><T style={styles.chipText}>{dateChip(spark.date.at)}</T></View> : null}
          </View>
          <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.msgs} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
            {shown.length ? null : <T style={[styles.sub12, { textAlign: 'center' }]}>{t('Napisz pierwszą wiadomość.')}</T>}
            {shown.map((m) => (
              <View key={m.id} style={[styles.bubble, mine(m) ? styles.bubbleMe : styles.bubbleThem]}>
                {mine(m) ? <GradientFill /> : null}
                <T style={[styles.bubbleText, mine(m) && { color: '#2a0a18' }]}>
                  {m.kind === 'voice' ? `🎤 ${t('Wiadomość głosowa')}` : m.body}
                </T>
              </View>
            ))}
            {read ? <T style={styles.read}>{t('Przeczytane')}</T> : null}
            {state.typing ? <View style={[styles.bubble, styles.bubbleThem]}><T style={styles.dots}>•••</T></View> : null}
          </ScrollView>
          {err ? <T style={[styles.sub12, { color: colors.danger, paddingHorizontal: 16 }]}>{err}</T> : null}
          {spark.ended ? null : (
            <View style={styles.inputRow}>
              <TextInput value={text} onChangeText={setText} onSubmitEditing={send} placeholder={t('Napisz wiadomość…')} placeholderTextColor="rgba(255,255,255,0.55)"
                accessibilityLabel={t('Wiadomość')} style={styles.input} />
              <Pressable accessibilityRole="button" accessibilityLabel={t('Wyślij')} onPress={send} style={styles.sendBtn}>
                <GradientFill round />
                <Icon name="send" size={18} color="#2a0a18" strokeWidth={2.4} />
              </Pressable>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.center}><T style={styles.sub12}>{sparks ? t('Tu pojawią się rozmowy po dopasowaniu.') : ' '}</T></View>
      )}
    </DeskWindow>
  );
}

/* ---------------- Oczekujące ---------------- */

/** Okno „Oczekujące” (projekt C): dwie osoby obok siebie ze zdjęciem i „Nie” / „Tak”. */
export function PendingWindow() {
  const [win] = useWindowState(PENDING_WIN, PENDING_INIT);
  const [cards, setCards] = useState<Card[] | null>(() => peekPending());
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!win.open) return undefined;
    let alive = true;
    const load = () => api.getPending().then((c) => alive && setCards(c)).catch(() => {});
    load();
    const id = setInterval(load, 20_000);
    return () => { alive = false; clearInterval(id); };
  }, [win.open]);

  const decide = async (c: Card, decision: 'approve' | 'reject') => {
    setErr(null);
    setCards((all) => (all ?? []).filter((x) => x.id !== c.id));
    try {
      const { matchId } = await api.decide(c.id, decision);
      if (matchId) celebrateMatch({ matchId, name: c.name, photoUrl: c.photoUrl, hue: c.hue, seed: c.id });
    } catch (e) {
      setErr(toNexoError(e).message);
    }
  };
  const two = (cards ?? []).slice(0, 2);

  return (
    <DeskWindow id={PENDING_WIN} initial={PENDING_INIT} title={t('Oczekujące')} w={400} h={300} place={({ width, height }) => ({ x: Math.round(width / 2 - 160), y: height - 400 })}>
      <View style={styles.pendBody}>
        {two.map((c) => (
          <View key={c.id} style={{ flex: 1, gap: 8 }}>
            <View style={styles.pendPhoto}>
              <Portrait uri={c.photoUrl} hue={c.hue} seed={c.id} style={StyleSheet.absoluteFill} large />
              <T style={styles.pendName}>{`${c.name} ${c.age}`}</T>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Nie: {name}', { name: c.name })} onPress={() => decide(c, 'reject')} style={styles.noBtn}>
                <T style={styles.noText}>{t('Nie')}</T>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Tak: {name}', { name: c.name })} onPress={() => decide(c, 'approve')} style={styles.yesBtn}>
                <GradientFill round horizontal />
                <T style={styles.yesText}>{t('Tak')}</T>
              </Pressable>
            </View>
          </View>
        ))}
        {cards && !two.length ? <View style={styles.center}><T style={styles.sub12}>{t('Na razie nikt nie czeka')}</T></View> : null}
      </View>
      {err ? <T style={[styles.sub12, { color: colors.danger, paddingHorizontal: 14 }]}>{err}</T> : null}
    </DeskWindow>
  );
}

/* ---------------- drobne ---------------- */

function Badge({ n }: { n: number }) {
  return <View style={styles.badge}><T style={styles.badgeText}>{unreadLabel(n)}</T></View>;
}

function Avatar({ spark, size, ring }: { spark: Spark; size: number; ring?: boolean }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, ring && { boxShadow: '0 0 0 2px #3ED598' } as object]}>
      <Portrait uri={spark.photoUrl} hue={spark.hue} seed={spark.otherId} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Gradient jak w projekcie (#FF9A7B → #FF6BB5) – w CSS, bo okna są tylko na webie. */
function GradientFill({ round, horizontal }: { round?: boolean; horizontal?: boolean }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(${horizontal ? 90 : 135}deg, ${GRAD[0]}, ${GRAD[1]})`, borderRadius: round ? 999 : 0 } as object]} />;
}

const styles = StyleSheet.create({
  nowBody: { paddingVertical: 14, paddingHorizontal: 16, gap: 12 },
  row12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  h16: { fontFamily: font.black, fontSize: 16, color: colors.text },
  sub12: { fontSize: 12, color: colors.text, opacity: 0.8 },
  sub13: { fontSize: 13, color: colors.text, opacity: 0.78 },
  caps: { fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', opacity: 0.75, fontFamily: font.bold, color: colors.text },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  hover: { backgroundColor: 'rgba(255,255,255,0.14)' },
  liveText: { flex: 1, fontSize: 14, color: colors.text },
  glowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PINK, boxShadow: `0 0 10px ${PINK}` } as object,
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: 'transparent' },
  chatOn: { backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'rgba(255,255,255,0.18)' },
  name15: { fontSize: 15, fontFamily: font.bold, color: colors.text },
  name15b: { fontSize: 15, fontFamily: font.black, color: colors.text },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 12, lineHeight: 14, fontFamily: font.black, color: '#2a0a18' },
  chatHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16 },
  chip: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  chipText: { fontSize: 12, color: colors.text },
  msgs: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 12, gap: 7 },
  bubble: { maxWidth: '78%', paddingVertical: 9, paddingHorizontal: 13, overflow: 'hidden' },
  bubbleThem: { alignSelf: 'flex-start', borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: 'rgba(255,255,255,0.14)' },
  bubbleMe: { alignSelf: 'flex-end', borderRadius: 18, borderBottomRightRadius: 6 },
  bubbleText: { fontSize: 14, lineHeight: 19, color: colors.text },
  read: { alignSelf: 'flex-end', fontSize: 11, opacity: 0.7, color: colors.text },
  dots: { fontSize: 14, letterSpacing: 3, color: colors.text },
  inputRow: { flexDirection: 'row', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' },
  input: { flex: 1, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.08)', color: colors.text, paddingHorizontal: 14, fontSize: 14, outlineStyle: 'none' } as object,
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  pendBody: { flex: 1, flexDirection: 'row', gap: 12, padding: 14 },
  pendPhoto: { height: 190, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end' },
  pendName: { position: 'absolute', left: 10, bottom: 8, fontSize: 16, fontFamily: font.black, color: colors.text, textShadow: '0 1px 6px rgba(0,0,0,0.6)' } as object,
  noBtn: { flex: 1, height: 34, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  noText: { fontSize: 13, fontFamily: font.bold, color: colors.text },
  yesBtn: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  yesText: { fontSize: 13, fontFamily: font.black, color: '#2a0a18' },
});
