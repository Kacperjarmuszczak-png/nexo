import {
  PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { RozhaOne_400Regular } from '@expo-google-fonts/rozha-one';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico';
import { Stack, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlowBackground } from '../components/GlowBackground';
import { MatchCelebrationHost } from '../components/MatchCelebration';
import { OfflineScreen } from '../components/OfflineScreen';
import { StartCurtain } from '../components/StartCurtain';
import { api } from '../lib/api';
import { onSiteOffline } from '../lib/siteStatus';
import { SessionProvider } from '../lib/session';
import { installWebAutoUpdate } from '../lib/webAutoUpdate';
import { installWebViewportFix } from '../lib/webViewportFix';
import { rememberScreen } from '../lib/lastScreen';
import { installErrorReporting, setErrorScreen } from '../lib/errorReport';
import { colors } from '../theme/tokens';
import { loadLang, useLang } from '../i18n';

/** Ekrany dostępne przy wyłączonej stronie: panel (stamtąd się ją włącza), zapisy do testów z czatem, zgłoszenia i dokumenty. */
const OFFLINE_OPEN = ['/admin', '/testy', '/menu/feedback', '/legal'];
const openWhileOffline = (path: string) => OFFLINE_OPEN.some((p) => path === p || path.startsWith(`${p}/`));

/** Odpytywanie stanu strony, gdy jest wyłączona – po włączeniu w panelu ekran pożegnania znika sam. */
const OFFLINE_POLL_MS = 60_000;
/** Najdłużej tyle czekamy na odpowiedź o stanie strony, zanim pokażemy aplikację (np. słaby internet). */
const STATUS_WAIT_MS = 3_000;
/** Ostatni znany stan strony na tym urządzeniu – przy następnym otwarciu ekran pożegnania jest od razu, bez mignięcia aplikacji. */
const STATUS_KEY = 'nexo-strona-wylaczona';

function readCachedOffline(): boolean | null {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(STATUS_KEY) : null;
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}
function cacheOffline(offline: boolean) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STATUS_KEY, offline ? '1' : '0');
  } catch {
    // bez pamięci przeglądarki – sprawdzimy przy każdym otwarciu
  }
}

/**
 * Czy programista wyłączył stronę (sprawdzane przy starcie, po każdej odpowiedzi NEXO_OFFLINE i co minutę, gdy wyłączona).
 * null = jeszcze nie wiadomo; wtedy zamiast aplikacji samo tło, żeby przed ekranem pożegnania nie mignął ekran powitalny.
 */
function useSiteOffline(): boolean | null {
  const [offline, setOffline] = useState<boolean | null>(readCachedOffline);
  useEffect(() => {
    let alive = true;
    const set = (v: boolean) => {
      if (!alive) return;
      setOffline(v);
      cacheOffline(v);
    };
    api.siteOffline().then(set).catch(() => alive && setOffline((v) => v ?? false));
    const wait = setTimeout(() => alive && setOffline((v) => v ?? false), STATUS_WAIT_MS);
    const off = onSiteOffline(set);
    return () => { alive = false; clearTimeout(wait); off(); };
  }, []);
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => api.siteOffline().then((v) => { setOffline(v); cacheOffline(v); }).catch(() => undefined), OFFLINE_POLL_MS);
    return () => clearInterval(timer);
  }, [offline]);
  return offline;
}

export default function RootLayout() {
  const pathname = usePathname();
  const offline = useSiteOffline();
  // Język: na telefonie zapisany wybór wczytuje się przy starcie; po zmianie cała aplikacja rysuje się od nowa (key).
  const lang = useLang();
  useEffect(() => { void loadLang(); }, []);
  useEffect(() => installWebViewportFix(), []);
  useEffect(() => installWebAutoUpdate(), []);
  useEffect(() => installErrorReporting(), []);
  // Po każdej zmianie ekranu na webie też wracamy na górę (gdyby strona została przesunięta).
  useEffect(() => {
    if (typeof window !== 'undefined' && window.scrollY) window.scrollTo(0, 0);
    rememberScreen(pathname);
    setErrorScreen(pathname);
  }, [pathname]);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, Nunito_800ExtraBold, RozhaOne_400Regular, Pacifico_400Regular,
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
          <View key={Platform.OS === 'web' ? 'web' : lang} style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgTop }, animation: 'fade' }} />
            <MatchCelebrationHost />
          </View>
          {!openWhileOffline(pathname) && offline ? <OfflineScreen /> : null}
          {/* Do czasu sprawdzenia, czy strona działa, i do gotowości pierwszego ekranu – samo tło, potem płynne wyłonienie. */}
          <StartCurtain hold={!openWhileOffline(pathname) && offline === null} />
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
