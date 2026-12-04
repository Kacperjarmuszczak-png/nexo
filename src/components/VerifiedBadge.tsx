import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { font } from '../theme/tokens';
import { T } from './Text';
import { t } from '../i18n';

/** Zieleń znaczka – odróżnia go od różu (dopasowanie, nieprzeczytane). */
export const VERIFIED_GREEN = '#2FBF71';

/**
 * Znaczek „✓ Zweryfikowane” (projekt N, 4.12.2026): zielona pigułka z ptaszkiem w kółku.
 * Zdjęcie potwierdzone selfie i sprawdzone przez moderatora. small – na liście czatów i w rozmowie.
 */
export function VerifiedBadge({ small }: { small?: boolean }) {
  const dot = small ? 15 : 18;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('Zweryfikowane zdjęcie')}
      style={{
        flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: small ? 4 : 5,
        paddingLeft: small ? 4 : 6, paddingRight: small ? 8 : 11, paddingVertical: small ? 3 : 5,
        borderRadius: 999, backgroundColor: 'rgba(47,191,113,0.18)', borderWidth: 1, borderColor: 'rgba(61,220,132,0.6)',
      }}
    >
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: VERIFIED_GREEN, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={dot * 0.66} height={dot * 0.66} viewBox="0 0 24 24">
          <Path d="M6 12.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <T style={{ color: '#9FF0C4', fontFamily: font.bold, fontSize: small ? 11 : 13, lineHeight: small ? 14 : 16 }}>{t('Zweryfikowane')}</T>
    </View>
  );
}

/**
 * Zielone kółko z ✓ (projekt V bez strzałek, 4.12.2026): w profilu osoby ze zweryfikowanym zdjęciem stoi
 * w osobnej bańce obok kółka z procentem – dwa małe koła w prawym górnym rogu.
 */
export function VerifiedRing({ size = 46, stroke = 4 }: { size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = size / 2;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('Zweryfikowane zdjęcie')} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r - stroke / 2} fill="rgba(24,24,26,0.96)" />
        <Circle cx={c} cy={c} r={r} fill="none" stroke={VERIFIED_GREEN} strokeWidth={stroke} />
        <Path
          d={`M${c - size * 0.17} ${c + size * 0.01} l${size * 0.11} ${size * 0.11} l${size * 0.22} ${-size * 0.24}`}
          fill="none" stroke={VERIFIED_GREEN} strokeWidth={size * 0.07} strokeLinecap="round" strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
