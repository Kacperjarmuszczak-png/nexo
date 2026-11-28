import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { MAIN_TABS } from './FloatingTabBar';
import { T } from './Text';
import { ProgressCounter } from './ui';

/** Górna pigułka: przełączanie widoków, postęp poznawania typu, granice i zgoda, ustawienia. */
export function MenuPill({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const go = (href: Href, replace = false) => {
    setOpen(false);
    replace ? router.replace(href) : router.push(href);
  };
  const pct = Math.round((me?.confidence ?? 0) * 100);

  return (
    <>
      <View style={[styles.wrap, { top: insets.top + space.sm }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={`Menu. Teraz: ${title}`} onPress={() => setOpen(true)}>
          <GlassCard padded={false} style={styles.pill}>
            <T style={{ fontFamily: font.bold, color: colors.accent }}>nexo</T>
            <T style={{ fontFamily: font.medium }}>{title}</T>
            <T style={{ color: colors.textMuted }}>☰</T>
          </GlassCard>
        </Pressable>
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Zamknij menu" />
        <View style={[styles.sheetWrap, { top: insets.top + space.sm }]}>
          <GlassCard style={styles.sheet}>
            <T variant="label">Widoki</T>
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              {MAIN_TABS.map((t) => (
                <Pressable key={t.path} accessibilityRole="button" onPress={() => go(t.href, true)} style={styles.item}>
                  <T style={{ fontFamily: font.semibold }}>{t.icon} {t.label}</T>
                </Pressable>
              ))}
            </View>
            <View style={{ gap: space.xs }}>
              <ProgressCounter current={pct} total={100} label="Nexo zna Twój typ (%)" />
              <T variant="small">Uczymy się z treningu i Twoich decyzji. Im więcej wyborów, tym trafniejsze propozycje.</T>
            </View>
            <Pressable accessibilityRole="button" onPress={() => go('/menu/boundaries')} style={styles.row}>
              <T>Granice i zgoda</T>
              <T style={{ color: colors.textMuted }}>›</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => go('/menu/settings')} style={styles.row}>
              <T>Ustawienia</T>
              <T style={{ color: colors.textMuted }}>›</T>
            </Pressable>
          </GlassCard>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  pill: { flexDirection: 'row', gap: space.md, alignItems: 'center', minHeight: MIN_TOUCH, paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: colors.tabBar },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheetWrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 460, gap: space.lg, backgroundColor: colors.tabBar },
  item: { minHeight: MIN_TOUCH, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder, justifyContent: 'center' },
  row: { minHeight: MIN_TOUCH + 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.glassBorder },
});
