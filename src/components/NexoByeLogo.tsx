import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme/tokens';
import { WORDMARK_FROM, WORDMARK_TO } from './Wordmark';

/**
 * Logo „NEXO Bye!” na ekran wyłączonej strony (wybór właściciela 29.11.2026, projekt 4):
 * „NEXO” w różu nad „Bye” w gradiencie róż → brzoskwinia (Rozha One), wykrzyknik z różową kropką.
 * Wymiary w ułamkach `size` (wielkość czcionki „Bye”), odmierzone z kroju Rozha One (1000 jednostek na em).
 */
const LETTERS: [string, number][] = [['B', 0], ['y', 0.566], ['e', 1.098]];
const WORD_END = 1.583;
const BASELINE = 0.938;
const EX_X = 1.613;
const EX_W = 0.19;

export function NexoByeLogo({ size = 140 }: { size?: number }) {
  const id = `nexoBye${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const s = size;
  const width = Math.ceil((EX_X + EX_W + 0.03) * s);
  const height = Math.ceil((BASELINE + 0.23) * s);
  const barTop = BASELINE - 0.75;
  const bar = `M${EX_X * s} ${barTop * s} h${EX_W * s} L${(EX_X + EX_W * 0.62) * s} ${(barTop + 0.52) * s} H${(EX_X + EX_W * 0.38) * s} Z`;
  const label = s * 0.15;
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} accessibilityRole="image" accessibilityLabel="Nexo – bye!">
        <Defs>
          <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={WORD_END * s} y2="0">
            <Stop offset="0" stopColor={WORDMARK_FROM} />
            <Stop offset="1" stopColor={WORDMARK_TO} />
          </LinearGradient>
        </Defs>
        {/* letterSpacing dokłada odstęp także po ostatniej literze – przesuwamy o połowę, żeby „NEXO” było na środku */}
        <SvgText x={width / 2 + label * 0.19} y={s * 0.15} fill={colors.accent} fontFamily="PlusJakartaSans_800ExtraBold" fontSize={label} letterSpacing={label * 0.38} textAnchor="middle">
          NEXO
        </SvgText>
        {LETTERS.map(([ch, x]) => (
          <SvgText key={ch} x={x * s} y={BASELINE * s} fill={`url(#${id})`} fontFamily="RozhaOne_400Regular" fontSize={s}>
            {ch}
          </SvgText>
        ))}
        <Path d={bar} fill={WORDMARK_TO} />
        <Circle cx={(EX_X + EX_W / 2) * s} cy={(BASELINE - EX_W / 2) * s} r={(EX_W / 2) * s} fill={colors.accent} />
      </Svg>
    </View>
  );
}
