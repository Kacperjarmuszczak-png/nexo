import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { MediaThumb } from '../../components/MediaThumb';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Footer, Screen } from '../../components/ui';
import { api, toNexoError, type FeedbackKind, type FeedbackMedia } from '../../lib/api';
import { APP_VERSION, FEEDBACK_KINDS, mediaRequired, PLATFORM } from '../../lib/feedback';
import { useSession } from '../../lib/session';
import { space } from '../../theme/tokens';
import { TESTY_PALETTE as colors, PaletteProvider } from '../../theme/palette';
import { t } from '../../i18n';

/**
 * Zgłoszenie błędu / pomysłu (tylko testerzy). Wymagany opis (min. 10 znaków); przy błędzie także co najmniej
 * jedno zdjęcie albo nagranie ekranu (do 3 plików; nagranie do 50 MB). Pomysł czy pytanie – pliki opcjonalne.
 */
export default function Feedback() {
  return <PaletteProvider value={colors}><FeedbackInner /></PaletteProvider>;
}

function FeedbackInner() {
  const router = useRouter();
  const { me } = useSession();
  // Otwarte z wyspy („Zgłoś błąd”): ekran i godzina, z których przyszło zgłoszenie (dopisywane do opisu).
  const params = useLocalSearchParams<{ ekran?: string; czas?: string }>();
  const from = typeof params.ekran === 'string' && params.ekran.startsWith('/') && params.ekran !== '/menu/feedback' ? params.ekran : null;
  const at = Number(params.czas) || 0;
  const atLabel = at ? new Date(at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '';
  const fromNote = from ? `[ekran: ${from}${atLabel ? ` · ${atLabel}` : ''}]` : '';
  const [kind, setKind] = useState<FeedbackKind>('blad');
  const [message, setMessage] = useState('');
  const contact = '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [media, setMedia] = useState<FeedbackMedia[]>([]);
  // Zgłoszenia tylko od testerów: zalogowane konto albo zapis do testów na tym urządzeniu.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    api.canReport().then(setAllowed).catch(() => setAllowed(false));
  }, [me]);

  const addMedia = async () => {
    setError(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.9, exif: false, allowsMultipleSelection: true, selectionLimit: 3 - media.length, videoMaxDuration: 180 });
    if (res.canceled) return;
    const picked = res.assets.map((a) => ({ uri: a.uri, video: a.type === 'video' || !!a.mimeType?.startsWith('video'), size: a.fileSize ?? 0 }));
    if (picked.some((p) => p.video && p.size > 50 * 1024 * 1024)) setError(t('Nagranie jest za duże (najwyżej 50 MB) – skróć je albo nagraj sam fragment z błędem.'));
    setMedia((m) => [...m, ...picked.filter((p) => !(p.video && p.size > 50 * 1024 * 1024)).map(({ uri, video }) => ({ uri, video }))].slice(0, 3));
  };
  const back = (): void => (router.canGoBack() ? router.back() : router.replace('/testy'));
  const needMedia = mediaRequired(kind);
  const ready = message.trim().length >= 10 && (!needMedia || media.length > 0);

  const send = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.submitFeedback({ kind, message: fromNote ? `${message.trim()}\n\n${fromNote}` : message, contactEmail: contact, platform: PLATFORM, appVersion: APP_VERSION }, media);
      setSent(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (allowed === false) {
    return (
      <Screen header="Zgłoś błąd" footer={<><Button title={t('Zapisz się do testów')} onPress={() => router.replace('/testy')} /><Button title={t('Wróć')} variant="ghost" onPress={() => back()} /></>}>
        <T variant="title" accessibilityRole="header">{t('Tylko dla testerów.')}</T>
        <T variant="muted">{t('Błędy przyjmujemy od osób zapisanych do testów. Zapisz się – zajmie to minutę – a potem wyślij zgłoszenie ze zrzutem albo nagraniem ekranu.')}</T>
        <T variant="small">{t('Masz już konto w Nexo? Zaloguj się, a zgłoszenia będą działać od razu.')}</T>
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen header="Zgłoś błąd" footer={<><Button title={t('Wróć')} onPress={() => back()} /><Footer /></>}>
        <T variant="title" accessibilityRole="header">{t('Dzięki.')}</T>
        <T variant="muted">{t('Zgłoszenie trafiło do nas. Czytamy każde – jeśli będziemy mieć pytania, napiszemy na czacie testerów.')}</T>
        <Button title={t('Wyślij kolejne')} variant="secondary" onPress={() => { setMessage(''); setMedia([]); setSent(false); }} />
      </Screen>
    );
  }

  return (
    <Screen
      header="Zgłoś błąd"
      footer={<><Button title={t('Wyślij zgłoszenie')} loading={busy || allowed === null} disabled={!ready} onPress={send} /><Button title={t('Wróć')} variant="ghost" onPress={() => back()} /></>}
    >
      <T variant="title" accessibilityRole="header">{t('Coś nie działa? Masz pomysł?')}</T>
      <T variant="muted">{t('Opisz błąd i dołącz zrzut lub nagranie ekranu – przy błędzie to wymagane. Pomysł albo pytanie możesz wysłać bez plików. Jeśli chodzi o zachowanie konkretnej osoby, użyj „Zgłoś” w rozmowie.')}</T>
      <GlassCard style={{ gap: space.md }}>
        <T variant="label">{t('Czego dotyczy')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {FEEDBACK_KINDS.map((k) => <Chip key={k.id} small label={t(k.label)} selected={kind === k.id} onPress={() => setKind(k.id)} />)}
        </View>
        <Field label={t('Opis (wymagany)')} multiline maxLength={2000} value={message} onChangeText={setMessage} placeholder={t('Co się stało? Na którym ekranie? Co robisz, żeby to powtórzyć?')} hint={message.trim().length > 0 && message.trim().length < 10 ? t('Jeszcze kilka słów – co najmniej 10 znaków.') : undefined} />
        <T variant="label">{needMedia ? t('Zdjęcia lub nagrania ekranu (wymagane, 1–3)') : t('Zdjęcia lub nagrania ekranu (opcjonalnie, do 3)')}</T>
        <T variant="small">{t('Zrzut ekranu albo nagranie ekranu z telefonu (nagranie do 50 MB).')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {media.map((m, i) => (
            <View key={m.uri} style={{ gap: 2 }}>
              <MediaThumb uri={m.uri} video={m.video} label={t(m.video ? 'Usuń nagranie {n}' : 'Usuń zdjęcie {n}', { n: i + 1 })} onPress={() => setMedia((list) => list.filter((x) => x.uri !== m.uri))} />
              <T variant="small" style={{ textAlign: 'center' }}>{t('Usuń')}</T>
            </View>
          ))}
          {media.length < 3 ? <Button title={t('+ Dodaj')} variant="secondary" onPress={addMedia} style={{ minHeight: 112, width: 112, paddingHorizontal: space.sm, borderRadius: 12 }} /> : null}
        </View>
        {from ? <T variant="small">{t('Zgłoszenie z ekranu {screen}, otwarte o {time}.', { screen: from, time: atLabel })}</T> : null}
        <T variant="small">{t('Dołączymy też: {info}. Nic więcej.', { info: `${PLATFORM}${APP_VERSION ? `, ${t('wersja')} ${APP_VERSION}` : ''}` })}</T>
      </GlassCard>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
