import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { usePalette } from '../theme/palette';

const BACKGROUND = require('../../assets/backgrounds/nexo-tlo.jpg');

/** Ekrany zakładania konta – tylko tam pokazujemy tło z logotypami. */
export function isAccountCreation(pathname: string): boolean {
  return pathname === '/' || pathname.startsWith('/auth') || pathname.startsWith('/onboarding');
}

/**
 * Tło aplikacji: ciemny bordowy gradient. Na ekranach zakładania konta (logo = true) dochodzi grafika
 * z logotypami nexo; bordowa grafika z logotypami nexo. Duże świecące logo na środku jest
 * przygaszone już w pliku (assets/backgrounds/nexo-tlo.jpg), a całość lekko przyciemniona,
 * żeby nie konkurowała z kartami i tekstem (kontrast tekstu ≥ 4,5:1).
 */
export function GlowBackground({ logo = false }: { logo?: boolean }) {
  const { width, height } = useWindowDimensions();
  const colors = usePalette();
  // „cover” liczone ręcznie (1080×1920): wypełnia ekran, nadmiar przycinamy po bokach/na dole równo.
  const scale = Math.max(width / 1080, height / 1920);
  const w = 1080 * scale;
  const h = 1920 * scale;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgBottom, colors.bgTop]} style={StyleSheet.absoluteFill} />
      {colors.topGlow ? <LinearGradient colors={[colors.topGlow, 'rgba(0,0,0,0)']} locations={[0, 0.45]} style={StyleSheet.absoluteFill} /> : null}
      {logo ? (
        <>
          <Image
            source={BACKGROUND}
            style={{ position: 'absolute', width: w, height: h, left: (width - w) / 2, top: (height - h) / 2 }}
            resizeMode="stretch"
            accessibilityIgnoresInvertColors
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgTop, opacity: 0.28 }]} />
        </>
      ) : null}
    </View>
  );
}
