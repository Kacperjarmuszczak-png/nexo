import { Pressable, View } from 'react-native';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { colors, font, radius } from '../../theme/tokens';
import type { Reaction } from '../../lib/api';
import { t } from '../../i18n';

/** Reakcje na wiadomości (8.12.2026) – te same co na serwerze (REACTIONS w server/app.ts). */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

/** Pigułki z reakcjami pod dymkiem; dotknięcie własnej ją zdejmuje. */
export function ReactionPills({ list, mine, onToggle }: { list?: Reaction[]; mine: boolean; onToggle: (emoji: string) => void }) {
  if (!list?.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: -8, marginHorizontal: 8 }}>
      {list.map((r) => (
        <Pressable key={r.emoji} onPress={() => onToggle(r.emoji)} accessibilityRole="button"
          accessibilityLabel={r.mine ? t('Twoja reakcja {emoji} – dotknij, aby usunąć', { emoji: r.emoji }) : t('Reakcja {emoji}', { emoji: r.emoji })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.glassSolid, borderWidth: 1, borderColor: r.mine ? colors.accent : colors.glassBorder }}>
          <T style={{ fontSize: 14, lineHeight: 18 }}>{r.emoji}</T>
          {r.count > 1 ? <T style={{ fontSize: 12, lineHeight: 16, fontFamily: font.semibold }}>{r.count}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Wybór reakcji – pasek nad / pod dotkniętą wiadomością. */
export function ReactionPicker({ mine, current, onPick, onClose }: { mine: boolean; current?: string; onPick: (emoji: string) => void; onClose: () => void }) {
  return (
    <GlassCard padded={false} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 4, borderRadius: radius.pill }}>
      {REACTIONS.map((e) => (
        <Pressable key={e} onPress={() => onPick(e)} accessibilityRole="button" accessibilityLabel={t('Zareaguj: {emoji}', { emoji: e })}
          style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e ? 'rgba(255,125,176,0.3)' : pressed ? colors.glassStrong : 'transparent', transform: [{ scale: pressed ? 1.25 : 1 }] })}>
          <T style={{ fontSize: 24, lineHeight: 30 }}>{e}</T>
        </Pressable>
      ))}
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Zamknij')} style={{ width: 32, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ color: colors.textMuted, fontSize: 18 }}>✕</T>
      </Pressable>
    </GlassCard>
  );
}
