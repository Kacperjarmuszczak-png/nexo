import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { T } from '../../components/Text';
import { ErrorText, Footer, Screen } from '../../components/ui';
import { api, toNexoError, type VerificationStatus } from '../../lib/api';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

/**
 * Weryfikacja zdjęcia (4.12.2026): selfie z gestem ✌️ trafia do moderatora, który porównuje je ze zdjęciem profilu.
 * Zatwierdzone = znaczek „Zweryfikowane zdjęcie” na karcie i w profilu. Selfie jest usuwane po decyzji; nie jest nigdzie pokazywane.
 */
export default function Verification() {
  const { me, refresh } = useSession();
  const [status, setStatus] = useState<VerificationStatus | null>(me?.verified ? 'approved' : null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    api.getVerification().then(setStatus).catch(() => undefined);
  }, []));

  const take = async () => {
    setError(null);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync().catch(() => ({ granted: true }));
      if (!perm.granted) {
        setError(t('Bez dostępu do aparatu nie zrobisz selfie – włącz go w ustawieniach telefonu.'));
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], cameraType: ImagePicker.CameraType.front, quality: 0.9, exif: false });
      if (!res.canceled) setSelfie(res.assets[0].uri);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const send = async () => {
    if (!selfie) return;
    setBusy(true);
    setError(null);
    try {
      setStatus(await api.submitVerification(selfie));
      setSelfie(null);
      void refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const noPhoto = !me?.photoUrl;
  const canSend = status !== 'approved' && status !== 'pending';

  return (
    <Screen
      header="Weryfikacja zdjęcia"
      footer={canSend ? (
        <>
          <ErrorText>{error}</ErrorText>
          {selfie
            ? <><Button title={t('Wyślij do weryfikacji')} onPress={send} loading={busy} /><Button title={t('Zrób jeszcze raz')} variant="ghost" onPress={take} /></>
            : <Button title={t('Zrób selfie')} onPress={take} disabled={noPhoto} />}
        </>
      ) : undefined}
    >
      <T variant="title" accessibilityRole="header">{t('Zweryfikuj zdjęcie.')}</T>
      <GlassCard style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="shield" color={status === 'approved' ? colors.success : colors.accent} />
          <T style={{ fontFamily: font.semibold, flex: 1 }}>
            {status === 'approved' ? t('Twoje zdjęcie jest zweryfikowane.')
              : status === 'pending' ? t('Selfie czeka na sprawdzenie. Zwykle trwa to do doby.')
              : status === 'rejected' ? t('Nie udało się potwierdzić zdjęcia. Spróbuj jeszcze raz – twarz dobrze widoczna, gest ✌️ przy twarzy.')
              : t('Pokaż innym, że to naprawdę Ty.')}
          </T>
        </View>
        <T variant="small">{t('Osoby ze zweryfikowanym zdjęciem mają na karcie znaczek „Zweryfikowane zdjęcie”. Zmiana zdjęcia profilu zdejmuje znaczek – wtedy wystarczy nowe selfie.')}</T>
      </GlassCard>

      {canSend ? (
        <GlassCard style={{ gap: space.sm }}>
          <T variant="label">{t('Jak to działa')}</T>
          <T>{t('1. Zrób selfie przednim aparatem, pokazując dwa palce (✌️) przy twarzy.')}</T>
          <T>{t('2. Moderator Nexo porówna je ze zdjęciem profilu.')}</T>
          <T>{t('3. Selfie usuwamy zaraz po decyzji. Nikt poza moderatorem go nie zobaczy.')}</T>
          {noPhoto ? <T style={{ color: colors.accent }}>{t('Najpierw dodaj zdjęcie profilu – selfie porównujemy właśnie z nim.')}</T> : null}
        </GlassCard>
      ) : null}

      {selfie ? (
        <Image source={{ uri: selfie }} accessibilityLabel={t('Twoje selfie')} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg }} resizeMode="cover" />
      ) : null}
      <Footer />
    </Screen>
  );
}
