import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { describeType, TRAINING_ROUND_SIZE } from '../lib/matching';
import { useSession } from '../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { IconRow, ProgressRow } from './bits';
import { GlassCard } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';
import { Chip } from './ui-chip';

export type Section = 'Odkrywaj' | 'Trening' | 'Oczekujące' | 'Podobieństwo' | 'Iskry' | 'Iskra' | 'Ty' | 'Granice i zgoda' | 'Ustawienia';

/**
 * Górna pigułka: „Nexo  [widok] ⌄”. Po rejestracji otwiera menu:
 * przełączanie widoków, postęp poznawania typu, granice i zgoda, ustawienia.
 */
export function HeaderPill({ title, menu = true }: { title: string; menu?: boolean }) {
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const enabled = menu && me?.onboardingStep === 'done' && me.status === 'active';
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole={enabled ? 'button' : 'header'}
        accessibilityLabel={enabled ? `Menu. Teraz: ${title}` : title}
        disabled={!enabled}
        onPress={() => setOpen(true)}
      >
        <GlassCard padded={false} style={styles.pill}>
          <T style={styles.brand}>Nexo</T>
          <View style={styles.right}>
            <T style={styles.section} numberOfLines={1}>{title}</T>
            {enabled ? <Icon name="chevron-down" size={16} color={colors.textMuted} /> : null}
          </View>
        </GlassCard>
      </Pressable>
      {enabled ? <MenuPanel open={open} onClose={() => setOpen(false)} current={title} /> : null}
    </View>
  );
}

function MenuPanel({ open, onClose, current }: { open: boolean; onClose: () => void; current: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (open) api.getPending().then((p) => setPending(p.length)).catch(() => setPending(0));
  }, [open]);

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };
  const pct = Math.round((me?.confidence ?? 0) * 100);
  const traits = me?.target ? describeType({ target: me.target, likedTags: me.likedTags }) : [];
  const trained = (me?.trainingCount ?? 0) % TRAINING_ROUND_SIZE || (me?.trainingCount ? TRAINING_ROUND_SIZE : 0);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Zamknij menu" />
      <ScrollView style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentContainerStyle={[styles.panelWrap, { paddingTop: insets.top + space.lg }]} pointerEvents="box-none">
        <View style={styles.panelInner}>
          <GlassCard style={styles.panel}>
            <Pressable accessibilityRole="button" accessibilityLabel="Zwiń menu" onPress={onClose} style={styles.panelHead}>
              <T style={styles.brand}>Nexo</T>
              <View style={styles.right}>
                <T style={styles.section}>Menu</T>
                <Icon name="chevron-up" size={16} color={colors.textMuted} />
              </View>
            </Pressable>
            <IconRow icon="card" title="Odkrywaj" subtitle="Osoby, które mają podobnie" active={current === 'Odkrywaj'} onPress={() => go('/discover')} />
            <IconRow icon="chat" title="Trening" subtitle={`Ucz Nexo swojego typu · ${trained}/${TRAINING_ROUND_SIZE}`} active={current === 'Trening'} onPress={() => go('/train')} />
            <IconRow icon="list" title="Oczekujące" subtitle="Do zatwierdzenia" badge={pending || undefined} active={current === 'Oczekujące'} onPress={() => go('/pending')} />
            <IconRow icon="star" title="Podobieństwo" subtitle="Wyniki z Waszych dopasowań" active={current === 'Podobieństwo'} onPress={() => go('/results')} />
          </GlassCard>

          <GlassCard style={{ gap: space.md, backgroundColor: 'rgba(40,14,24,0.92)' }}>
            <T variant="label">Twój typ · {pct}% poznany</T>
            <ProgressRow value={pct / 100} label="" />
            {traits.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {traits.map((t) => <Chip key={t} label={t} selected={false} small />)}
              </View>
            ) : (
              <T variant="small">Zrób trening, a Nexo opisze, kogo szukasz.</T>
            )}
          </GlassCard>

          <View style={{ gap: space.xs }}>
            <IconRow icon="shield" title="Granice i zgoda" subtitle="Zasady rozmowy" active={current === 'Granice i zgoda'} onPress={() => go('/menu/boundaries')} />
            <IconRow icon="settings" title="Ustawienia" subtitle="Konto i powiadomienia" active={current === 'Ustawienia'} onPress={() => go('/menu/settings')} />
          </View>
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg, minWidth: 236, maxWidth: 320, minHeight: MIN_TOUCH + 12,
    paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: 'rgba(122,58,82,0.5)', borderColor: 'rgba(255,214,228,0.22)',
  },
  brand: { fontFamily: font.black, fontSize: 22, letterSpacing: -0.4, color: colors.text },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  section: { fontFamily: font.semibold, fontSize: 16, color: colors.text, opacity: 0.88 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,2,5,0.82)' },
  panelWrap: { paddingHorizontal: space.lg, paddingBottom: space.xxl, alignItems: 'center' },
  panelInner: { width: '100%', maxWidth: 480, gap: space.lg },
  panel: { gap: space.xs, padding: space.md, backgroundColor: 'rgba(40,14,24,0.92)' },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: MIN_TOUCH + 12, paddingHorizontal: space.md },
});
