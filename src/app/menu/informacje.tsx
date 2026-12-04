import { View } from 'react-native';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { T } from '../../components/Text';
import { Footer, Screen } from '../../components/ui';
import { colors, font, space } from '../../theme/tokens';
import { t } from '../../i18n';

/** Punkt z ikoną. */
function Point({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 16, lineHeight: 23 }}>•</T>
      <T style={{ flex: 1, fontSize: 16, lineHeight: 23 }}>{text}</T>
    </View>
  );
}

/**
 * Ty → Informacje (4.12.2026): jak Nexo dokłada osoby do „Oczekujących” (reguła z `topUp` w server/app.ts).
 * Ten sam komunikat jest na stronie /o-nexo przy przyciskach zapisu.
 */
export default function Info() {
  return (
    <Screen header="Informacje">
      <GlassCard style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="list" size={24} color={colors.accent} />
          <T style={{ fontFamily: font.bold, fontSize: 19 }}>{t('Jak działają Oczekujące')}</T>
        </View>
        <Point text={t('Po założeniu konta pierwsza propozycja pojawia się od razu, druga po godzinie, a potem nowa osoba mniej więcej co 10 minut.')} />
        <Point text={t('W Oczekujących czeka naraz najwyżej 10 osób.')} />
        <Point text={t('Każda odpowiedź „tak” albo „nie” zwalnia miejsce – wtedy Nexo proponuje kolejne osoby.')} />
        <Point text={t('Brak reakcji Nexo traktuje jak brak zainteresowania poznaniem kogoś. Gdy 10 osób czeka bez odpowiedzi, Nexo nie proponuje nowych.')} />
        <Point text={t('Nie ma limitu dziennego: kto odpowiada na bieżąco, w ciągu dnia dostanie więcej niż 10 propozycji.')} />
      </GlassCard>
      <GlassCard style={{ gap: space.sm }}>
        <T style={{ fontFamily: font.bold, fontSize: 17 }}>{t('Dlaczego tak?')}</T>
        <T style={{ fontSize: 16, lineHeight: 23 }}>{t('Żeby nikt nie czekał na odzew od osób, które nie korzystają z aplikacji. Propozycje dostają osoby, które naprawdę odpowiadają.')}</T>
      </GlassCard>
      <Footer />
    </Screen>
  );
}
