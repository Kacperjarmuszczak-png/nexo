import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colors } from '../theme/tokens';

const BACKGROUND = require('../../assets/backgrounds/nexo-tlo.jpg');

/**
 * Tło całej aplikacji: bordowa grafika z logotypami nexo. Duże świecące logo na środku jest
 * przygaszone już w pliku (assets/backgrounds/nexo-tlo.jpg), a całość lekko przyciemniona,
 * żeby nie konkurowała z kartami i tekstem (kontrast tekstu ≥ 4,5:1).
 */
export function GlowBackground() {
  const { width, height } = useWindowDimensions();
  // „cover” liczone ręcznie (1080×1920): wypełnia ekran, nadmiar przycinamy po bokach/na dole równo.
  const scale = Math.max(width / 1080, height / 1920);
  const w = 1080 * scale;
  const h = 1920 * scale;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgBottom, colors.bgTop]} style={StyleSheet.absoluteFill} />
      <Image
        source={BACKGROUND}
        style={{ position: 'absolute', width: w, height: h, left: (width - w) / 2, top: (height - h) / 2 }}
        resizeMode="stretch"
        accessibilityIgnoresInvertColors
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgTop, opacity: 0.28 }]} />
    </View>
  );
}
