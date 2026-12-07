import { createElement } from 'react';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { radius } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { T } from './Text';
import { t } from '../i18n';

/** Czy adres pliku zgłoszenia to nagranie (po rozszerzeniu klucza w podpisanym adresie). */
export const isVideoUrl = (uri: string) => /\.(mp4|mov|webm)(&|$)/i.test(uri);

/**
 * Pobranie pliku zgłoszenia (7.12.2026, panel): podpisany adres z `&pobierz=1` – serwer odsyła go jako załącznik,
 * więc przeglądarka zapisuje plik (na iPhonie – do Plików / Pobranych) zamiast go otwierać. W demo plik jest
 * w pamięci karty (blob:/data:) – wtedy wystarczy atrybut `download`.
 */
export function downloadMedia(uri: string, name: string) {
  const url = uri.includes('/api/zgloszenie-zdjecie') ? `${uri}&pobierz=1` : uri;
  if (Platform.OS !== 'web') { Linking.openURL(url); return; }
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

/**
 * Podgląd zdjęcia albo nagrania ze zgłoszenia. Na webie nagranie odtwarza się na miejscu (<video>),
 * w aplikacji – dotknięcie otwiera plik.
 */
export function MediaThumb({ uri, video, width = 84, height = 112, onPress, label }: { uri: string; video: boolean; width?: number; height?: number; onPress?: () => void; label: string }) {
  const colors = usePalette();
  const box = { width, height, borderRadius: 12, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' as const, backgroundColor: '#000' };
  if (video && Platform.OS === 'web' && !onPress) {
    return createElement('video', { src: uri, controls: true, playsInline: true, preload: 'metadata', 'aria-label': label, style: { ...box, borderStyle: 'solid', objectFit: 'cover' } });
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress ?? (() => Linking.openURL(uri))}>
      {video ? (
        <View style={[box, { alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm }]}>
          <T style={{ fontSize: 28, color: '#fff' }}>▶</T>
          <T variant="small" style={{ fontSize: 11, color: '#fff' }}>{t('Nagranie')}</T>
        </View>
      ) : <Image source={{ uri }} style={box} />}
    </Pressable>
  );
}
