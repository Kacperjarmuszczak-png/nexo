import { Pressable, View } from 'react-native';
import type { Card } from '../lib/api';
import { colors, font, radius, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { Portrait } from './Portrait';
import { T } from './Text';
import { t } from '../i18n';

// Do czego podobnie podchodzicie – najwyższy wymiar z „Dlaczego pasujecie” (dopełniacz, bez form zależnych od płci).
const WHAT = { tempo: 'zaufania', humor: 'dystansu do siebie', rozmowa: 'konfliktów', granice: 'bliskości' } as const;

export function secondChanceReason(card: Card): string {
  const keys = Object.keys(WHAT) as (keyof typeof WHAT)[];
  const top = [...keys].sort((a, b) => (card.breakdown?.[b] ?? 0) - (card.breakdown?.[a] ?? 0)).slice(0, 2);
  return t('Podobnie podchodzicie do {a} i {b}.', { a: t(WHAT[top[0]]), b: t(WHAT[top[1]]) });
}

/**
 * Druga szansa (10.12.2026): raz na 30 dni na górze Oczekujących jedna osoba, która kiedyś dostała „nie”,
 * choć macie bardzo wysokie dopasowanie. „Dam szansę” zdejmuje dawne „nie” i działa jak zwykłe „tak”.
 */
export function SecondChanceCard({ card, onOpen, onAnswer }: { card: Card; onOpen: () => void; onAnswer: (d: 'approve' | 'reject') => void }) {
  return (
    <GlassCard padded={false} style={{ padding: space.md, gap: space.md, borderWidth: 1, borderColor: colors.accent }}>
      <T style={{ fontFamily: font.bold, fontSize: 13, letterSpacing: 1.8, textTransform: 'uppercase', color: colors.accent }}>{t('Druga szansa')}</T>
      <Pressable
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
        accessibilityRole="button"
        accessibilityLabel={t('{who}, {score}% dopasowania. Zobacz profil', { who: `${card.name}, ${card.age}`, score: card.score })}
        onPress={onOpen}
      >
        <Portrait uri={card.photoUrl} hue={card.hue} seed={card.id} style={{ width: 58, height: 58, borderRadius: radius.md }} />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: font.bold, fontSize: 19 }}>{card.name}, {card.age}</T>
          <T variant="small" style={{ fontSize: 14, lineHeight: 19 }}>
            {t('Ta osoba dostała od Ciebie „nie”, ale macie {score}% dopasowania.', { score: card.score })} {secondChanceReason(card)}
          </T>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Pressable accessibilityRole="button" onPress={() => onAnswer('reject')} style={[btn, { backgroundColor: colors.glassStrong }]}>
          <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{t('Zostaw „nie”')}</T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onAnswer('approve')} style={[btn, { backgroundColor: colors.accent }]}>
          <T style={{ fontFamily: font.bold, fontSize: 15, color: '#fff' }}>{t('Dam szansę ♥')}</T>
        </Pressable>
      </View>
      <T variant="small">{t('Nexo pokazuje tak najwyżej jedną osobę w miesiącu.')}</T>
    </GlassCard>
  );
}

const btn = { flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: space.md };
