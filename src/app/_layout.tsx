import { Inter_200ExtraLight, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_900Black, useFonts } from '@expo-google-fonts/inter';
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
  const [fontsLoaded] = useFonts({ Inter_200ExtraLight, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_900Black });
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
