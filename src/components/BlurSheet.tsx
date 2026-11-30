import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

/** Wysokość płynnego przejścia między ostrym zdjęciem a rozmytą warstwą. */
export const BLUR_FADE = 140;

/**
 * Rozmyta, przyciemniona warstwa na zdjęciu (Odkrywaj – informacje, ekran osoby). Rozmycie narasta od zera
 * u góry warstwy, więc ostre zdjęcie przechodzi w rozmyte bez widocznej krawędzi.
 */
export function BlurSheet() {
  const FADE = BLUR_FADE;
  if (Platform.OS === 'web') {
    const mask = `linear-gradient(to bottom, transparent 0px, #000 ${FADE}px)`;
    const glass = {
      backdropFilter: 'blur(28px) saturate(115%)', WebkitBackdropFilter: 'blur(28px) saturate(115%)',
      maskImage: mask, WebkitMaskImage: mask, backgroundColor: 'rgba(0,0,0,0.5)',
    } as unknown as ViewStyle;
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, glass]} />;
  }
  // Telefon: kilka pasów o rosnącym rozmyciu daje to samo płynne przejście.
  const steps = [12, 28, 48, 70];
  const h = FADE / steps.length;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {steps.map((v, i) => (
        <BlurView key={v} intensity={v} tint="dark" style={{ position: 'absolute', left: 0, right: 0, top: i * h, height: h + 1 }} />
      ))}
      <BlurView intensity={85} tint="dark" style={{ position: 'absolute', left: 0, right: 0, top: FADE, bottom: 0 }} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.5)']} locations={[0, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: FADE }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: FADE, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
    </View>
  );
}

