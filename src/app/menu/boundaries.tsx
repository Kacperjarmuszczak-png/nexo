import { Link, useFocusEffect, useRouter } from 'expo-router';
import { backOr } from '../../lib/nav';
import { useCallback, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { Button } from '../../components/Button';
import { ProgressRow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { ErrorText, Footer, Row, Screen, Stepper } from '../../components/ui';
import { GENDER_LABELS, SEEKING_LABELS } from '../../content/copy';
import { api, toNexoError, type Consent } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, space } from '../../theme/tokens';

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
  Alert.alert(title, message, [{ text: 'Anuluj', style: 'cancel' }, { text: 'Wycofaj', style: 'destructive', onPress: onOk }]);
}

/** Menu → Granice i zgoda. */
export default function Boundaries() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [consents, setConsents] = useState<Consent[]>([]);
  const [minAge, setMinAge] = useState(me?.minAge ?? 18);
  const [maxAge, setMaxAge] = useState(Math.min(me?.maxAge ?? 35, 35));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useFocusEffect(useCallback(() => { api.getConsents().then(setConsents).catch(() => undefined); }, []));

  const saveRange = async () => {
    setError(null);
    try {
      await api.updateAgeRange(minAge, maxAge);
      setSaved(true);
      await refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const withdraw = (kind: Consent['kind']) =>
    ask('Wycofać zgodę?', kind === 'special_category'
      ? 'Usuniemy zaszyfrowane dane o tym, kim jesteś i kogo szukasz, a dobieranie osób zostanie wstrzymane. Możesz je później podać ponownie.'
      : 'Bez tej zgody konto zostanie wstrzymane.', async () => {
      await api.withdrawConsent(kind);
      setConsents(await api.getConsents());
      await refresh();
    });

  return (
    <Screen header="Granice i zgoda" footer={<Button title="Wróć" variant="secondary" onPress={() => backOr('/me')} />}>
      <T variant="title" accessibilityRole="header">Twoje granice.</T>

      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Postęp poznawania Twojego typu</T>
        <ProgressRow value={me?.confidence ?? 0} label={`${Math.round((me?.confidence ?? 0) * 100)}%`} />
        <T variant="small">Na podstawie {me?.samples ?? 0} wyborów. Algorytm uczy się z Twojego quizu i decyzji w Odkrywaj oraz Oczekujących.</T>
      </GlassCard>

      <GlassCard style={{ gap: space.md }}>
        <T variant="label">Kogo szukam</T>
        <T>{me?.gender ? `Jestem: ${GENDER_LABELS[me.gender]}` : 'Brak danych'}</T>
        <T>{me?.seeking.length ? `Szukam: ${me.seeking.map((g) => SEEKING_LABELS[g].toLowerCase()).join(', ')}` : ''}</T>
        <Row>
          <Stepper label="Wiek od" value={minAge} min={18} max={maxAge} onChange={(v) => { setMinAge(v); setSaved(false); }} />
          <Stepper label="Wiek do" value={maxAge} min={minAge} max={35} onChange={(v) => { setMaxAge(v); setSaved(false); }} />
        </Row>
        <Button title={saved ? 'Zapisano ✓' : 'Zapisz przedział wieku'} variant="secondary" onPress={saveRange} />
        <Button title="Zmień płeć lub to, kogo szukasz" variant="ghost" onPress={() => router.push('/onboarding/profile')} />
      </GlassCard>

      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Zero tolerancji</T>
        <T variant="muted">Obelgi, nękanie, groźby, homofobia, transfobia i treści seksualne bez zgody od razu zawieszają konto do czasu weryfikacji przez moderatora. W każdej rozmowie możesz zgłosić lub zablokować osobę.</T>
        <T variant="muted">Zasady rozmowy (tempo, zdjęcia, wideo) ustalacie razem w każdej Iskrze. Zawsze obowiązują ostrożniejsze ustawienia.</T>
      </GlassCard>

      <T variant="label">Twoje zgody</T>
      {consents.map((c) => (
        <GlassCard key={c.kind} style={{ gap: space.xs }}>
          <T>{CONSENT_LABELS[c.kind]}</T>
          <T variant="small">Wersja {c.version} · od {new Date(c.grantedAt).toLocaleDateString('pl-PL')}</T>
          {c.kind !== 'age_declaration' ? <Button title="Wycofaj zgodę" variant="danger" onPress={() => withdraw(c.kind)} /> : null}
        </GlassCard>
      ))}
      <View style={{ flexDirection: 'row', gap: space.lg, flexWrap: 'wrap' }}>
        <Link href="/legal/regulamin" style={{ color: colors.accent }}>Regulamin</Link>
        <Link href="/legal/prywatnosc" style={{ color: colors.accent }}>Polityka prywatności</Link>
        <Link href="/legal/zgoda" style={{ color: colors.accent }}>Treść zgody art. 9</Link>
      </View>
      <ErrorText>{error}</ErrorText>
      <Footer />
    </Screen>
  );
}
