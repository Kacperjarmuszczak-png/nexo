import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Zdjęcie osoby albo spokojne tło zastępcze (profile przykładowe i konta bez zdjęcia).
 * Nie generujemy twarzy – profile treningowe są fikcyjne.
 */
export function Portrait({ uri, hue, style }: { uri: string | null; hue: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.wrap, style]} accessibilityIgnoresInvertColors>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <LinearGradient
          colors={[`hsl(${hue}, 6%, 31%)`, `hsl(${(hue + 20) % 360}, 10%, 14%)`]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { overflow: 'hidden', backgroundColor: '#2a1a20' } });
