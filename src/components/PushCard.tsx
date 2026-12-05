import { useEffect, useState } from 'react';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { ErrorText } from './ui';
import { api, toNexoError } from '../lib/api';
import { disablePush, enablePush, pushEnabled, pushSupport, type PushPlace } from '../lib/webPush';
import { usePalette } from '../theme/palette';
import { space } from '../theme/tokens';

const ABOUT: Record<PushPlace, string> = {
  tester: 'Dostaniesz powiadomienie, gdy zespół Nexo napisze na czacie testerów.',
  admin: 'Na tym telefonie: wiadomości testerów, nowe zapisy, zgłoszenia błędów, zgłoszone osoby i selfie do weryfikacji.',
};

const SAVE = {
  tester: (sub: PushSubscriptionJSON | null, endpoint?: string) => api.testerPush(sub, endpoint),
  admin: (sub: PushSubscriptionJSON | null, endpoint?: string) => api.admin.push(sub, endpoint),
};

/** „Powiadomienia na telefon” (Web Push, 5.12.2026) – w czacie testerów (/testy) i w panelu (/admin). Tylko po polsku jak te ekrany. */
export function PushCard({ place }: { place: PushPlace }) {
  const p = usePalette();
  const save = SAVE[place];
  const support = pushSupport();
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (support !== 'ok') return;
    // klucz pobrany wcześniej, żeby dotknięcie „Włącz” od razu pytało o zgodę (Safari wymaga tego w samym dotknięciu)
    api.pushKey().then(setKey, () => setKey(null));
    pushEnabled(place, save).then(setOn, () => undefined);
  }, [place, save, support]);

  if (support === 'unsupported' || key === null) return null;
  const toggle = async () => {
    setError(null);
    setBusy(true);
    try {
      if (on) {
        await disablePush(place, save);
        setOn(false);
      } else if (key) {
        const err = await enablePush(place, key, save);
        if (err) setError(err);
        else setOn(true);
      }
    } catch (e) {
      setError(e instanceof Error && /NEXO_/.test(e.message) ? toNexoError(e).message : 'Nie udało się włączyć powiadomień na tym urządzeniu.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Powiadomienia na telefon</T>
      <T variant="small">{ABOUT[place]}</T>
      {support === 'ios-install' ? (
        <T variant="small">{`Na iPhonie powiadomienia działają ze strony dodanej do ekranu początkowego: w Safari dotknij „Udostępnij” → „Do ekranu początkowego”, otwórz ikonę ${place === 'tester' ? '„Nexo Testy”' : '„Nexo Panel”'} i włącz je tutaj.`}</T>
      ) : (
        <>
          {on ? <T variant="small" style={{ color: p.success }}>Włączone na tym urządzeniu.</T> : null}
          <Button title={on ? 'Wyłącz powiadomienia' : 'Włącz powiadomienia'} variant={on ? 'ghost' : 'secondary'} loading={busy} disabled={key === undefined} onPress={toggle} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </GlassCard>
  );
}
