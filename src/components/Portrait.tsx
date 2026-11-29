import { createAvatar } from '@dicebear/core';
import * as lorelei from '@dicebear/lorelei';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { aiFaceFor, realPhotosFor } from './faces';
import { T } from './Text';

const v = (n: number[]) => n.map((x) => `variant${String(x).padStart(2, '0')}`) as never[];
/** Fryzury dobrane do płci profilu (warianty stylu Lorelei). */
const HAIR = {
  m: v([1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 20, 22, 25, 27, 28, 39, 44, 47]),
  k: v([10, 13, 14, 15, 16, 17, 18, 19, 21, 23, 24, 26, 29, 30, 31, 32, 33, 35, 36, 37, 38, 40, 41, 42, 45, 46, 48]),
};

/** Płeć profilu przykładowego z id (t-k01, g-m12, demo-t-n03) – tylko do doboru rysunku. */
function genderLetter(seed: string): 'k' | 'm' | 'n' | null {
  return (/(?:^|-)(?:t|g)-([kmn])\d/.exec(seed)?.[1] as 'k' | 'm' | 'n' | undefined) ?? null;
}

/**
 * Zdjęcie osoby. Gdy go brak: profile przykładowe dostają fotorealistyczną twarz wygenerowaną przez AI
 * (osoba nieistniejąca, z etykietą „AI”), a prawdziwe konta bez zdjęcia – rysowany portret z id
 * (styl „Lorelei”, licencja CC0). Fikcyjne konta nie mogą udawać realnych osób.
 */
export function Portrait({ uri, hue, seed, style, large, photoIndex = 0 }: { uri: string | null; hue: number; seed?: string; style?: StyleProp<ViewStyle>; large?: boolean; photoIndex?: number }) {
  const real = uri ? null : realPhotosFor(seed);
  const face = uri || real ? null : aiFaceFor(seed);
  const xml = useMemo(() => {
    if (uri || !seed || face || real) return null;
    const g = genderLetter(seed);
    return createAvatar(lorelei, {
      seed,
      backgroundColor: ['transparent'],
      ...(g === 'm' || g === 'k' ? { hair: HAIR[g] } : {}),
      beardProbability: g === 'm' ? 45 : 0,
      earringsProbability: g === 'k' ? 55 : g === 'n' ? 35 : 10,
      glassesProbability: 18,
      frecklesProbability: 20,
    }).toString();
  }, [uri, seed, face, real]);

  return (
    <View style={[styles.wrap, style]} accessibilityIgnoresInvertColors>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : real ? (
        <Image source={real[photoIndex % real.length]} style={styles.fill} resizeMode="cover" />
      ) : face ? (
        <>
          <Image source={face} style={styles.fill} resizeMode="cover" accessibilityLabel="Zdjęcie poglądowe wygenerowane przez AI" />
          {/* Na dużej karcie etykietę pokazuje SwipeCard (nad imieniem); tu tylko na miniaturach. */}
          {large ? null : <View style={styles.badge} pointerEvents="none"><T style={styles.badgeText}>AI</T></View>}
        </>
      ) : (
        <>
          <LinearGradient
            colors={[`hsl(${hue}, 45%, 72%)`, `hsl(${(hue + 35) % 360}, 40%, 42%)`]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {xml ? (
            <View style={[StyleSheet.absoluteFill, large ? styles.large : styles.small]} pointerEvents="none">
              <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio={large ? 'xMidYMax meet' : 'xMidYMid meet'} />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#2a1a20' },
  // Na dużej karcie postać stoi u dołu, jak na zdjęciu portretowym.
  large: { top: '12%', left: '-10%', right: '-10%', bottom: '26%' },
  // Pełny rozmiar wprost: na webie obraz z require() inaczej przyjmuje swoje naturalne wymiary (640 px).
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  badge: { position: 'absolute', right: 3, bottom: 3, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 6, backgroundColor: 'rgba(18,4,8,0.7)' },
  badgeText: { fontSize: 9, lineHeight: 12, fontWeight: '700', color: '#fff4f7' },
  small: { top: '8%', left: '4%', right: '4%', bottom: 0 },
});
