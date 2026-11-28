import { usePathname, useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { T } from './Text';

export const MAIN_TABS: { href: Href; path: string; label: string; icon: string }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: '✦' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: '◷' },
  { href: '/sparks', path: '/sparks', label: 'Iskry', icon: '♡' },
];

export const TAB_BAR_SPACE = 96;

/** Pływający, szklany pasek zakładek na dole ekranu. */
export function FloatingTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, space.md) }]}>
      <GlassCard padded={false} style={styles.bar} accessibilityRole="tablist">
        {MAIN_TABS.map((t) => {
          const active = pathname === t.path;
          return (
            <Pressable
              key={t.path}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t.label}
              onPress={() => router.replace(t.href)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <T style={{ color: active ? colors.textOnAccent : colors.accent, fontSize: 16 }}>{t.icon}</T>
              <T style={{ color: active ? colors.textOnAccent : colors.text, fontFamily: font.semibold, fontSize: 13 }}>{t.label}</T>
            </Pressable>
          );
        })}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: space.xs, gap: space.xs, backgroundColor: colors.tabBar, borderRadius: radius.pill, width: '100%', maxWidth: 420 },
  tab: { flex: 1, minHeight: MIN_TOUCH + 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabActive: { backgroundColor: colors.accent },
});
