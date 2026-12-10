import { Pressable, ScrollView, View } from 'react-native';
import type { Card } from '../lib/api';
import { colors, font, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { PromptCards } from './PromptCards';
import { SimilarityMap } from './SimilarityMap';
import { RespectBadge } from './VerifiedBadge';
import { Icon } from './Icon';
import { T } from './Text';
import { Chip, ScoreBar } from './ui';
import { t } from '../i18n';

// Nazwy wymiarów od nowych pytań (4.12.2026): zaufanie, dystans do siebie, konflikty, bliskość (klucze w kodzie bez zmian).
const LABELS = { tempo: 'Zaufanie', humor: 'Dystans do siebie', rozmowa: 'Konflikty', granice: 'Bliskość' } as const;
const label = (k: keyof typeof LABELS) => t(LABELS[k]);

/**
 * Informacje o osobie pod zdjęciem w Odkrywaj (styl 1 „Szkło”): o mnie, dlaczego pasujecie, wspólne.
 * Pokazują się po dwóch przesunięciach palcem w górę; „Wróć do zdjęcia” albo przesunięcie w dół je chowa.
 */
export function CardInfo({ card, bottomSpace, onClose }: { card: Card; bottomSpace: number; onClose: () => void }) {
  const eyebrow = [card.city, card.age, t('{score}% dopasowania', { score: card.score })].filter(Boolean).join(' · ');
  const shared = [...(card.sharedTags ?? [])];
  const looks = card.looksMatched ?? [];
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: bottomSpace, gap: space.md }}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Wróć do zdjęcia')} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space.xs, paddingHorizontal: space.md }}>
        <Icon name="chevron-down" size={16} color={colors.textMuted} />
        <T variant="small">{t('Wróć do zdjęcia')}</T>
      </Pressable>
      <View style={{ gap: 2 }}>
        <T style={{ fontFamily: font.bold, fontSize: 13, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.accent }}>{eyebrow}</T>
        <T accessibilityRole="header" style={{ fontFamily: font.black, fontSize: 44, lineHeight: 58, marginVertical: -4, letterSpacing: -1.4, color: colors.text }}>{card.name}</T>
        {card.respectful ? <View style={{ marginTop: 6 }}><RespectBadge /></View> : null}
      </View>
      {card.bio ? (
        <GlassCard style={{ gap: space.xs }}>
          <T variant="small">{t('O mnie')}</T>
          <T style={{ fontSize: 16, lineHeight: 23 }}>{t(card.bio)}</T>
        </GlassCard>
      ) : null}
      <PromptCards prompts={card.prompts} />
      <SimilarityMap shape={card.shape} name={card.name} />
      <GlassCard style={{ gap: space.md }}>
        <T variant="small">{t('Dlaczego pasujecie')}</T>
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
          <ScoreBar key={k} label={label(k)} value={card.breakdown?.[k] ?? 0} />
        ))}
      </GlassCard>
      {shared.length || looks.length ? (
        <GlassCard style={{ gap: space.sm }}>
          <T variant="small">{t('Wspólne')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {shared.map((tag) => <Chip key={tag} label={t(tag)} selected small />)}
            {looks.map((tag) => <Chip key={`g-${tag}`} label={t(tag)} selected={false} small />)}
          </View>
          {looks.length ? <T variant="small">{t('Obramowane – pasuje do Twojego gustu.')}</T> : null}
        </GlassCard>
      ) : null}
    </ScrollView>
  );
}
