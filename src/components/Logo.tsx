import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme/tokens';

/** Monogram Nexo: litery n, e, x, o w układzie 2×2, cienkie kontury, gradient różowo-brzoskwiniowy. */
export function Logo({ size = 120 }: { size?: number }) {
  const stroke = 'url(#nexoGrad)';
  const sw = 1.6;
  const cell = (x: number, y: number) => <Rect x={x + 2} y={y + 2} width={36} height={36} rx={10} stroke={stroke} strokeWidth={sw} fill="none" />;
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84" accessibilityLabel="Logo Nexo">
      <Defs>
        <LinearGradient id="nexoGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.accent} />
          <Stop offset="1" stopColor={colors.accent2} />
        </LinearGradient>
      </Defs>
      {cell(0, 0)}
      {cell(44, 0)}
      {cell(0, 44)}
      {cell(44, 44)}
      {/* n */}
      <Path d="M14 29 V17 M14 21 C14 18 16.5 16 19.5 16 C22.8 16 25.5 18 25.5 21.5 V29" stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none" />
      {/* e */}
      <Path d="M57 23 H69.5 C69.5 19 66.8 16 63.2 16 C59.5 16 57 19 57 23 C57 26.8 59.6 29.6 63.4 29.6 C65.9 29.6 67.9 28.6 69 26.8" stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none" />
      {/* x */}
      <Path d="M14.5 60 L25.5 74 M25.5 60 L14.5 74" stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none" />
      {/* o */}
      <Circle cx={64} cy={67} r={7} stroke={stroke} strokeWidth={sw} fill="none" />
    </Svg>
  );
}
