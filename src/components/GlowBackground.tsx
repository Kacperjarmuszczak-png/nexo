import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { usePalette } from '../theme/palette';

/**
 * Tło aplikacji: gładki gradient w kolorach motywu ekranu (+ opcjonalna poświata u góry i łuna `sky`, np. Z8 „Zachód nieba”).
 * Tło z małymi logotypami nexo usunięte 29.11.2026 na prośbę właściciela (jest w historii gita, commit 28afe57).
 */
export function GlowBackground() {
  const colors = usePalette();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgBottom, colors.bgTop]} style={StyleSheet.absoluteFill} />
      {colors.topGlow ? <LinearGradient colors={[colors.topGlow, 'rgba(0,0,0,0)']} locations={[0, 0.45]} style={StyleSheet.absoluteFill} /> : null}
      {colors.sky.length > 1 ? (
        <LinearGradient
          colors={colors.sky.map((s) => s.color) as unknown as [string, string, ...string[]]}
          locations={colors.sky.map((s) => s.at) as unknown as [number, number, ...number[]]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}
