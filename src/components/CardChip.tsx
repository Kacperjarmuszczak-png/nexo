import { View } from 'react-native';
import { colors, font, radius, space } from '../theme/tokens';
import { T } from './Text';

/** Mała etykieta na karcie (np. „87% dopasowania”, „Profil przykładowy”). */
export function CardChip({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: space.md, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: accent ? colors.accent : 'rgba(255,255,255,0.92)' }}>
      <T style={{ fontFamily: font.bold, fontSize: 14, color: colors.textOnAccent }}>{label}</T>
    </View>
  );
}
