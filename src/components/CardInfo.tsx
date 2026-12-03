import { Pressable, ScrollView, View } from 'react-native';
import type { Card } from '../lib/api';
import { colors, font, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { Icon } from './Icon';
import { T } from './Text';
import { Chip, ScoreBar } from './ui';

const LABELS = { tempo: 'Tempo', humor: 'Humor', rozmowa: 'Rozmowa', granice: 'Granice' } as const;

/**
 * Informacje o osobie pod zdjęciem w Odkrywaj (styl 1 „Szkło”): o mnie, dlaczego pasujecie, wspólne.
 * Pokazują się po dwóch przesunięciach palcem w górę; „Wróć do zdjęcia” albo przesunięcie w dół je chowa.
 */
export function CardInfo({ card, bottomSpace, onClose }: { card: Card; bottomSpace: number; onClose: () => void }) {
  const eyebrow = [card.city, card.age, `${card.score}% Química`].filter(Boolean).join(' · ');
  const shared = [...(card.sharedTags ?? [])];
  const looks = card.looksMatched ?? [];
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: bottomSpace, gap: space.md }}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Wróć do zdjęcia" style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space.xs, paddingHorizontal: space.md }}>
        <Icon name="chevron-down" size={16} color={colors.textMuted} />
        <T variant="small">Wróć do zdjęcia</T>
      </Pressable>
      <View style={{ gap: 2 }}>
        <T style={{ fontFamily: font.bold, fontSize: 13, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.accent }}>{eyebrow}</T>
        <T accessibilityRole="header" style={{ fontFamily: font.black, fontSize: 44, lineHeight: 50, letterSpacing: -1.4, color: colors.text }}>{card.name}</T>
      </View>
      {card.bio ? (
        <GlassCard style={{ gap: space.xs }}>
          <T variant="small">O mnie</T>
          <T style={{ fontSize: 16, lineHeight: 23 }}>{card.bio}</T>
        </GlassCard>
      ) : null}
      <GlassCard style={{ gap: space.md }}>
        <T variant="small">Dlaczego pasujecie</T>
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
          <ScoreBar key={k} label={LABELS[k]} value={card.breakdown?.[k] ?? 0} />
        ))}
      </GlassCard>
      {shared.length || looks.length ? (
        <GlassCard style={{ gap: space.sm }}>
          <T variant="small">Wspólne</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {shared.map((t) => <Chip key={t} label={t} selected small />)}
            {looks.map((t) => <Chip key={`g-${t}`} label={t} selected={false} small />)}
          </View>
          {looks.length ? <T variant="small">Obramowane – pasuje do Twojego gustu.</T> : null}
        </GlassCard>
      ) : null}
    </ScrollView>
  );
}
