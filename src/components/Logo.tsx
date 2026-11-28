import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors, font, radius } from '../theme/tokens';

/**
 * Monogram Nexo: litery n, e (góra) i x, o (dół) w układzie 2×2, nachodzące na siebie,
 * rysowane samymi konturami – różowe i brzoskwiniowe – w szklanej, zaokrąglonej ramce.
 */
export function Logo({ size = 300, framed = true }: { size?: number; framed?: boolean }) {
  const letter = (ch: string, x: number, y: number, color: string) => (
    <SvgText x={x} y={y} fontSize={150} fontFamily={font.medium} fill="none" stroke={color} strokeWidth={2.2} letterSpacing={0}>
      {ch}
    </SvgText>
  );
  const art = (
    <Svg width="100%" height="100%" viewBox="0 0 300 300" accessibilityLabel="Logo Nexo">
      <Defs>
        <LinearGradient id="logoFrame" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity="0.06" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.2" />
        </LinearGradient>
      </Defs>
      {/* delikatny romb w tle */}
      <Path d="M150 104 L224 178 L150 252 L76 178 Z" stroke={colors.accent2} strokeOpacity={0.28} strokeWidth={1.2} fill="none" />
      {letter('n', 56, 158, colors.accent)}
      {letter('e', 128, 158, colors.accent2)}
      {letter('x', 60, 258, colors.accent2)}
      {letter('o', 132, 258, colors.accent)}
    </Svg>
  );
  if (!framed) return <View style={{ width: size, height: size }}>{art}</View>;
  return (
    <View
      style={{
        width: '100%', maxWidth: size, aspectRatio: 1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder,
        backgroundColor: 'rgba(18,4,8,0.55)', overflow: 'hidden', alignSelf: 'center',
      }}
    >
      {art}
    </View>
  );
}
