import { Icon } from '../Icon';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { SheetModal } from '../SheetModal';
import { Button } from '../Button';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { colors, font, radius, space } from '../../theme/tokens';
import { GOODBYE_LEN, GOODBYES } from '../../../shared/goodbye';
import { t } from '../../i18n';

/**
 * „Zakończ z szacunkiem” (10.12.2026): zamiast znikać bez słowa – wybór życzliwego pożegnania (albo własne)
 * i rozmowa zamyka się u obu osób. Nic nie wysyła się bez „Zakończ rozmowę”.
 */
export function GoodbyeSheet({ visible, name, onSend, onClose }: {
  visible: boolean; name: string; onSend: (g: { preset?: number; text?: string }) => Promise<void>; onClose: () => void;
}) {
  const [pick, setPick] = useState<number | 'own'>(0);
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) { setPick(0); setOwn(''); setError(null); }
  }, [visible]);

  const send = async () => {
    if (pick === 'own' && !own.trim()) {
      setError(t('Napisz kilka słów albo wybierz gotowe pożegnanie.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSend({ text: pick === 'own' ? own.trim() : t(GOODBYES[pick]) });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const option = (key: number | 'own', body: React.ReactNode) => {
    const on = pick === key;
    return (
      <Pressable key={String(key)} onPress={() => setPick(key)} accessibilityRole="radio" accessibilityState={{ checked: on }}
        style={{ borderRadius: radius.md, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.glassStrong : colors.glass, padding: space.md }}>
        {body}
      </Pressable>
    );
  };

  return (
    <SheetModal visible={visible} onRequestClose={onClose} dim={0.75}>
      <Pressable style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }} onPress={onClose}>
        <Pressable onPress={() => undefined}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="label">{t('Zakończ z szacunkiem')}</T>
            <T style={{ fontFamily: font.bold, fontSize: 22, lineHeight: 28 }}>{t('Pożegnaj się zamiast znikać')}</T>
            <T variant="small">{t('{name} dostanie to pożegnanie, a rozmowa zamknie się u Was obojga. Tego nie da się cofnąć.', { name })}</T>
            {GOODBYES.map((g, i) => option(i, <T style={{ fontSize: 15, lineHeight: 21 }}>{t(g)}</T>))}
            {option('own', (
              <View style={{ gap: space.xs }}>
                <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{t('Własnymi słowami')}</T>
                {pick === 'own' ? (
                  <TextInput value={own} onChangeText={setOwn} multiline maxLength={GOODBYE_LEN} autoFocus placeholder={t('Krótko i życzliwie…')} placeholderTextColor={colors.textMuted}
                    accessibilityLabel={t('Własne pożegnanie')}
                    style={{ minHeight: 64, color: colors.text, fontFamily: font.regular, fontSize: 15, textAlignVertical: 'top' }} />
                ) : null}
              </View>
            ))}
            {error ? <T style={{ color: colors.danger }}>{error}</T> : null}
            <Button title={t('Zakończ rozmowę')} loading={busy} onPress={send} />
            <Button title={t('Anuluj')} variant="ghost" onPress={onClose} />
          </GlassCard>
        </Pressable>
      </Pressable>
    </SheetModal>
  );
}

/** Zamiast pola wiadomości w zakończonej rozmowie. */
export function EndedCard({ byMe, name, onHide }: { byMe: boolean; name: string; onHide: () => void }) {
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T style={{ fontFamily: font.semibold }}>{byMe ? t('Rozmowa zakończona z szacunkiem.') : t('Rozmowa z {name} została zakończona – życzliwie, bez znikania.', { name })}</T>
      <T variant="small">{byMe ? t('Dziękujemy za pożegnanie zamiast znikania – dzięki temu Nexo jest miłym miejscem.') : t('Szkoda, ale dobrze wiedzieć. Nexo szuka dalej – zajrzyj do Odkrywaj.')}</T>
      <Button title={t('Usuń z listy czatów')} variant="secondary" onPress={onHide} />
    </GlassCard>
  );
}

/** Wiadomość-pożegnanie w rozmowie: podpis nad dymkiem i spokojniejsza ramka, bez reakcji. */
export function GoodbyeBubble({ body, mine }: { body: string; mine: boolean }) {
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start' }}>
        <Icon name="hand" size={14} color={colors.textMuted} />
        <T variant="small" style={{ fontSize: 13 }}>{t('Pożegnanie')}</T>
      </View>
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accent, backgroundColor: colors.glass, paddingHorizontal: space.lg, paddingVertical: space.md }}>
        <T style={{ fontSize: 15, lineHeight: 21 }}>{body}</T>
      </View>
    </View>
  );
}
