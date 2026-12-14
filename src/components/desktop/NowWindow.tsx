import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
import { api } from '../../lib/api';
import { peekSparks } from '../../lib/api/cache';
import type { Spark } from '../../lib/api/types';
import { useWindowState, type WinState } from '../../lib/desktop';
import { liveItem, useLiveStatus, type LiveItem } from '../../lib/liveIsland';
import { openChat } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { unreadLabel } from '../../lib/unread';
import { GlassCard } from '../GlassCard';
import { Icon } from '../Icon';
import { T } from '../Text';
import { TypeRing } from '../TypeRing';
import { t } from '../../i18n';

export const NOW_WINDOW = 'teraz';
/** x/y < 0 – domyślnie przy prawej krawędzi, pod wyspą. */
export const NOW_DEFAULT: WinState = { x: -1, y: -1, open: true };
const W = 320;
/** Margines od krawędzi okna przeglądarki, do którego okno się przyciąga (jak w macOS). */
const M = 24;
const SNAP = 20;
const HEAD_H = 44;
/** Dół zostaje na dock. */
const DOCK_SPACE = 96;

/**
 * Okno „Teraz” (opcja C, 14.12.2026): wyspa jako okno obok aplikacji – Twój typ, co się dzieje na żywo i rozmowy.
 * Przeciągasz za górny pasek (przy krawędziach się przyciąga), „–” chowa do docka, kafelek „Teraz” w docku otwiera.
 * Położenie pamięta przeglądarka (`nexo-okna`).
 */
