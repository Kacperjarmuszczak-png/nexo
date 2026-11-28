import { usePathname, useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { Icon, type IconName } from './Icon';

export const TABS: { href: Href; path: string; label: string; icon: IconName }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: 'card' },
  { href: '/sparks', path: '/sparks', label: 'Iskry i rozmowy', icon: 'chat' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: 'list' },
  { href: '/me', path: '/me', label: 'Ty', icon: 'person' },
];

/** Wysokość, którą treść ekranu musi zostawić wolną nad pływającym paskiem. */
export const TAB_BAR_SPACE = 104;

/** Pływający, szklany pasek zakładek z samymi ikonami (etykiety dla czytników ekranu). */
export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, space.md) + space.xs }]}>
      <GlassCard padded={false} style={styles.bar} accessibilityRole="tablist">
        {TABS.map((t) => {
          const active = pathname === t.path || (t.path === '/discover' && pathname === '/train');
          return (
            <Pressable
              key={t.path}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t.label}
              onPress={() => router.replace(t.href)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Icon name={t.icon} size={24} color={active ? colors.accent : colors.text} />
            </Pressable>
          );
        })}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.xxl, right: space.xxl, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: 6, gap: 4, backgroundColor: 'rgba(29,8,16,0.75)', borderRadius: radius.pill, width: '100%', maxWidth: 340 },
  tab: { flex: 1, minHeight: MIN_TOUCH + 10, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder, flex: 1.5 },
});
