import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Zdjęcie osoby albo abstrakcyjny portret zastępczy (dla profili przykładowych i kont bez zdjęcia).
 * Nie generujemy realistycznych twarzy – profile treningowe są fikcyjne.
 */
export function Portrait({ uri, hue, style }: { uri: string | null; hue: number; style?: StyleProp<ViewStyle> }) {
  if (uri) {
    return (
      <View style={[styles.wrap, style]}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
    );
  }
  const c1 = `hsl(${hue}, 55%, 38%)`;
  const c2 = `hsl(${(hue + 40) % 360}, 65%, 62%)`;
  const skin = `hsl(${(hue + 20) % 360}, 35%, 72%)`;
  return (
    <View style={[styles.wrap, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 100 130" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={`bg${hue}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c1} />
            <Stop offset="1" stopColor={c2} />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="130" fill={`url(#bg${hue})`} />
        <Circle cx="78" cy="22" r="18" fill="#fff" opacity="0.12" />
        <Circle cx="50" cy="56" r="20" fill={skin} opacity="0.9" />
        <Path d="M12 130 C14 98 30 84 50 84 C70 84 86 98 88 130 Z" fill={skin} opacity="0.75" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { overflow: 'hidden', backgroundColor: '#2a0f1a' } });
