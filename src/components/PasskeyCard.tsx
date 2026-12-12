import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { ErrorText } from './ui';
import { api, toNexoError, type PasskeyInfo } from '../lib/api';
import { PasskeyCancelled, passkeySupported } from '../lib/passkey';
import { useSession } from '../lib/session';
import { colors, space } from '../theme/tokens';
import { getLang, t } from '../i18n';

// Data w języku aplikacji (dawniej język telefonu – po polsku w Nexo pokazywało się „12 dic 2026” na iPhonie po hiszpańsku).
const day = (iso: string) => new Date(iso).toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Ustawienia → „Klucz dostępu” (12.12.2026): logowanie Face ID / odciskiem palca / blokadą ekranu zamiast kodu konta.
 * Tylko w przeglądarce, która obsługuje klucze (na iPhonie i Androidzie – tak), poza demo.
 */
export function PasskeyCard() {
  const { refresh } = useSession();
  const [list, setList] = useState<PasskeyInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const load = useCallback(() => api.passkeys().then(setList, () => setList([])), []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!passkeySupported() || api.demo) return null;
  const add = async () => {
    setError(null);
    setAdded(false);
    setBusy(true);
    try {
      await api.addPasskey();
      setAdded(true);
      await load();
      void refresh();
    } catch (e) {
      if (!(e instanceof PasskeyCancelled)) setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setError(null);
    try {
      await api.removePasskey(id);
      await load();
      void refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">{t('Klucz dostępu')}</T>
      <T variant="small">{t('Logowanie Face ID, odciskiem palca albo blokadą ekranu – bez wpisywania kodu. Klucz zapisuje się w telefonie lub w menedżerze haseł, więc po wyczyszczeniu przeglądarki albo na nowym telefonie nadal wejdziesz na konto.')}</T>
      {list?.map((k) => (
        <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <T>{k.device ?? t('Klucz dostępu')}</T>
            <T variant="small" style={{ color: colors.textMuted }}>
              {k.lastUsedAt ? t('Dodany {date} · ostatnio użyty {last}', { date: day(k.createdAt), last: day(k.lastUsedAt) }) : t('Dodany {date}', { date: day(k.createdAt) })}
            </T>
          </View>
          <Button title={t('Usuń')} variant="ghost" onPress={() => void remove(k.id)} />
        </View>
      ))}
      {added ? <T variant="small" style={{ color: colors.success }}>{t('Gotowe – następnym razem dotknij „Wejdź kluczem dostępu” na ekranie logowania.')}</T> : null}
      <Button title={list?.length ? t('Dodaj kolejny klucz') : t('Dodaj klucz dostępu')} variant="secondary" loading={busy} onPress={add} />
      <ErrorText>{error}</ErrorText>
    </GlassCard>
  );
}
