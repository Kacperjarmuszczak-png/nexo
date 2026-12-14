import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
import { api } from '../../lib/api';
import { peekSparks } from '../../lib/api/cache';
import type { Spark } from '../../lib/api/types';
import { openAppWindow, useWindowState, type WinState } from '../../lib/desktop';
import { liveItem, useLiveStatus, type LiveItem } from '../../lib/liveIsland';
import { useSession } from '../../lib/session';
import { unreadLabel } from '../../lib/unread';
import { Icon } from '../Icon';
import { T } from '../Text';
import { TypeRing } from '../TypeRing';
import { t } from '../../i18n';
import { FloatingWindow, WIN_MARGIN } from './FloatingWindow';
import { CHAT_WINDOW, PENDING_WINDOW } from './AppWindow';

export const NOW_WINDOW = 'teraz';
/** x/y < 0 – domyślnie przy prawej krawędzi, pod wyspą. */
export const NOW_DEFAULT: WinState = { x: -1, y: -1, open: true };
const W = 320;

/**
 * Okno „Teraz” (opcja C, 14.12.2026): wyspa jako okno obok aplikacji – Twój typ, co się dzieje na żywo i rozmowy.
 * Rozmowa i Oczekujące otwierają się we własnych oknach (`AppWindow`), reszta – w aplikacji na środku.
 */
export function NowWindow() {
  const { me } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [win] = useWindowState(NOW_WINDOW, NOW_DEFAULT);
  const live = useLiveStatus(true);
  const [sparks, setSparks] = useState<Spark[] | null>(() => peekSparks());
  const [chatWin] = useWindowState(CHAT_WINDOW, { x: -1, y: -1, open: false });

  useEffect(() => {
    if (!win.open) return undefined;
    let alive = true;
    const load = () => api.listSparks().then((s) => alive && setSparks(s)).catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(id); };
  }, [win.open]);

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
  // Rozmowa z wiersza „na żywo” też w oknie; Oczekujące – w oknie Oczekujących.
  const open = (href: string) => {
    const chat = href.match(/^\/spark\/(.+)$/);
    if (chat) {
      const s = sparks?.find((x) => x.matchId === chat[1]);
      openAppWindow(CHAT_WINDOW, { ref: href, name: s?.name ?? t('Rozmowa') });
    } else if (href === '/pending') openAppWindow(PENDING_WINDOW, { ref: href });
    else router.push(href as never);
  };

  return (
    <FloatingWindow id={NOW_WINDOW} initial={NOW_DEFAULT} title={t('Teraz')} label={t('Okno Teraz')} width={W} maxHeight={640}
      place={({ width }) => ({ x: width - W - WIN_MARGIN, y: WIN_MARGIN })}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        <Pressable style={styles.typeRow} accessibilityRole="link" onPress={() => router.push('/menu/gust')}>
          <TypeRing pct={pct} size={54} stroke={5} />
          <View>
            <T style={styles.strong}>{t('Twój typ')}</T>
            <T variant="small" style={styles.muted}>{t('Nexo zna go w {pct}%', { pct })}</T>
          </View>
        </Pressable>

        <T style={styles.section}>{t('Teraz')}</T>
        {rows.length ? rows.map((r) => (
          <Pressable key={r.kind} accessibilityRole="link" onPress={() => open(r.href)} style={(st: object) => [styles.liveRow, (st as { hovered?: boolean }).hovered && styles.hover]}>
            {r.kind === 'typing' ? <View style={styles.dot} /> : <Icon name={r.icon === 'list' ? 'list' : r.icon === 'chat' ? 'chat' : 'calendar'} size={16} color={colors.accent} />}
            <T style={{ flex: 1 }} numberOfLines={1}>{r.label}</T>
            {r.kind === 'pending' && live?.pending ? <Badge n={live.pending} /> : null}
          </Pressable>
        )) : <T variant="small" style={styles.muted}>{t('Na razie cisza – nic nowego.')}</T>}

        <T style={styles.section}>{t('Rozmowy')}</T>
        {chats.length ? chats.map((c) => {
          const typing = live?.typing?.matchId === c.matchId;
          const shown = chatWin.open && chatWin.ref === `/spark/${c.matchId}`;
          return (
            <Pressable key={c.matchId} accessibilityRole="link" accessibilityLabel={c.name} onPress={() => open(`/spark/${c.matchId}`)}
              style={(st: object) => [styles.chat, ((st as { hovered?: boolean }).hovered || shown) && styles.hover]}>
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
    </FloatingWindow>
  );
}

function Badge({ n }: { n: number }) {
  return <View style={styles.badge}><T style={styles.badgeText}>{unreadLabel(n)}</T></View>;
}

const styles = StyleSheet.create({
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
