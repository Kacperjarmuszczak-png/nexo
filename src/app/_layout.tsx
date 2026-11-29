import {
  PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { RozhaOne_400Regular } from '@expo-google-fonts/rozha-one';
import { Stack, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlowBackground } from '../components/GlowBackground';
import { OfflineScreen } from '../components/OfflineScreen';
import { api } from '../lib/api';
import { onSiteOffline } from '../lib/siteStatus';
import { SessionProvider } from '../lib/session';
import { installWebAutoUpdate } from '../lib/webAutoUpdate';
import { installWebViewportFix } from '../lib/webViewportFix';
import { colors } from '../theme/tokens';

/** Ekrany dostępne przy wyłączonej stronie: panel (stamtąd się ją włącza), zapisy do testów z czatem, zgłoszenia i dokumenty. */
const OFFLINE_OPEN = ['/admin', '/testy', '/menu/feedback', '/legal'];
const openWhileOffline = (path: string) => OFFLINE_OPEN.some((p) => path === p || path.startsWith(`${p}/`));

/** Odpytywanie stanu strony, gdy jest wyłączona – po włączeniu w panelu ekran pożegnania znika sam. */
const OFFLINE_POLL_MS = 60_000;

/** Czy programista wyłączył stronę (sprawdzane przy starcie, po każdej odpowiedzi NEXO_OFFLINE i co minutę, gdy wyłączona). */
function useSiteOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => api.siteOffline().then((v) => alive && setOffline(v)).catch(() => undefined);
    check();
    const off = onSiteOffline((v) => alive && setOffline(v));
    return () => { alive = false; off(); };
  }, []);
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => api.siteOffline().then(setOffline).catch(() => undefined), OFFLINE_POLL_MS);
    return () => clearInterval(timer);
  }, [offline]);
  return offline;
}

export default function RootLayout() {
  const pathname = usePathname();
  const offline = useSiteOffline();
  useEffect(() => installWebViewportFix(), []);
  useEffect(() => installWebAutoUpdate(), []);
  // Po każdej zmianie ekranu na webie też wracamy na górę (gdyby strona została przesunięta).
  useEffect(() => {
    if (typeof window !== 'undefined' && window.scrollY) window.scrollTo(0, 0);
  }, [pathname]);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, Nunito_800ExtraBold, RozhaOne_400Regular,
  });
  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
        <GlowBackground />
      </View>
    );
  }
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <SafeAreaProvider>
        <SessionProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgTop }, animation: 'fade' }} />
          {offline && !openWhileOffline(pathname) ? <OfflineScreen /> : null}
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
