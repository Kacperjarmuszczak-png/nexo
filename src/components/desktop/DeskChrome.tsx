import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font } from '../../theme/tokens';
import { patchWindow, PILL_OPTIONS, togglePill, usePill, useWindowState, type PillOption, type WinState } from '../../lib/desktop';
import { liveItem, useLiveStatus } from '../../lib/liveIsland';
import { leaveThen } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { refreshUnread, unreadLabel, useUnread } from '../../lib/unread';
import { GlassCard } from '../GlassCard';
import { Icon, type IconName } from '../Icon';
import { bubbleFace } from '../IslandBubbles';
import { T } from '../Text';
import { TypeRing } from '../TypeRing';
import { Wordmark } from '../Wordmark';
import { t } from '../../i18n';
import { CHAT_INIT, CHAT_WIN, NOW_INIT, NOW_WIN, PENDING_INIT, PENDING_WIN } from './DeskWindows';

const PINK = '#FF6BB5';

/* ---------------- dock ---------------- */

/**
 * Dock z projektu C (15.12.2026): szklany pasek 92 px na dole – logo z „na żywo”, Odkrywaj, Oczekujące, Czaty, Twój gust, Ustawienia.
 * Oczekujące, Czaty i Twój gust otwierają / chowają okna (kropka pod spodem = okno otwarte; Twój gust = okno „Teraz”).
 */
export function DeskDock() {
  const pathname = usePathname();
  const router = useRouter();
  const unread = useUnread();
  const live = useLiveStatus(true);
  const item = liveItem(live, pathname);
  const [pending] = useWindowState(PENDING_WIN, PENDING_INIT);
  const [chat] = useWindowState(CHAT_WIN, CHAT_INIT);
  const [now] = useWindowState(NOW_WIN, NOW_INIT);
  useEffect(() => { void refreshUnread(); }, [pathname]);
  const toggle = (id: string, init: WinState, open: boolean) => patchWindow(id, init, { open: !open });
  const go = (href: string) => { if (href !== pathname) leaveThen(() => router.replace(href as never)); };

  return (
    <View pointerEvents="box-none" style={styles.dockWrap}>
      <View style={styles.dock} accessibilityRole="toolbar" aria-label={t('Wyspa')}>
        <GlassCard padded={false} style={[StyleSheet.absoluteFill, { borderRadius: 46 }]} />
        <Pressable style={styles.brand} accessibilityRole="link" accessibilityLabel={item?.label ?? 'nexo'} onPress={() => item && router.push(item.href as never)}>
          <Wordmark size={18} beta />
          {item ? (
            <View style={styles.liveLine}>
              <View style={styles.glowDot} />
              <T style={styles.liveText} numberOfLines={1}>{item.short}</T>
            </View>
          ) : null}
        </Pressable>
        <Tile icon="card" label={t('Odkrywaj')} active={pathname === '/discover'} onPress={() => go('/discover')} />
        <Tile icon="list" label={t('Oczekujące')} badge={live?.pending ?? 0} dot={pending.open} onPress={() => toggle(PENDING_WIN, PENDING_INIT, pending.open)} />
        <Tile icon="chat" label={t('Czaty')} badge={unread} dot={chat.open} onPress={() => toggle(CHAT_WIN, CHAT_INIT, chat.open)} />
        <Tile icon="heart" label={t('Twój gust')} dot={now.open} onPress={() => toggle(NOW_WIN, NOW_INIT, now.open)} />
        <Tile icon="settings" label={t('Ustawienia')} active={pathname === '/menu/settings'} onPress={() => router.push('/menu/settings')} />
      </View>
    </View>
  );
}

function Tile({ icon, label, active, badge = 0, dot, onPress }: { icon: IconName; label: string; active?: boolean; badge?: number; dot?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} accessibilityLabel={badge ? `${label}: ${badge}` : label} onPress={onPress}
      style={(s: object) => [styles.tile, active && styles.tileOn, !active && (s as { hovered?: boolean }).hovered && styles.tileHover]}>
      <Icon name={icon} size={22} color={active ? '#FFB3D1' : colors.text} strokeWidth={1.8} />
      <T style={styles.tileLabel} numberOfLines={1}>{label}</T>
      {badge ? <View style={styles.tileBadge}><T style={styles.badgeText}>{unreadLabel(badge)}</T></View> : null}
      <View style={[styles.openDot, { opacity: dot ? 1 : 0 }]} />
    </Pressable>
  );
}

/* ---------------- pigułka ✎ ---------------- */

const PILL_LABELS: Record<PillOption, string> = {
  typ: 'Twój typ', live: 'Na żywo', oczek: 'Oczekujące', nowe: 'Nowe wiadomości', randka: 'Randka', odlicz: 'Odliczanie',
};

/**
 * Pigułka u góry z projektu C: do 3 rzeczy (Twój typ, Na żywo, Oczekujące, Nowe wiadomości, Randka, Odliczanie), ✎ otwiera
 * „Twoja pigułka” – wybór z numerkami (kolejność). Wybór pamięta przeglądarka (`nexo-pigulka`).
 */
