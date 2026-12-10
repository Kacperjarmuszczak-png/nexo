import { View } from 'react-native';
import type { Me } from '../lib/api';
import { typeShift } from '../lib/matching';
import { colors, font, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { t } from '../i18n';

/**
 * „Twój typ się zmienia” (10.12.2026, zakładka „Ty”): obecny typ obok zapisu z wcześniejszego miesiąca –
 * o ile Nexo zna go lepiej, w którą stronę idą wybory i nowe zainteresowania. Bez zapisu z poprzedniego miesiąca – nic.
 */
export function TypeChangeCard({ me }: { me: Me }) {
  if (!me.typePrev) return null;
  const shift = typeShift(me.typePrev, { target: me.target ?? null, likedTags: me.likedTags ?? [], confidence: me.confidence });
  if (!shift) return null;
  const [y, m] = me.typePrev.month.split('-');
  const gain = Math.round((shift.to - shift.from) * 100);
  const calm = !shift.lines.length && !shift.newTags.length;
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">{t('Twój typ się zmienia')}</T>
      <T variant="small">{t('Porównanie z {month}', { month: `${m}.${y}` })}</T>
      {gain > 0 ? (
        <T style={{ fontSize: 16, lineHeight: 22 }}>
          {t('Nexo zna Twój typ lepiej o')} <T style={{ fontFamily: font.bold, fontSize: 16, color: colors.accent }}>{t('{n} pkt', { n: gain })}</T> ({Math.round(shift.from * 100)}% → {Math.round(shift.to * 100)}%).
        </T>
      ) : null}
      {shift.lines.map((line) => (
        <View key={line} style={{ flexDirection: 'row', gap: 8 }}>
          <T style={{ color: colors.accent, fontSize: 16, lineHeight: 22 }}>↗</T>
          <T style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>{t(line)}</T>
        </View>
      ))}
      {shift.newTags.length ? <T style={{ fontSize: 15, lineHeight: 21 }}>{t('Nowe w Twoim typie: {tags}.', { tags: shift.newTags.map((x) => t(x)).join(', ') })}</T> : null}
      {calm ? <T style={{ fontSize: 16, lineHeight: 22 }}>{t('Twój typ jest stabilny – wybierasz podobnie jak wcześniej.')}</T> : null}
    </GlassCard>
  );
}
