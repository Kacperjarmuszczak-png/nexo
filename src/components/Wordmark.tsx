import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { usePalette } from '../theme/palette';

/** Kolory logotypu „nexo”: róż → brzoskwinia (odczytane z projektu logo). */
export const WORDMARK_FROM = '#F095AC';
export const WORDMARK_TO = '#F3AF9D';

/** Logotyp „nexo”: małe litery, zaokrąglony krój (Nunito ExtraBold), gradient róż → brzoskwinia. */
export function Wordmark({ size = 24 }: { size?: number }) {
  // Każdy napis ma własny gradient – wspólny identyfikator w dwóch SVG naraz psuł wypełnienie.
  const id = `nexoWordmark${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = usePalette();
  const width = Math.round(size * 2.55);
  const height = Math.round(size * 1.25);
  return (
    // View (position: relative na webie) – inaczej warstwy szkła z pozycją absolutną przykrywają SVG.
    <View style={{ width, height }}>
      <Svg width={width} height={height} accessibilityRole="text" accessibilityLabel="Nexo">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={p.wordmarkFrom ?? WORDMARK_FROM} />
            <Stop offset="1" stopColor={p.wordmarkTo ?? WORDMARK_TO} />
          </LinearGradient>
        </Defs>
        <SvgText x={0} y={size * 0.95} fill={`url(#${id})`} fontFamily="Nunito_800ExtraBold" fontSize={size} letterSpacing={-0.3}>
          nexo
        </SvgText>
      </Svg>
    </View>
  );
}
