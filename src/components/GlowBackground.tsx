import { Image, Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from './Gradient';
import { usePalette } from '../theme/palette';

/** Adres obrazu z `require` (web: moduł bywa napisem albo obiektem z `uri`). */
function assetUri(src: number): string | null {
  const m = src as unknown as string | { uri?: string; default?: string };
  if (typeof m === 'string') return m;
  if (m && typeof m === 'object') return m.uri ?? m.default ?? null;
  return Image.resolveAssetSource?.(src)?.uri ?? null;
}

/**
 * Tło aplikacji. Aplikacja randkowa (7.12.2026): obraz „Zachód słońca z gwiazdami” (`backdrop` w palecie) na cały ekran,
 * pod nim kolor `backdropBase` – zanim obraz się narysuje, nie ma czarnego błysku. Panel i nabór: gradient grafitu
 * z delikatną złotą poświatą u góry. Dawne tła (łuna Z8 „Zachód nieba”, małe logotypy nexo) usunięte.
 */
export function GlowBackground() {
  const colors = usePalette();
  if (colors.backdrop != null) {
    const uri = Platform.OS === 'web' ? assetUri(colors.backdrop) : null;
    return (
      // `refractBg`: szkło z załamaniem (`refraction.web.tsx`) zna to tło – nie traktuje go jak czegoś obcego pod szkłem
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdropBase }]} pointerEvents="none" {...({ dataSet: { refractBg: '1' } } as object)}>
        {uri ? (
          // Web: zwykłe tło CSS – przeglądarka rysuje je z pamięci od razu przy każdym ekranie (Image na webie czeka na wczytanie).
          <View style={[StyleSheet.absoluteFill, { backgroundImage: `url("${uri}")`, backgroundSize: 'cover', backgroundPosition: 'center top' } as object]} {...({ dataSet: { refractBg: '1' } } as object)} />
        ) : (
          <Image source={colors.backdrop} resizeMode="cover" style={StyleSheet.absoluteFill} fadeDuration={0} />
        )}
      </View>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgBottom, colors.bgTop]} style={StyleSheet.absoluteFill} />
      {colors.topGlow ? <LinearGradient colors={[colors.topGlow, 'rgba(0,0,0,0)']} locations={[0, 0.45]} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

/**
 * Przyciemnienie tła pod rozmową: u góry nic (osłona pod wyspą ma kolor samego tła), niżej coraz ciemniej.
 * Kolory jak w propozycji „1 · Czytelność” z artefaktu „Nexo – zmiany w wyglądzie (1–8)”.
 */
export function BackdropDim() {
  return (
    <LinearGradient pointerEvents="none" colors={['rgba(14,5,11,0)', 'rgba(14,5,11,0.30)', 'rgba(14,5,11,0.58)', 'rgba(14,5,11,0.70)']}
      locations={[0, 0.22, 0.6, 1]} style={StyleSheet.absoluteFill} />
  );
}
