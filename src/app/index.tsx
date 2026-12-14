import { useIsFocused, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { START_LENS, StartLens } from '../components/StartLens';
import { T } from '../components/Text';
import { Footer, Screen } from '../components/ui';
import { DEMO_MODE } from '../lib/config';
import { routeFor } from '../lib/routing';
import { screenToRestore } from '../lib/lastScreen';
import { useSession } from '../lib/session';
import { openOwnApp } from '../lib/webManifest';
import { colors, font, space } from '../theme/tokens';
import { t } from '../i18n';

/** 1. Start: RANDKI, monogram 2×2, „Ktoś, kto ma podobnie.” */
export default function Start() {
  const router = useRouter();
  const { me, loading } = useSession();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  // Rozmiary liczone z szerokości ekranu, żeby nic nie wychodziło poza wąski telefon.
  const content = Math.min(width, 520) - 2 * space.lg;
  const randki = Math.min(56, Math.floor(content / 6.2));
  const headline = Math.min(32, Math.floor(content / 11));

  // Tylko gdy start jest na wierzchu – inaczej każde odświeżenie sesji przerzucałoby z innych ekranów.
  useEffect(() => {
    if (!focused || loading || !me) return;
    // Po ponownym uruchomieniu (iPhone zamknął aplikację w tle) – powrót do ostatniego ekranu, np. czatu.
    const back = me.onboardingStep === 'done' && me.status === 'active' ? screenToRestore() : null;
    router.replace((back ?? routeFor(me)) as Href);
  }, [focused, loading, me, router]);

  // Start (6.12.2026, z nagrania właściciela): dopóki sesja się wczytuje albo zalogowany jest przekierowywany,
  // samo tło – inaczej przez chwilę migał ekran „Zaczynamy / Mam już konto”.
  if (loading || me) return <Screen scroll={false}>{null}</Screen>;

  const buttons = (
    <>
      <Button title={t('Zaczynamy')} onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'signup' } })} />
      <Button title={t('Mam już konto')} variant="secondary" onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'login' } })} />
      <Button title={t('Zapisz się do testów')} variant="ghost" onPress={() => openOwnApp('/testy', router.push)} />
      {DEMO_MODE ? <T variant="small" style={{ textAlign: 'center', color: colors.accent2 }}>{t('Wersja demo · dane tylko na tym urządzeniu')}</T> : null}
      <Footer />
    </>
  );

  // Web (14.12.2026): szklana kula wyciągana palcem z dołu, potem „Poznaj nexo.” i przyciski.
  if (START_LENS) return <StartLens>{buttons}</StartLens>;

  return (
    <Screen style={{ flexGrow: 1, justifyContent: 'center' }} footer={buttons}>
      <View style={{ alignItems: 'center', gap: space.xl }}>
        <T
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={{ fontFamily: font.black, fontSize: randki, lineHeight: Math.round(randki * 1.2), letterSpacing: randki * 0.14, color: colors.text, textAlign: 'center', maxWidth: content }}
        >
          {t('RANDKI')}
        </T>
        <Logo size={Math.min(132, Math.floor(content * 0.4))} />
        <T maxFontSizeMultiplier={1.2} style={{ fontFamily: font.bold, fontSize: headline, lineHeight: headline * 1.2, color: colors.text, textAlign: 'center', maxWidth: content }}>
          {t('Ktoś, kto ma podobnie.')}
        </T>
        <T variant="muted" maxFontSizeMultiplier={1.3} style={{ textAlign: 'center', maxWidth: Math.min(320, content) }}>
          {t('Podobne wartości, poczucie humoru i tempo poznawania się. Za darmo, bez ocen, bez płatnych funkcji.')}
        </T>
      </View>
    </Screen>
  );
}
