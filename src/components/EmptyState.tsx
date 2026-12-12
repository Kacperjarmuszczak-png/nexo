import { Pressable, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { Button } from './Button';
import { T } from './Text';
import { colors, font, space } from '../theme/tokens';

/**
 * Pusty ekran z charakterem (12.12.2026, punkt 6 z propozycji wyglądu): neonowe kafelki n e x o na orbicie z serduszkami
 * (jak na ekranie „Do zobaczenia!”), krótki tytuł, jedno zdanie, jedno główne działanie i opcjonalne linki.
 * Odkrywaj (brak kart), Czaty (brak rozmów), Oczekujące (nikt nie czeka).
 */
export function EmptyState({ title, text, action, links }: {
  title: string;
  text: string;
  action?: { title: string; onPress: () => void; loading?: boolean };
  links?: { title: string; onPress: () => void }[];
}) {
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingHorizontal: space.sm }}>
      <NeonTiles />
      <T accessibilityRole="header" style={{ fontFamily: font.black, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, textAlign: 'center', color: colors.text }}>{title}</T>
      <T style={{ fontSize: 15, lineHeight: 21, textAlign: 'center', color: '#DDD7DE', maxWidth: 320 }}>{text}</T>
      {action ? <Button title={action.title} onPress={action.onPress} loading={action.loading} style={{ alignSelf: 'stretch', marginTop: space.xs }} /> : null}
      {links?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.xl, rowGap: space.sm }}>
          {links.map((l) => (
            <Pressable key={l.title} onPress={l.onPress} accessibilityRole="button" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T style={{ fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: '#FF9CC3', textDecorationLine: 'underline' }}>{l.title}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const TILE = 46;

/** Cztery świecące kafelki z literami pośrodku (litery bez górnych i dolnych wydłużeń – lekko podniesione, żeby optycznie były w środku). */
function NeonTiles() {
  return (
    <View style={{ width: 250, height: 150, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={250} height={150} viewBox="0 0 250 150" style={{ position: 'absolute', left: 0, top: 0 }}>
        <Ellipse cx="125" cy="75" rx="118" ry="50" fill="none" stroke="rgba(255,179,138,0.55)" strokeWidth={1.5} strokeDasharray="3 7" />
        <Path d="M30 30c0-5 6-7 8-2 2-5 8-3 8 2 0 5-8 9-8 9s-8-4-8-9z" fill={colors.accent} />
        <Path d="M206 116c0-4 5-6 6.5-1.5 1.5-4.5 6.5-2.5 6.5 1.5 0 4-6.5 7.5-6.5 7.5s-6.5-3.5-6.5-7.5z" fill="#FF9CC3" opacity={0.8} />
      </Svg>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {['n', 'e', 'x', 'o'].map((c) => (
          <View
            key={c}
            style={{
              width: TILE, height: TILE, borderRadius: 14, borderWidth: 2.5, borderColor: '#EE7CB8', backgroundColor: 'rgba(20,5,14,0.35)',
              alignItems: 'center', justifyContent: 'center', paddingBottom: 3,
              boxShadow: '0 0 14px rgba(240,100,165,0.55), inset 0 0 10px rgba(240,100,165,0.3)',
            }}
          >
            <T style={{ fontFamily: font.semibold, fontSize: 26, lineHeight: 30, color: colors.text, textShadowColor: 'rgba(240,110,170,0.9)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } }}>{c}</T>
          </View>
        ))}
      </View>
    </View>
  );
}
