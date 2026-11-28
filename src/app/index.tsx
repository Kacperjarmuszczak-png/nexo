import { useIsFocused, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { T } from '../components/Text';
import { Footer, Screen } from '../components/ui';
import { DEMO_MODE } from '../lib/config';
import { routeFor } from '../lib/routing';
import { useSession } from '../lib/session';
import { colors, font, space } from '../theme/tokens';

/** 1. Start */
export default function Start() {
  const router = useRouter();
  const { me, loading } = useSession();
  const focused = useIsFocused();

  // Tylko gdy start jest na wierzchu – inaczej każde odświeżenie sesji przerzucałoby z innych ekranów.
  useEffect(() => {
    if (focused && !loading && me) router.replace(routeFor(me));
  }, [focused, loading, me, router]);

  return (
    <Screen
      style={{ paddingTop: space.xxl, gap: space.xl }}
      footer={
        <>
          <Button title="Zaczynamy" onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'signup' } })} />
          <Button title="Mam już konto" variant="secondary" onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'login' } })} />
          {DEMO_MODE ? <T variant="small" style={{ textAlign: 'center', color: colors.accent2 }}>Wersja demo · dane tylko na tym urządzeniu · kod logowania 123456</T> : null}
          <Footer />
        </>
      }
    >
      <T accessibilityRole="header" style={{ fontFamily: font.thin, fontSize: 62, letterSpacing: 9, color: colors.accent, textAlign: 'center' }}>
        RANDKI
      </T>
      <Logo size={360} />
      <View style={{ gap: space.md }}>
        <T style={{ fontFamily: font.bold, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: colors.text }}>
          Ktoś, kto ma{'\n'}
          <T style={{ fontFamily: font.bold, fontSize: 40, lineHeight: 46, letterSpacing: -1, color: colors.accent }}>podobnie.</T>
        </T>
        <T variant="muted" style={{ fontSize: 17 }}>Nexo szuka za Ciebie. Ty tylko zatwierdzasz.</T>
      </View>
    </Screen>
  );
}
