import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
import { leaveThen } from '../../lib/nav';
import { liveItem, useLiveStatus } from '../../lib/liveIsland';
import { refreshUnread, unreadLabel, useUnread } from '../../lib/unread';
import { openAppWindow, useWindowState } from '../../lib/desktop';
import { PENDING_WINDOW } from './AppWindow';
import { GlassCard } from '../GlassCard';
import { Icon, type IconName } from '../Icon';
import { TABS, bottomOffset } from '../TabBar';
import { T } from '../Text';
import { Wordmark } from '../Wordmark';
import { t } from '../../i18n';
import { NOW_WINDOW, NOW_DEFAULT } from './NowWindow';

/**
 * Dock na laptopie (opcja C, 14.12.2026): zamiast paska zakładek szklany pasek na dole jak w macOS – logo z tym, co dzieje się
 * na żywo, zakładki (Odkrywaj, Oczekujące, Czaty, Ty) z licznikami i kafelek „Teraz”, który otwiera / chowa okno „Teraz”
 * (kropka pod spodem = okno otwarte). Ta sama wysokość co pasek zakładek, więc ekrany nie zmieniają odstępów.
 */
export function DesktopDock() {
  const pathname = usePathname();
  const router = useRouter();
  const unread = useUnread();
  const live = useLiveStatus(true);
  const item = liveItem(live, pathname);
  const [now, setNow] = useWindowState(NOW_WINDOW, NOW_DEFAULT);
  const [pending, setPending] = useWindowState(PENDING_WINDOW, { x: -1, y: -1, open: false });
  useEffect(() => {
    void refreshUnread();
  }, [pathname]);

  const go = (href: string) => {
    if (href !== pathname) leaveThen(() => router.replace(href as never));
  };
  const badgeOf = (path: string) => (path === '/sparks' ? unread : path === '/pending' ? live?.pending ?? 0 : 0);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(0) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        <GlassCard padded={false} style={[StyleSheet.absoluteFill, styles.glass]} />
        <Pressable style={styles.brand} accessibilityRole="link" accessibilityLabel={item ? item.label : 'nexo'} onPress={() => item && router.push(item.href as never)}>
          <Wordmark size={20} beta />
          {item ? (
            <View style={styles.liveRow}>
              <View style={styles.dot} />
              <T style={styles.liveText} numberOfLines={1}>{item.short}</T>
            </View>
          ) : null}
        </Pressable>
        {TABS.map((tab) => tab.path === '/pending' ? (
          // Oczekujące na laptopie to okno obok karty (jak w projekcie C): kafelek otwiera / chowa je, kropka = otwarte.
          <DockTile key={tab.path} icon={tab.icon} label={t(tab.label)} active={pathname === tab.path} badge={badgeOf(tab.path)} dot={pending.open}
            onPress={() => (pending.open ? setPending({ open: false }) : openAppWindow(PENDING_WINDOW, { ref: '/pending' }))} />
        ) : (
          <DockTile key={tab.path} icon={tab.icon} label={t(tab.label)} active={pathname === tab.path} badge={badgeOf(tab.path)} onPress={() => go(tab.path)} />
        ))}
        <View style={styles.sep} />
        <DockTile icon="spark" label={t('Teraz')} active={false} dot={now.open} onPress={() => setNow({ open: !now.open })}
          a11y={now.open ? t('Schowaj okno Teraz') : t('Pokaż okno Teraz')} />
      </View>
    </View>
  );
}

function DockTile({ icon, label, active, badge = 0, dot, onPress, a11y }: { icon: IconName; label: string; active: boolean; badge?: number; dot?: boolean; onPress: () => void; a11y?: string }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={a11y ?? (badge ? t('{tab}, nieprzeczytane: {n}', { tab: label, n: badge }) : label)}
      onPress={onPress} style={(st: object) => [styles.tile, active && styles.tileActive, (st as { hovered?: boolean }).hovered && !active && styles.tileHover]}>
      <Icon name={icon} size={22} color={active ? colors.accent : colors.text} strokeWidth={active ? 2.2 : 1.8} />
      <T style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{label}</T>
      {badge ? <View style={styles.badge} pointerEvents="none"><T style={styles.badgeText}>{unreadLabel(badge)}</T></View> : null}
      {dot ? <View style={styles.openDot} pointerEvents="none" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', padding: 5, gap: 4, height: 66 },
  glass: { borderRadius: 33 },
  brand: { paddingLeft: space.md, paddingRight: space.md, marginRight: 4, gap: 2, justifyContent: 'center', borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.2)', maxWidth: 190 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  liveText: { fontFamily: font.semibold, fontSize: 12, color: colors.accent },
  tile: { width: 84, height: 56, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: 'transparent' },
  tileActive: { backgroundColor: 'rgba(255,125,176,0.22)', borderColor: 'rgba(255,125,176,0.55)' },
  tileHover: { backgroundColor: 'rgba(255,255,255,0.08)' },
  label: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
  labelActive: { color: colors.accent, fontFamily: font.bold },
  sep: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)', marginHorizontal: 4 },
  badge: { position: 'absolute', top: 3, right: 12, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  badgeText: { fontFamily: font.bold, fontSize: 11, lineHeight: 13, color: '#1a0610' },
  openDot: { position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.text },
});
