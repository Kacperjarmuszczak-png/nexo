import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../theme/tokens';

/** Ciemne bordowe tło (#120408 → #1d0810) z różowymi poświatami. */
export function GlowBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="g1" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.glow} stopOpacity="0.32" />
            <Stop offset="1" stopColor={colors.glow} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="g2" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.accent2} stopOpacity="0.18" />
            <Stop offset="1" stopColor={colors.accent2} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="12%" cy="8%" r="260" fill="url(#g1)" />
        <Circle cx="95%" cy="55%" r="240" fill="url(#g2)" />
        <Circle cx="20%" cy="100%" r="280" fill="url(#g1)" />
      </Svg>
    </View>
  );
}
