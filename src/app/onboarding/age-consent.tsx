import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Eyebrow, ProgressRow } from '../../components/bits';
import { Checkbox, ErrorText, Field, Row, Screen } from '../../components/ui';
import { ageVerification } from '../../lib/ageVerification';
import { api, toNexoError } from '../../lib/api';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, MIN_TOUCH, space } from '../../theme/tokens';
import { t } from '../../i18n';

const styles = StyleSheet.create({
  link: { color: colors.accent, textDecorationLine: 'underline', fontFamily: font.medium, fontSize: 15, paddingVertical: 12, minHeight: MIN_TOUCH },
});

/** Weryfikacja wieku (18–35) i zgody (osobno: regulamin, prywatność, wyraźna zgoda z art. 9 RODO). */
export default function AgeConsent() {
  const router = useRouter();
  const { refresh } = useSession();
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [special, setSpecial] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const birthdate = `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const ready = day && month && year.length === 4 && adult && terms && privacy && special;

  const submit = async () => {
    setError(null);
    const check = await ageVerification.verify({ birthdate, declaration: adult });
    if (!check.ok) {
      setError(
        check.reason === 'underage' ? t('Nexo jest tylko dla osób pełnoletnich (18+).')
          : check.reason === 'too_old' ? t('Nexo jest dla osób w wieku 18–35 lat.')
            : t('Sprawdź datę urodzenia.'),
      );
      return;
    }
    setBusy(true);
    try {
      await api.submitAgeAndConsents({ birthdate, specialCategory: special, ageDeclaration: adult });
      router.replace(routeFor(await refresh()));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={t('Zgody')} footer={<><ErrorText>{error}</ErrorText><Button title={t('Dalej')} onPress={submit} loading={busy} disabled={!ready} /></>}>
      <ProgressRow value={1 / 5} label={t('Krok 1 z 5')} />
      <Eyebrow>{t('Dla osób 18–35 lat')}</Eyebrow>
      <T variant="title" accessibilityRole="header">{t('Zanim zaczniemy.')}</T>
      <T variant="muted">{t('Data urodzenia służy wyłącznie do sprawdzenia wieku i dopasowania przedziału wieku. Innym pokazujemy tylko liczbę lat.')}</T>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label={t('Dzień')} value={day} onChangeText={(v) => setDay(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="DD" /></View>
        <View style={{ flex: 1 }}><Field label={t('Miesiąc')} value={month} onChangeText={(v) => setMonth(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="MM" /></View>
        <View style={{ flex: 1.4 }}><Field label={t('Rok')} value={year} onChangeText={(v) => setYear(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} placeholder={t('RRRR')} /></View>
      </Row>

      <GlassCard style={{ gap: space.md }}>
        <Checkbox checked={adult} onChange={setAdult} label={t('Oświadczam, że mam ukończone 18 lat')}>
          <T>{t('Oświadczam, że mam ukończone 18 lat.')}</T>
        </Checkbox>
        <Checkbox checked={terms} onChange={setTerms} label={t('Akceptuję regulamin')}>
          <T>{t('Akceptuję regulamin.')}</T>
        </Checkbox>
        <Checkbox checked={privacy} onChange={setPrivacy} label={t('Zapoznałam/em się z polityką prywatności')}>
          <T>{t('Zapoznałam/em się z polityką prywatności.')}</T>
        </Checkbox>
        <Row style={{ gap: space.lg, flexWrap: 'wrap' }}>
          <Link href="/legal/regulamin" style={styles.link}>{t('Czytaj regulamin')}</Link>
          <Link href="/legal/prywatnosc" style={styles.link}>{t('Czytaj politykę prywatności')}</Link>
        </Row>
      </GlassCard>

      <GlassCard style={{ gap: space.md, borderColor: colors.accent }}>
        <T variant="label" style={{ color: colors.accent }}>{t('Wyraźna zgoda · RODO art. 9')}</T>
        <T variant="muted">
          {t('Nexo zapyta, kim jesteś i kogo szukasz. To może ujawniać orientację seksualną. Dane są szyfrowane, nikomu ich nie pokazujemy i używamy tylko do dopasowania. Zgodę możesz wycofać w każdej chwili.')}
        </T>
        <Link href="/legal/zgoda" style={styles.link}>{t('Przeczytaj treść zgody')}</Link>
        <Checkbox checked={special} onChange={setSpecial} label={t('Wyrażam wyraźną zgodę na przetwarzanie danych o tym, kim jestem i kogo szukam')}>
          <T>{t('Wyrażam wyraźną zgodę na przetwarzanie danych o tym, kim jestem i kogo szukam, w celu dopasowania.')}</T>
        </Checkbox>
      </GlassCard>

    </Screen>
  );
}
