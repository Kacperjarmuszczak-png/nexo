import { LinearGradient as ExpoLinearGradient, type LinearGradientProps } from 'expo-linear-gradient';
import { Platform, View } from 'react-native';

/**
 * Gradient bez mrugnięcia (7.12.2026, z nagrania właściciela – mruganie po wyjściu z czatu).
 * `expo-linear-gradient` na webie liczy kąt z rozmiaru elementu, a przed pierwszym pomiarem (szerokość i wysokość 0)
 * rysuje gradient poziomo – przez jedną klatkę różowa łuna tła stała pionowym pasem z lewej, a potem przeskakiwała na górę.
 * Pionowy gradient (domyślny, bez `start`/`end` albo z tym samym x) rysujemy na webie wprost w CSS – poprawny od pierwszej klatki.
 * Pozostałe (ukośne) zostają przy `expo-linear-gradient`.
 */
export function LinearGradient(props: LinearGradientProps) {
  const { colors, locations, start, end, style, children, ...rest } = props;
  const s = Array.isArray(start) ? { x: start[0], y: start[1] } : start ?? { x: 0.5, y: 0 };
  const e = Array.isArray(end) ? { x: end[0], y: end[1] } : end ?? { x: 0.5, y: 1 };
  if (Platform.OS !== 'web' || s.x !== e.x || s.y === e.y) return <ExpoLinearGradient {...props} />;
  const from = Math.min(s.y, e.y);
  const span = Math.abs(e.y - s.y);
  const stops = (colors as readonly string[]).map((c, i) => {
    const at = locations?.[i] ?? (colors.length > 1 ? i / (colors.length - 1) : 0);
    const pos = s.y <= e.y ? from + at * span : from + (1 - at) * span;
    return `${c} ${(pos * 100).toFixed(2)}%`;
  });
  if (s.y > e.y) stops.reverse();
  const image = `linear-gradient(to bottom, ${stops.join(', ')})`;
  // Dla szkła z załamaniem (`refraction.web.tsx`): te same stopnie w atrybucie – gradient trafia do tego, co „widzi” szkło.
  const grad = (colors as readonly string[]).map((c, i) => {
    const at = locations?.[i] ?? (colors.length > 1 ? i / (colors.length - 1) : 0);
    return [c, s.y <= e.y ? from + at * span : from + (1 - at) * span];
  });
  return (
    <View {...rest} {...({ dataSet: { refractGrad: JSON.stringify(grad) } } as object)} style={[style, { backgroundImage: image } as object]}>
      {children}
    </View>
  );
}