export function DeskPill() {
  const { me } = useSession();
  const pathname = usePathname();
  const items = usePill();
  const live = useLiveStatus(true);
  const unread = useUnread();
  const [edit, setEdit] = useState(false);
  const pct = Math.round((me?.confidence ?? 0) * 100);
  const data = { pct, live, unread };
  const liveNow = liveItem(live, pathname);

  return (
    <>
      <View pointerEvents="box-none" style={styles.pillWrap}>
        <View style={styles.pill}>
          <GlassCard padded={false} style={[StyleSheet.absoluteFill, { borderRadius: 32 }]} />
          {items.map((k, i) => (
            <View key={k} style={styles.pillItem}>
              {i > 0 ? <View style={styles.pillLine} /> : null}
              {k === 'typ' ? <TypeRing pct={pct} size={46} stroke={4} /> : k === 'live' ? (
                <View style={styles.pillLive}>
                  <View style={styles.glowDot} />
                  <T style={styles.pillLiveText} numberOfLines={1}>{liveNow?.short ?? t('Nic nowego')}</T>
                </View>
              ) : (
                <View style={styles.pillPlain}>
                  <T style={styles.pillValue} numberOfLines={1}>{bubbleFace(k, data).value}</T>
                  <T style={styles.pillCaption} numberOfLines={1}>{bubbleFace(k, data).caption}</T>
                </View>
              )}
            </View>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel={t('Dostosuj pigułkę')} onPress={() => setEdit(!edit)} style={styles.editBtn}>
            <Icon name="pencil" size={15} color={colors.text} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
      {edit ? (
        <View style={styles.editPanel}>
          <GlassCard padded={false} style={[StyleSheet.absoluteFill, { borderRadius: 26 }]} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 26, backgroundColor: 'rgba(40,14,28,0.82)' }]} />
          <View style={styles.editHead}>
            <T style={styles.editTitle}>{t('Twoja pigułka')}</T>
            <Pressable accessibilityRole="button" onPress={() => setEdit(false)} style={styles.doneBtn}>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(90deg,#FF9A7B,#FF6BB5)', borderRadius: 15 } as object]} />
              <T style={styles.doneText}>{t('Gotowe')}</T>
            </Pressable>
          </View>
          <T style={styles.editHint}>{t('Wybierz do 3 rzeczy – kolejność jak numerki.')}</T>
          {PILL_OPTIONS.map((k) => {
            const at = items.indexOf(k);
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: at >= 0 }} onPress={() => togglePill(k)} style={[styles.opt, at >= 0 && styles.optOn]}>
                <T style={styles.optText}>{t(PILL_LABELS[k])}</T>
                {at >= 0 ? <View style={styles.optNum}><T style={styles.optNumText}>{String(at + 1)}</T></View> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center', zIndex: 900 },
  dock: { height: 92, borderRadius: 46, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { gap: 4, paddingRight: 14, borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.2)', maxWidth: 200 },
  liveLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  glowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PINK, boxShadow: `0 0 10px ${PINK}` } as object,
  liveText: { fontSize: 13, color: '#FF9CC6' },
  tile: { width: 88, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: 'transparent' },
  tileOn: { backgroundColor: 'rgba(255,125,176,0.26)', borderColor: 'rgba(255,125,176,0.6)' },
  tileHover: { backgroundColor: 'rgba(255,255,255,0.08)' },
  tileLabel: { fontSize: 12, fontFamily: font.semibold, color: colors.text },
  tileBadge: { position: 'absolute', top: 4, right: 12, minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 12, lineHeight: 14, fontFamily: font.black, color: '#2a0a18' },
  openDot: { position: 'absolute', bottom: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  pillWrap: { position: 'absolute', left: 0, right: 0, top: 20, alignItems: 'center', zIndex: 900 },
  pill: { height: 64, borderRadius: 32, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillLine: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.22)', marginHorizontal: 6 },
  pillLive: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  pillLiveText: { fontSize: 14, fontFamily: font.semibold, color: colors.text },
  pillPlain: { minWidth: 52, height: 52, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  pillValue: { fontSize: 16, lineHeight: 18, fontFamily: font.bold, color: '#FF7DB0' },
  pillCaption: { fontSize: 10, lineHeight: 12, color: colors.text, opacity: 0.85 },
  editBtn: { width: 34, height: 34, borderRadius: 17, marginLeft: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  editPanel: { position: 'absolute', top: 100, left: '50%', marginLeft: -150, width: 300, borderRadius: 26, padding: 16, gap: 8, zIndex: 999 },
  editHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editTitle: { fontSize: 16, fontFamily: font.black, color: colors.text },
  doneBtn: { height: 30, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  doneText: { fontSize: 13, fontFamily: font.black, color: '#2a0a18' },
  editHint: { fontSize: 13, opacity: 0.8, color: colors.text },
  opt: { height: 42, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.06)', flexDirection: 'row', alignItems: 'center', gap: 10 },
  optOn: { backgroundColor: 'rgba(255,125,176,0.28)', borderColor: PINK },
  optText: { flex: 1, fontSize: 14, fontFamily: font.semibold, color: colors.text },
  optNum: { width: 22, height: 22, borderRadius: 11, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  optNumText: { fontSize: 12, fontFamily: font.black, color: '#2a0a18' },
});
