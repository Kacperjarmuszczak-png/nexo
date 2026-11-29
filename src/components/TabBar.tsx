import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, space } from '../theme/tokens';
import { api } from '../lib/api';
import { GlassCard } from './GlassCard';
import { Icon, type IconName } from './Icon';
import { T } from './Text';

export const TABS: { href: Href; path: string; label: string; icon: IconName }[] = [
  { href: '/discover', path: '/discover', label: 'Odkrywaj', icon: 'card' },
  { href: '/pending', path: '/pending', label: 'Oczekujące', icon: 'list' },
  { href: '/sparks', path: '/sparks', label: 'Iskry', icon: 'chat' },
  { href: '/me', path: '/me', label: 'Ty', icon: 'person' },
];

const BAR_HEIGHT = 66;

/** Odstęp paska od dołu ekranu: tuż nad paskiem „home” iPhone'a, a nie cały margines bezpieczeństwa wyżej. */
export function bottomOffset(insetBottom: number): number {
  return Math.max(insetBottom - 20, space.sm);
}

/** Ile miejsca treść ekranu musi zostawić wolnego nad pływającym paskiem. */
export function tabBarSpace(insetBottom: number): number {
  return bottomOffset(insetBottom) + BAR_HEIGHT + space.sm;
}

/**
 * Pływający, szklany pasek zakładek: ikona + podpis. Aktywna zakładka – różowa ikona i podpis
 * w delikatnej kapsułce; kropka przy „Iskry”, gdy jakaś iskra czeka na Twój ruch (ustalenie zasad).
 */
export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [sparkDot, setSparkDot] = useState(false);
  useEffect(() => {
    let alive = true;
    api.listSparks()
      .then((list) => alive && setSparkDot(list.some((s) => s.status === 'rules_pending' && !s.myRulesSet)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset(insets.bottom) }]}>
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
              <View>
                <Icon name={t.icon} size={22} color={active ? colors.accent : colors.text} strokeWidth={active ? 2.2 : 1.8} />
                {t.path === '/sparks' && sparkDot ? <View style={styles.dot} accessibilityLabel="Nowa iskra" /> : null}
              </View>
              <T style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{t.label}</T>
            </Pressable>
          );
        })}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, alignItems: 'center' },
  // Przezroczysty: lekkie rozmycie i delikatna ramka – zdjęcie karty widać pod paskiem.
  bar: { flexDirection: 'row', padding: 5, gap: 2, backgroundColor: 'rgba(26,10,16,0.62)', borderColor: 'rgba(255,244,247,0.16)', borderRadius: 30, width: '100%', maxWidth: 440 },
  tab: { flex: 1, minHeight: BAR_HEIGHT - 10, minWidth: MIN_TOUCH, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabActive: { backgroundColor: 'rgba(255,244,247,0.1)' },
  label: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
  labelActive: { color: colors.accent, fontFamily: font.bold },
  dot: { position: 'absolute', top: -3, right: -5, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: 'rgba(18,4,8,0.9)' },
});
