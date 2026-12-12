import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { ErrorText, ToggleRow } from './ui';
import { api, toNexoError } from '../lib/api';
import { androidInBrowser, disablePush, enablePush, pushEnabled, pushSupport, registration, waitForPush } from '../lib/webPush';
import { space } from '../theme/tokens';
import { t } from '../i18n';

const save = (sub: PushSubscriptionJSON | null, endpoint?: string) => api.webPush(sub, endpoint);

/**
 * Powiadomienia konta randkowego w wersji webowej (12.12.2026): nowe dopasowania, wiadomości, propozycje, randki.
 * Te same teksty, które aplikacja natywna dostaje przez Expo – serwer wysyła je też przez Web Push (`notifyUsers`).
 * Na iPhonie tylko ze strony dodanej do ekranu początkowego (iOS 16.4+) – wtedy karta to podpowiada.
 */
export function WebPushCard() {
  const support = pushSupport();
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => {
    if (support !== 'ok') return;
    void registration().catch(() => undefined);
    // klucz wcześniej – Safari pyta o zgodę tylko w samym dotknięciu
    api.pushKey().then(setKey, () => setKey(null));
    pushEnabled('user', save).then(setOn, () => undefined);
  }, [support]);

  const toggle = async (next: boolean) => {
    setError(null);
    setTestMsg(null);
    setBusy(true);
    try {
      if (!next) {
        await disablePush('user', save);
        setOn(false);
      } else if (key) {
        const err = await enablePush('user', key, save);
        if (err) setError(t(err));
        else setOn(true);
      }
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setError(null);
    setTestMsg(null);
    const arrived = waitForPush();
    try {
      const r = await api.webPushTest();
      if (!r.sent) {
        setTestMsg(t('Nie ma zapisanego urządzenia – wyłącz i włącz powiadomienia jeszcze raz.'));
        return;
      }
      setTestMsg(t('Wysłane – powiadomienie powinno pojawić się za chwilę.'));
      const got = await arrived;
      if (!got) setTestMsg(t('Wysłane, ale nie dotarło do tego telefonu. Sprawdź, czy przeglądarka może wysyłać powiadomienia i czy telefon jej nie usypia (oszczędzanie baterii).'));
      else if (!got.shown) setTestMsg(t('Dotarło do telefonu, ale przeglądarka nie pozwoliła go pokazać. Sprawdź powiadomienia przeglądarki w ustawieniach telefonu.'));
      else setTestMsg(t('Dotarło do telefonu ✓'));
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const about = t('Nowe dopasowania, wiadomości i propozycje (najwyżej co kilka godzin). Bez reklam.');
  return (
    <GlassCard style={{ gap: space.sm }}>
      {support === 'ok' ? (
        <ToggleRow label={t('Powiadomienia')} description={about} value={on} disabled={busy || !key} onChange={(v) => void toggle(v)} />
      ) : (
        <View style={{ gap: 2 }}>
          <T>{t('Powiadomienia')}</T>
          <T variant="small">{about}</T>
        </View>
      )}
      {support === 'ios-install' ? (
        <T variant="small">{t('Na iPhonie powiadomienia działają ze strony dodanej do ekranu początkowego: w Safari dotknij „Udostępnij” → „Do ekranu początkowego”, otwórz ikonę Nexo i włącz je tutaj.')}</T>
      ) : null}
      {support === 'unsupported' ? <T variant="small">{t('Ta przeglądarka nie obsługuje powiadomień. Spróbuj w Chrome albo Safari.')}</T> : null}
      {support === 'ok' && androidInBrowser() && !on ? (
        <T variant="small">{t('Android: ikona jak aplikacja – w Chrome menu ⋮ → „Dodaj do ekranu głównego”.')}</T>
      ) : null}
      {on ? <Button title={t('Wyślij próbne powiadomienie')} variant="secondary" onPress={test} /> : null}
      {testMsg ? <T variant="small">{testMsg}</T> : null}
      <ErrorText>{error}</ErrorText>
    </GlassCard>
  );
}
