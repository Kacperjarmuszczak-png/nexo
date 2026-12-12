import { useFocusEffect, useRouter } from 'expo-router';
import { backOr } from '../../lib/nav';
import { useCallback, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { Button } from '../../components/Button';
import { ConsentsSection } from '../../components/ConsentsSection';
import { GlassCard } from '../../components/GlassCard';
import { ScreenDiagnostics } from '../../components/ScreenDiagnostics';
import { T } from '../../components/Text';
import { ErrorText, Footer, Screen, ToggleRow } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { requestPushToken } from '../../lib/push';
import { useSession } from '../../lib/session';
import { openOwnApp } from '../../lib/webManifest';
import { saveTextFile } from '../../lib/share';
import { space } from '../../theme/tokens';
import { LANGS, setLang, t, useLang, type Lang } from '../../i18n';
import { Chip } from '../../components/ui-chip';
import { WebPushCard } from '../../components/WebPushCard';
import { PasskeyCard } from '../../components/PasskeyCard';

function ask(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: t('Anuluj'), style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}

/** Menu → Ustawienia. */
export default function Settings() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [push, setPush] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [moderator, setModerator] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [breakBusy, setBreakBusy] = useState(false);
  const lang = useLang();
  // Zmiana języka: na webie przeładowanie strony (wszystkie teksty od nowa), w aplikacji – przerysowanie całości.
  const chooseLang = (l: Lang) => {
    if (l === lang) return;
    setLang(l);
    if (Platform.OS === 'web' && typeof location !== 'undefined') location.reload();
    // Serwer zapisuje nowy język przy koncie (powiadomienia w tym języku).
    else void refresh();
  };

  useFocusEffect(useCallback(() => {
    api.getConsents().then((c) => setPush(c.some((x) => x.kind === 'push'))).catch(() => undefined);
    api.admin.isModerator().then(setModerator).catch(() => undefined);
  }, []));

  const togglePush = async (on: boolean) => {
    setError(null);
    try {
      if (on) {
        const token = await requestPushToken();
        if (!token && !api.demo) {
          setError(t('Nie udało się włączyć powiadomień (wymagane fizyczne urządzenie i zgoda systemu).'));
          return;
        }
        await api.setPushEnabled(token ?? 'demo-token');
      } else {
        await api.setPushEnabled(null);
      }
      setPush(on);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  // Przerwa (10.12.2026): znikasz z Odkrywaj i nikt nowy Cię nie dostaje, rozmowy działają dalej.
  const toggleBreak = async (on: boolean) => {
    setError(null);
    setBreakBusy(true);
    try {
      await api.setBreak(on);
      await refresh();
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBreakBusy(false);
    }
  };

  // Pobierz moje dane (RODO art. 15 i 20): wszystko, co Nexo wie o koncie, w jednym pliku JSON.
  const exportData = async () => {
    setError(null);
    setExporting(true);
    try {
      const data = await api.exportMyData();
      const r = await saveTextFile(JSON.stringify(data, null, 2), 'nexo-moje-dane.json');
      if (r === 'failed') setError(t('Nie udało się zapisać pliku. Spróbuj jeszcze raz.'));
      else if (r !== 'cancelled') setExported(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setExporting(false);
    }
  };

  const newCode = () =>
    ask(t('Wygenerować nowy kod?'), t('Stary kod i klucze dostępu przestaną działać, a inne urządzenia zostaną wylogowane. Klucz dostępu możesz potem dodać od nowa.'), t('Nowy kod'), async () => {
      try {
        const code = await api.newAccountCode();
        router.push({ pathname: '/auth/code', params: { code, from: 'settings' } });
      } catch (e) {
        setError(toNexoError(e).message);
      }
    });

  const deleteAccount = () =>
    ask(t('Usunąć konto na zawsze?'), t('Usuniemy profil, zdjęcia, odpowiedzi, rozmowy i zgody. Tej operacji nie można cofnąć.'), t('Usuń konto'), async () => {
      try {
        await api.deleteAccount();
        await refresh();
        router.replace('/');
      } catch (e) {
        setError(toNexoError(e).message);
      }
    });

  return (
    <Screen header="Ustawienia">
      <T variant="title" accessibilityRole="header">{t('Ustawienia.')}</T>
      <GlassCard style={{ gap: space.xs }}>
        <T variant="label">{t('Konto')}</T>
        <T>{me?.displayName ?? '—'}</T>
        <T variant="small">{t('Logujesz się osobistym kodem konta. Zgubiony lub ktoś go poznał? Wygeneruj nowy – stary przestanie działać.')}</T>
        <Button title={t('Nowy kod konta')} variant="secondary" onPress={newCode} />
      </GlassCard>
      <PasskeyCard />
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">{t('Język · Idioma')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {LANGS.map((l) => <Chip key={l.id} label={l.label} selected={lang === l.id} onPress={() => chooseLang(l.id)} />)}
        </View>
      </GlassCard>
      <GlassCard>
        <ToggleRow label={t('Przerwa')} description={t('Znikasz z Odkrywaj i nie dostajesz nowych propozycji. Rozmowy i dopasowania zostają – możesz dalej pisać.')} value={!!me?.onBreak} disabled={breakBusy} onChange={toggleBreak} />
      </GlassCard>
      {/* Wersja webowa (12.12.2026): Web Push zamiast tokenu Expo; demo i aplikacja natywna – dawny przełącznik. */}
      {Platform.OS === 'web' && !api.demo ? <WebPushCard /> : (
        <GlassCard>
          <ToggleRow label={t('Powiadomienia')} description={t('Nowe propozycje (najwyżej co kilka godzin) i nowe czaty. Bez reklam.')} value={push} onChange={togglePush} />
        </GlassCard>
      )}
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">Nexo</T>
        <T variant="muted">{t('Nexo jest darmowe i nie ma płatnych funkcji. Nie sprzedajemy danych i nie wyświetlamy reklam. Startujemy 1 kwietnia 2027.')}</T>
      </GlassCard>
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">{t('Pomoc i testy')}</T>
        <Button title={t('Zgłoś problem lub pomysł')} variant="secondary" onPress={() => router.push('/menu/feedback')} />
        <Button title={t('Zapisz się do testów')} variant="secondary" onPress={() => openOwnApp('/testy', router.push)} />
        {moderator ? <Button title={t('Panel moderatora')} variant="secondary" onPress={() => openOwnApp('/admin', router.push)} /> : null}
      </GlassCard>
      <ConsentsSection />
      <GlassCard style={{ gap: space.sm }}>
        <T variant="label">{t('Twoje dane')}</T>
        <T variant="small">{t('Pobierz w jednym pliku wszystko, co Nexo o Tobie przechowuje: profil, odpowiedzi, gust, zgody, decyzje i Twoje wiadomości. Cudzych wiadomości w nim nie ma.')}</T>
        <Button title={exported ? t('Pobrano ✓') : t('Pobierz moje dane')} variant="secondary" loading={exporting} onPress={exportData} />
      </GlassCard>
      <ErrorText>{error}</ErrorText>
      <Button title={t('Wyloguj')} variant="secondary" onPress={async () => { await api.signOut(); await refresh(); router.replace('/'); }} />
      <Button title={t('Usuń konto na zawsze')} variant="danger" onPress={deleteAccount} />
      <T variant="small">{t('Jeśli znaleźliście się w Nexo, w rozmowie wybierz „Znaleźliśmy się”, żeby razem potwierdzić przejście na Instagram lub Messengera. Konto usuwasz tutaj.')}</T>
      <Button title={t('Wróć')} variant="ghost" onPress={() => backOr('/me')} />
      <ScreenDiagnostics />
      <Footer />
    </Screen>
  );
}
