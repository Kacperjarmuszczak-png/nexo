import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Platform, Pressable, View } from 'react-native';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { T } from '../../components/Text';
import { Screen } from '../../components/ui';
import { setGlassMode, useGlassPrefs, type GlassMode } from '../../lib/glassPrefs';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

const PHOTO = require('../../../assets/people/szymon/01.jpg');
const WEB = Platform.OS === 'web';
const OPTIONS: { mode: GlassMode; label: string }[] = [
  { mode: 'metal', label: 'Metal' },
  { mode: 'clear', label: 'Szkło' },
];
const TRACK_H = 44;
const PAD = 3;

/**
 * Ty → „Liquid Glass” (15.12.2026, prośba właściciela „jedno stałe Liquid Glass bez możliwości konfiguracji, tylko suwak tak jak
 * jest w iPhone”; wcześniej zestawy i 4 suwaki): podgląd szkła nad zdjęciem i jeden przełącznik Metal / Szkło (od 15.12.2026 po południu,
 * wcześniej Przezroczyste / Przyciemnione) z przesuwanym kciukiem, jak w iOS (Ekran i jasność → Liquid Glass). Zmiana od razu w całej aplikacji (`src/lib/glassPrefs.ts`).
 */
export default function GlassSettings() {
  const g = useGlassPrefs();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(g.mode === 'clear' ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: g.mode === 'clear' ? 1 : 0, useNativeDriver: false, speed: 18, bounciness: 6 }).start();
  }, [g.mode, x]);
  const half = Math.max(0, (w - PAD * 2) / 2);

  return (
    <Screen header="Liquid Glass">
      {/* podgląd: szkło nad zdjęciem – widać różnicę między Przezroczystym a Przyciemnionym */}
      <View style={{ height: 240, borderRadius: radius.lg, overflow: 'hidden' }}>
        <Image source={PHOTO} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
        <View style={{ flex: 1, justifyContent: 'space-between', padding: space.md }}>
          <GlassCard padded={false} style={{ alignSelf: 'center', borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm, flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Icon name="drop" size={18} />
            <T style={{ fontFamily: font.bold }}>{t('Podgląd')}</T>
          </GlassCard>
          <GlassCard style={{ gap: 2 }}>
            <T style={{ fontFamily: font.bold }}>{t('Tak wygląda szkło w Nexo')}</T>
            <T variant="small">{t(g.mode === 'metal' ? 'Liquid metal – chrom odbija tło jak lustro.' : 'Przezroczyste szkło – widać, co jest pod spodem.')}</T>
          </GlassCard>
        </View>
      </View>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Liquid Glass"
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: TRACK_H, borderRadius: TRACK_H / 2, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', flexDirection: 'row' }}
      >
        {w > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute', top: PAD - 1, left: PAD - 1, width: half, height: TRACK_H - PAD * 2,
              borderRadius: (TRACK_H - PAD * 2) / 2, backgroundColor: 'rgba(255,255,255,0.92)',
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, half] }) }],
            }}
          />
        ) : null}
        {OPTIONS.map((o) => {
          const on = g.mode === o.mode;
          return (
            <Pressable
              key={o.mode}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t(o.label)}
              onPress={() => setGlassMode(o.mode)}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
            >
              <T style={{ fontFamily: font.bold, color: on ? '#2a0717' : colors.text }}>{t(o.label)}</T>
            </Pressable>
          );
        })}
      </View>

      <T variant="small" style={{ textAlign: 'center' }}>
        {WEB
          ? t('Metal odbija otoczenie jak chrom, szkło pokazuje to, co pod spodem. Zapisuje się na tym urządzeniu.')
          : t('Załamanie światła przy brzegu działa w wersji w przeglądarce.')}
      </T>
    </Screen>
  );
}
