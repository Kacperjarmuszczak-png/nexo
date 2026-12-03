import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { ErrorText, Row, Stepper } from './ui';
import { GENDER_LABELS, SEEKING_LABELS } from '../content/copy';
import { api, toNexoError } from '../lib/api';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';

/** „Kogo szukam”: płeć, kogo szukasz, przedział wieku (przeniesione z dawnego ekranu „Granice i zgoda” do „Twój gust”). */
export function SeekingCard() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [minAge, setMinAge] = useState(me?.minAge ?? 18);
  const [maxAge, setMaxAge] = useState(Math.min(me?.maxAge ?? 35, 35));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Przedział wieku zapisuje się sam chwilę po zmianie – opis „Twój typ” aktualizuje się od razu.
  useEffect(() => {
    if (!me || (minAge === me.minAge && maxAge === Math.min(me.maxAge, 35))) return undefined;
    const t = setTimeout(async () => {
      setError(null);
      try {
        await api.updateAgeRange(minAge, maxAge);
        setSaved(true);
        await refresh();
      } catch (e) {
        setError(toNexoError(e).message);
      }
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minAge, maxAge]);

  return (
    <GlassCard style={{ gap: space.md }}>
      <T variant="label">Kogo szukam</T>
      <T>{me?.gender ? `Jestem: ${GENDER_LABELS[me.gender]}` : 'Brak danych'}</T>
      {me?.seeking.length ? <T>{`Szukam: ${me.seeking.map((g) => SEEKING_LABELS[g].toLowerCase()).join(', ')}`}</T> : null}
      <Row>
        <Stepper label="Wiek od" value={minAge} min={18} max={maxAge} onChange={(v) => { setMinAge(v); setSaved(false); }} />
        <Stepper label="Wiek do" value={maxAge} min={minAge} max={35} onChange={(v) => { setMaxAge(v); setSaved(false); }} />
      </Row>
      {saved ? <T variant="small">Zapisano automatycznie ✓</T> : null}
      <Button title="Zmień płeć lub to, kogo szukasz" variant="ghost" onPress={() => router.push('/onboarding/profile')} />
      <ErrorText>{error}</ErrorText>
    </GlassCard>
  );
}
