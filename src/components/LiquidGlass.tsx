import type { ViewProps } from 'react-native';
import { GlassCard } from './GlassCard';

export type LiquidGlassProps = ViewProps & {
  /** Karta (narożniki `radius.lg`) albo pasek / pigułka (pełne zaokrąglenie). */
  shape?: 'card' | 'pill';
  padded?: boolean;
  /** Siła załamania na krawędziach (feDisplacementMap `scale`), tylko web/Chromium. */
  refraction?: number;
  /** Połysk krawędzi podąża za kursorem / palcem (web; wyłączone przy „Ogranicz ruch”). */
  interactive?: boolean;
};

/**
 * „Liquid Glass” – w aplikacji natywnej to zwykłe szkło Nexo (`GlassCard`): BlurView nie umie filtrów SVG.
 * Pełny efekt (załamanie, połysk za kursorem) jest w `LiquidGlass.web.tsx`.
 */
export function LiquidGlass({ shape = 'card', padded = true, style, refraction: _r, interactive: _i, ...rest }: LiquidGlassProps) {
  return <GlassCard {...rest} padded={padded} style={[shape === 'pill' && { borderRadius: 999 }, style]} />;
}
