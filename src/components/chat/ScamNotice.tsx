import { Icon } from '../Icon';
import { Pressable, View } from 'react-native';
import { T } from '../Text';
import { colors, font, radius, space } from '../../theme/tokens';
import type { ScamWarning } from '../../lib/api';
import { t } from '../../i18n';

export const SCAM_TEXTS: Record<ScamWarning, string> = {
  account: 'Ta wiadomość zawiera numer konta, karty albo prośbę o dane do płatności. Nie podawaj kodów, haseł ani danych karty i nie wysyłaj pieniędzy osobie poznanej w sieci.',
  money: 'Ta wiadomość mówi o pieniądzach. Oszuści często proszą o pożyczkę, BLIK, przelew albo „inwestycję”. Nie wysyłaj pieniędzy osobie, której nie znasz osobiście.',
  link: 'Ta wiadomość zawiera link. Otwieraj go tylko, jeśli ufasz tej osobie, i nigdy nie loguj się ani nie płać na stronie z linku.',
};

/** Ostrzeżenie pod wiadomością (8.12.2026) – widzi je tylko odbiorca; „Zgłoś” otwiera zgłoszenie osoby. */
export function ScamNotice({ kind, onReport }: { kind: ScamWarning; onReport: () => void }) {
  return (
    <View accessibilityRole="alert" style={{ alignSelf: 'flex-start', maxWidth: '88%', flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: 'rgba(255,193,94,0.14)', borderWidth: 1, borderColor: 'rgba(255,193,94,0.55)', marginTop: -4 }}>
      <View style={{ paddingTop: 1 }}><Icon name="alert" size={18} color={colors.sun} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <T style={{ fontSize: 13, lineHeight: 18, color: colors.text }}>{t(SCAM_TEXTS[kind])}</T>
        <Pressable onPress={onReport} accessibilityRole="button" hitSlop={8}>
          <T style={{ fontSize: 13, lineHeight: 18, color: colors.sun, fontFamily: font.semibold }}>{t('Coś tu nie gra? Zgłoś')}</T>
        </Pressable>
      </View>
    </View>
  );
}
