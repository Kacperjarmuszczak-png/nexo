import {
  PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlowBackground } from '../components/GlowBackground';
import { SessionProvider } from '../lib/session';
import { installWebAutoUpdate } from '../lib/webAutoUpdate';
import { installWebViewportFix } from '../lib/webViewportFix';
import { colors } from '../theme/tokens';

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => installWebViewportFix(), []);
  useEffect(() => installWebAutoUpdate(), []);
  // Po każdej zmianie ekranu na webie też wracamy na górę (gdyby strona została przesunięta).
  useEffect(() => {
    if (typeof window !== 'undefined' && window.scrollY) window.scrollTo(0, 0);
  }, [pathname]);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_200ExtraLight, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, Nunito_800ExtraBold,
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
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