export function NowWindow() {
  const { me } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [win, setWin] = useWindowState(NOW_WINDOW, NOW_DEFAULT);
  const live = useLiveStatus(true);
  const [sparks, setSparks] = useState<Spark[] | null>(() => peekSparks());
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!win.open) return;
    let alive = true;
    const load = () => api.listSparks().then((s) => alive && setSparks(s)).catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, [win.open]);

  const h = Math.min(640, height - M - DOCK_SPACE);
  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(x, M - W + 80), width - 80),
    y: Math.min(Math.max(y, 0), height - DOCK_SPACE - HEAD_H),
  });
  const pos = win.x < 0 || win.y < 0 ? { x: width - W - M, y: M } : clamp(win.x, win.y);
  // Okno przesunięte niżej skraca się, żeby nie wchodzić na dock (najwyżej do samego paska).
  const winH = Math.max(HEAD_H, Math.min(h, height - DOCK_SPACE - pos.y));

  if (!win.open) return null;

  const onDown = (e: { nativeEvent: PointerEvent; currentTarget: unknown }) => {
    const ev = e.nativeEvent;
    // „–” na pasku nie zaczyna przeciągania (przechwycenie wskaźnika zabierało mu kliknięcie).
    if ((ev.target as Element | null)?.closest?.('[role="button"]')) return;
    drag.current = { dx: ev.clientX - pos.x, dy: ev.clientY - pos.y };
    setDragging(true);
    (e.currentTarget as Element).setPointerCapture?.(ev.pointerId);
  };
  const onMove = (e: { nativeEvent: PointerEvent }) => {
    const d = drag.current;
    if (!d) return;
    let { x, y } = clamp(e.nativeEvent.clientX - d.dx, e.nativeEvent.clientY - d.dy);
    if (Math.abs(x - M) < SNAP) x = M;
    if (Math.abs(x + W - (width - M)) < SNAP) x = width - M - W;
    if (Math.abs(y - M) < SNAP) y = M;
    setWin({ x, y }, false);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    setWin({}, true);
  };

  const pct = Math.round((me?.confidence ?? 0) * 100);
  const rows: LiveItem[] = [];
  const now = liveItem(live, pathname);
  if (now) rows.push(now);
  if (live?.date && now?.kind !== 'date' && now?.kind !== 'ask') {
    const d = liveItem({ typing: null, date: live.date, pending: 0 }, pathname);
    if (d) rows.push(d);
  }
  if (live?.pending && now?.kind !== 'pending') {
    rows.push({ kind: 'pending', label: t('Oczekujące: {n}', { n: live.pending }), short: '', hint: '', icon: 'list', href: '/pending' });
  }
  const chats = (sparks ?? []).filter((s) => !s.ended).slice(0, 6);
  const go = (href: string) => router.push(href as never);

  // Zdarzenia wskaźnika (tylko web – okno jest tylko na laptopie).
  const dragProps = { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp } as object;

  return (
    <View style={[styles.win, { left: pos.x, top: pos.y, width: W, height: winH }, dragging && styles.lifted]} accessibilityRole="none" aria-label={t('Okno Teraz')}>
      <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.glass]} />
      <View style={[styles.head, { cursor: dragging ? 'grabbing' : 'grab' } as object]} {...dragProps}>
        <View style={styles.grip} aria-hidden>
          {[0, 1, 2].map((i) => <View key={i} style={styles.gripDot} />)}
        </View>
        <T style={styles.title}>{t('Teraz')}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Schowaj do docka')} onPress={() => setWin({ open: false })} style={styles.min}>
          <Icon name="minus" size={14} color={colors.text} strokeWidth={2.6} />
        </Pressable>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        <Pressable style={styles.typeRow} accessibilityRole="link" onPress={() => go('/menu/gust')}>
          <TypeRing pct={pct} size={54} stroke={5} />
          <View>
            <T style={styles.strong}>{t('Twój typ')}</T>
            <T variant="small" style={styles.muted}>{t('Nexo zna go w {pct}%', { pct })}</T>
          </View>
        </Pressable>

        <T style={styles.section}>{t('Teraz')}</T>
        {rows.length ? rows.map((r) => (
          <Pressable key={r.kind} accessibilityRole="link" onPress={() => go(r.href)} style={(st: object) => [styles.liveRow, (st as { hovered?: boolean }).hovered && styles.hover]}>
            {r.kind === 'typing' ? <View style={styles.dot} /> : <Icon name={r.icon === 'list' ? 'list' : r.icon === 'chat' ? 'chat' : 'calendar'} size={16} color={colors.accent} />}
            <T style={{ flex: 1 }} numberOfLines={1}>{r.label}</T>
            {r.kind === 'pending' && live?.pending ? <Badge n={live.pending} /> : null}
          </Pressable>
        )) : <T variant="small" style={styles.muted}>{t('Na razie cisza – nic nowego.')}</T>}

        <T style={styles.section}>{t('Rozmowy')}</T>
        {chats.length ? chats.map((c) => {
          const typing = live?.typing?.matchId === c.matchId;
          return (
            <Pressable key={c.matchId} accessibilityRole="link" accessibilityLabel={c.name} onPress={() => openChat(c.matchId)}
              style={(st: object) => [styles.chat, ((st as { hovered?: boolean }).hovered || pathname === `/spark/${c.matchId}`) && styles.hover]}>
              {c.photoUrl ? <Image source={{ uri: c.photoUrl }} style={styles.avatar} /> : (
                <View style={[styles.avatar, styles.initial]}><T style={styles.strong}>{c.name.slice(0, 1)}</T></View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <T style={styles.strong} numberOfLines={1}>{c.name}</T>
                <T variant="small" numberOfLines={1} style={typing ? { color: colors.accent } : styles.muted}>
                  {typing ? t('pisze…') : c.score != null ? t('{score}% dopasowania', { score: c.score }) : ' '}
                </T>
              </View>
              {c.unread ? <Badge n={c.unread} /> : null}
            </Pressable>
          );
        }) : sparks ? <T variant="small" style={styles.muted}>{t('Tu pojawią się rozmowy po dopasowaniu.')}</T> : null}
      </ScrollView>
    </View>
  );
}

function Badge({ n }: { n: number }) {
  return <View style={styles.badge}><T style={styles.badgeText}>{unreadLabel(n)}</T></View>;
}

const styles = StyleSheet.create({
  win: { position: 'absolute', borderRadius: 28, overflow: 'hidden', zIndex: 50, boxShadow: '0 20px 60px rgba(0,0,0,0.4)' } as object,
  lifted: { boxShadow: '0 30px 80px rgba(0,0,0,0.55)' } as object,
  glass: { borderRadius: 28 },
  head: { height: HEAD_H, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)', userSelect: 'none', touchAction: 'none' } as object,
  grip: { flexDirection: 'row', gap: 4 },
  gripDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.5)' },
  title: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.text },
  min: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  body: { padding: space.md, gap: space.sm },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xs },
  strong: { fontFamily: font.bold, fontSize: 15, color: colors.text },
  muted: { color: colors.textMuted },
  section: { fontFamily: font.bold, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: colors.textMuted, marginTop: space.sm },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  hover: { backgroundColor: 'rgba(255,255,255,0.14)' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  chat: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  initial: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,125,176,0.35)' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  badgeText: { fontFamily: font.bold, fontSize: 12, lineHeight: 14, color: '#1a0610' },
});
