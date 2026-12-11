import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { ErrorText, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { backOr } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

/** Tyle zdjęć mieści profil (to samo co PROFILE_PHOTOS na serwerze). */
const MAX_PHOTOS = 6;

/**
 * Twoje zdjęcia (11.12.2026): do 6 zdjęć na karcie – pierwsze jest główne (na liście czatów, w wyspie, do weryfikacji selfie),
 * kolejne przełącza się na karcie dotknięciem prawej / lewej strony. Dotknięcie zdjęcia: „Ustaw jako główne” albo „Usuń”.
 */
export default function Photos() {
  const { me, refresh } = useSession();
  const [photos, setPhotos] = useState<string[]>(() => me?.photos ?? (me?.photoUrl ? [me.photoUrl] : []));
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const gap = space.sm;
  const tileW = Math.floor((Math.min(width, 480) - space.lg * 2 - gap * 2) / 3);

  const run = async (job: () => Promise<string[]>) => {
    setBusy(true);
    setError(null);
    try {
      setPhotos(await job());
      setPicked(null);
      await refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.9, exif: false });
    if (!res.canceled) await run(() => api.addPhoto(res.assets[0].uri));
  };

  const tiles = [...photos.map((uri, i) => ({ uri, i })), ...(photos.length < MAX_PHOTOS ? [null] : [])];
  return (
    <Screen header="Twoje zdjęcia" footer={<><ErrorText>{error}</ErrorText><Button title={t('Gotowe')} variant="secondary" onPress={() => backOr('/me')} /></>}>
      <T variant="title" accessibilityRole="header">{t('Twoje zdjęcia.')}</T>
      <T variant="muted">{t('Dodaj do {n} zdjęć. Pierwsze jest główne – widać je na liście czatów i to z nim porównujemy selfie przy weryfikacji. Kolejne osoba przełącza na Twojej karcie dotknięciem.', { n: MAX_PHOTOS })}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {tiles.map((tile) =>
          tile ? (
            <Pressable
              key={tile.uri}
              onPress={() => setPicked(picked === tile.i ? null : tile.i)}
              accessibilityRole="button"
              accessibilityLabel={tile.i === 0 ? t('Zdjęcie główne. Opcje') : t('Zdjęcie {n}. Opcje', { n: tile.i + 1 })}
              style={{ width: tileW, height: Math.round(tileW * 4 / 3), borderRadius: radius.md, overflow: 'hidden', borderWidth: 2, borderColor: picked === tile.i ? colors.accent : 'transparent' }}
            >
              <Portrait uri={tile.uri} hue={330} style={{ flex: 1 }} />
              {tile.i === 0 ? (
                <View style={{ position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.55)' }}>
                  <T style={{ fontFamily: font.bold, fontSize: 11, color: '#fff' }}>{t('Główne')}</T>
                </View>
              ) : null}
            </Pressable>
          ) : (
            <Pressable
              key="add"
              onPress={add}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('Dodaj zdjęcie')}
              style={{ width: tileW, height: Math.round(tileW * 4 / 3), borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.textMuted, alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              <T style={{ fontSize: 30, lineHeight: 34 }}>+</T>
              <T variant="small">{busy ? t('Wysyłam…') : t('Dodaj')}</T>
            </Pressable>
          ),
        )}
      </View>
      {picked !== null ? (
        <GlassCard style={{ gap: space.sm }}>
          <T style={{ fontFamily: font.bold, fontSize: 16 }}>{picked === 0 ? t('Zdjęcie główne') : t('Zdjęcie {n}', { n: picked + 1 })}</T>
          {picked > 0 ? <Button title={t('Ustaw jako główne')} loading={busy} onPress={() => run(() => api.changePhoto(picked, 'main'))} /> : null}
          <Button title={t('Usuń zdjęcie')} variant="secondary" loading={busy} onPress={() => run(() => api.changePhoto(picked, 'remove'))} />
          {me?.verified ? <T variant="small">{t('Zmiana zdjęcia głównego zdejmuje znaczek „Zweryfikowane” – selfie potwierdzało poprzednie.')}</T> : null}
        </GlassCard>
      ) : null}
      <T variant="small">{t('Usuwamy ze zdjęć metadane, np. lokalizację. Widzą je tylko osoby, które Nexo Ci pokaże.')}</T>
    </Screen>
  );
}
