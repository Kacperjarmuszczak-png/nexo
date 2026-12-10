import { useState } from 'react';
import { View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { api, toNexoError } from '../lib/api';
import { useSession } from '../lib/session';
import { space } from '../theme/tokens';
import { t } from '../i18n';

/**
 * Tryb przerwy (10.12.2026): w Odkrywaj i Oczekujących zamiast propozycji krótka informacja i „Wracam”.
 * Rozmowy działają dalej; przerwę włącza się w Ustawieniach.
 */
export function BreakBanner({ onBack }: { onBack?: () => void }) {
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!me?.onBreak) return null;
  const back = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.setBreak(false);
      await refresh();
      onBack?.();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T style={{ fontSize: 17 }} accessibilityRole="header">{t('Masz przerwę ☕')}</T>
      <T variant="muted">{t('Nikt nowy Cię teraz nie widzi i Nexo nie dokłada propozycji. Rozmowy działają jak zwykle.')}</T>
      {error ? <T variant="small">{error}</T> : null}
      <View>
        <Button title={t('Wracam')} loading={busy} onPress={back} />
      </View>
    </GlassCard>
  );
}
