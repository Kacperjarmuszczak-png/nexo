import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme/tokens';

/** Ciemne bordowe tło (#120408 → #1d0810) z różowymi poświatami u góry i z boku. */
export function GlowBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgBottom, colors.bgTop]} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="glowTL" cx="0%" cy="12%" rx="85%" ry="45%">
            <Stop offset="0" stopColor="#B0306A" stopOpacity="0.42" />
            <Stop offset="1" stopColor="#B0306A" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowR" cx="100%" cy="38%" rx="60%" ry="30%">
            <Stop offset="0" stopColor={colors.glow} stopOpacity="0.16" />
            <Stop offset="1" stopColor={colors.glow} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#glowTL)" />
        <Rect width="100%" height="100%" fill="url(#glowR)" />
      </Svg>
    </View>
  );
}
