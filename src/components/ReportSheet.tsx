import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from './Button';
import { GlassCard } from './GlassCard';
import { SheetModal } from './SheetModal';
import { T } from './Text';
import { Chip, ErrorText, Field } from './ui';
import { REPORT_REASONS } from '../content/copy';
import { toNexoError, type ReportReason } from '../lib/api';
import { space } from '../theme/tokens';
import { t } from '../i18n';

/**
 * Zgłoszenie osoby (wspólne dla rozmowy i profilu osoby – 12.12.2026, wcześniej tylko w rozmowie).
 * Zgłoszona osoba od razu traci możliwość korzystania z Nexo do decyzji moderatora; zgłaszający ją blokuje.
 * „Osoba niepełnoletnia” trafia w panelu na samą górę.
 */
export function ReportSheet({ visible, name, inChat, initialReason = 'obrazliwe_tresci', initialDetails = '', onSubmit, onClose }: {
  visible: boolean; name: string; inChat: boolean; initialReason?: ReportReason; initialDetails?: string;
  onSubmit: (reason: ReportReason, details: string) => Promise<void>; onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>(initialReason);
  const [details, setDetails] = useState(initialDetails);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setReason(initialReason);
    setDetails(initialDetails);
    setError(null);
  }, [visible, initialReason, initialDetails]);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(reason, details);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SheetModal visible={visible} onRequestClose={onClose} dim={0.85}>
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }}>
        <GlassCard style={{ gap: space.md }}>
          <T variant="heading">{t('Zgłoś: {name}', { name })}</T>
          <T variant="small">{inChat
            ? t('Zgłoszona osoba zostaje od razu zawieszona do czasu weryfikacji przez moderatora. Rozmowa zostanie zamknięta, a osoba zablokowana.')
            : t('Zgłoszona osoba zostaje od razu zawieszona do czasu weryfikacji przez moderatora i nie pokaże Ci się więcej.')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {REPORT_REASONS.map((r) => <Chip key={r.id} label={t(r.label)} selected={reason === r.id} onPress={() => setReason(r.id)} />)}
          </View>
          {reason === 'osoba_niepelnoletnia' ? <T variant="small">{t('Nexo jest tylko dla osób pełnoletnich. Moderator sprawdzi to konto w pierwszej kolejności.')}</T> : null}
          <Field label={t('Szczegóły (opcjonalnie)')} value={details} onChangeText={setDetails} multiline maxLength={1000} />
          <ErrorText>{error}</ErrorText>
          <Button title={t('Wyślij zgłoszenie')} variant="danger" loading={busy} onPress={send} />
          <Button title={t('Anuluj')} variant="ghost" onPress={onClose} />
        </GlassCard>
      </View>
    </SheetModal>
  );
}
