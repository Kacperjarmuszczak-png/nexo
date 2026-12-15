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
 * Krawędź przewijania jak w iOS (15.12.2026, z nagrania właściciela – przewijana treść „Ty” wchodziła pod godzinę i wyspę i prześwitywała
 * przez pigułkę i pasek zakładek): nad treścią kopia tego samego tła, kryjąca u góry do `top` px (i u dołu od `bottom` px), dalej gaśnie na `fade` px.
 * Treść znika pod wyspą i paskiem, a szkło ma pod sobą samo tło – `refraction.web.tsx` zna je (`refractBg`) i wie, że pasy kryją (`refractCover`).
 * Tylko web (natywnie – nic).
 */
export function EdgeCover({ top, bottom = 0, fade = 28 }: { top: number; bottom?: number; fade?: number }) {
  const colors = usePalette();
  if (Platform.OS !== 'web' || colors.backdrop == null) return null;
  const uri = assetUri(colors.backdrop);
  if (!uri) return null;
  const mask = bottom > 0
    ? `linear-gradient(to bottom, #000 0, #000 ${top}px, transparent ${top + fade}px, transparent calc(100% - ${bottom + fade}px), #000 calc(100% - ${bottom}px), #000 100%)`
    : `linear-gradient(to bottom, #000 0, #000 ${top}px, transparent ${top + fade}px, transparent 100%)`;
  return (
    <View pointerEvents="none" {...({ dataSet: { refractBg: '1', refractCover: `${top},${bottom}` } } as object)}
      style={[StyleSheet.absoluteFill, {
        backgroundColor: colors.backdropBase, backgroundImage: `url("${uri}")`, backgroundSize: 'cover', backgroundPosition: 'center top',
        maskImage: mask, WebkitMaskImage: mask,
      } as object]} />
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
