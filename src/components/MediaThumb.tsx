import { createElement } from 'react';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { radius } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { T } from './Text';
import { t } from '../i18n';

/** Czy adres pliku zgłoszenia to nagranie (po rozszerzeniu klucza w podpisanym adresie). */
export const isVideoUrl = (uri: string) => /\.(mp4|mov|webm)(&|$)/i.test(uri);

/**
 * Podgląd zdjęcia albo nagrania ze zgłoszenia. Na webie nagranie odtwarza się na miejscu (<video>),
 * w aplikacji – dotknięcie otwiera plik.
 */
export function MediaThumb({ uri, video, width = 84, height = 112, onPress, label }: { uri: string; video: boolean; width?: number; height?: number; onPress?: () => void; label: string }) {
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
