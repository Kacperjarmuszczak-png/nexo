import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { T } from '../components/Text';
import { Footer, Screen } from '../components/ui';
import { DEMO_MODE } from '../lib/config';
import { routeFor } from '../lib/routing';
import { useSession } from '../lib/session';
import { colors, space } from '../theme/tokens';

/** 1. Start */
export default function Start() {
  const router = useRouter();
  const { me, loading } = useSession();

  useEffect(() => {
    if (!loading && me) router.replace(routeFor(me));
  }, [loading, me, router]);

  return (
    <Screen style={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={styles.hero}>
        <T variant="display" accessibilityRole="header">RANDKI</T>
        <Logo size={132} />
        <T variant="title" style={{ textAlign: 'center' }}>Ktoś, kto ma podobnie.</T>
        <T variant="muted" style={{ textAlign: 'center', maxWidth: 320 }}>
          Podobne wartości, poczucie humoru i tempo poznawania się. Za darmo, bez ocen, bez płatnych funkcji.
        </T>
      </View>
      <View style={{ gap: space.md }}>
        <Button title="Zaczynamy" onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'signup' } })} />
        <Button title="Mam już konto" variant="secondary" onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'login' } })} />
      </View>
      {DEMO_MODE ? (
        <T variant="small" style={{ textAlign: 'center', color: colors.accent2 }}>Tryb demo – dane tylko w pamięci, bez serwera.</T>
      ) : null}
      <Footer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.xl, marginBottom: space.xxl },
});
