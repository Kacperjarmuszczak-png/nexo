import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { api, type Consent } from '../lib/api';
import { useSession } from '../lib/session';
import { colors, space } from '../theme/tokens';
import { getLang, t } from '../i18n';

const CONSENT_LABELS: Record<Consent['kind'], string> = {
  terms: 'Regulamin',
  privacy: 'Polityka prywatności',
  special_category: 'Dane o tym, kim jestem i kogo szukam (art. 9 RODO)',
  age_declaration: 'Oświadczenie o pełnoletności',
  push: 'Powiadomienia',
};

function ask(title: string, message: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: t('Anuluj'), style: 'cancel' }, { text: t('Wycofaj'), style: 'destructive', onPress: onOk }]);
}

/** Zasady i zgody (RODO: wycofanie zgody w każdej chwili) – w Ustawieniach, po usunięciu ekranu „Granice i zgoda”. */
export function ConsentsSection() {
  const { refresh } = useSession();
  const [consents, setConsents] = useState<Consent[]>([]);
  useFocusEffect(useCallback(() => { api.getConsents().then(setConsents).catch(() => undefined); }, []));

  const withdraw = (kind: Consent['kind']) =>
    ask(t('Wycofać zgodę?'), kind === 'special_category'
      ? t('Usuniemy zaszyfrowane dane o tym, kim jesteś i kogo szukasz, a dobieranie osób zostanie wstrzymane. Możesz je później podać ponownie.')
      : t('Bez tej zgody konto zostanie wstrzymane.'), async () => {
      await api.withdrawConsent(kind);
      setConsents(await api.getConsents());
      await refresh();
    });

  return (
    <>
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">{t('Zero tolerancji')}</T>
        <T variant="muted">{t('Obelgi, nękanie, groźby, homofobia, transfobia i treści seksualne bez zgody od razu zawieszają konto do czasu weryfikacji przez moderatora. W każdej rozmowie możesz zgłosić lub zablokować osobę.')}</T>
      </GlassCard>
      <T variant="label">{t('Twoje zgody')}</T>
      {consents.map((c) => (
        <GlassCard key={c.kind} style={{ gap: space.xs }}>
          <T>{t(CONSENT_LABELS[c.kind])}</T>
          <T variant="small">{t('Wersja {v} · od {date}', { v: c.version, date: new Date(c.grantedAt).toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'pl-PL') })}</T>
          {c.kind !== 'age_declaration' ? <Button title={t('Wycofaj zgodę')} variant="danger" onPress={() => withdraw(c.kind)} /> : null}
        </GlassCard>
      ))}
      <View style={{ flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' }}>
        <Link href="/legal/regulamin" style={{ color: colors.accent }}>{t('Regulamin')}</Link>
        <Link href="/legal/prywatnosc" style={{ color: colors.accent }}>{t('Polityka prywatności')}</Link>
        <Link href="/legal/zgoda" style={{ color: colors.accent }}>{t('Treść zgody art. 9')}</Link>
      </View>
    </>
  );
}
