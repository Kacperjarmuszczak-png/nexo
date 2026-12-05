import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { Button } from './Button';
import { T } from './Text';

/**
 * Wspólny czat testerów (3.12.2026) – ta sama rozmowa na stronie /testy i w panelu. `me` = kto patrzy:
 * moje wiadomości po prawej (serwer oznacza je `mine`), przy cudzych imię autora (moderator to „Nexo”).
 */
/**
 * Moderacja w panelu (`muted` – numery wyciszonych z zapisu): pod każdą wiadomością zawsze widoczne „Usuń” i przy testerach
 * „Szczegóły osoby” (wyciszanie i reszta – w „Zarządzaniu testerami” pod zębatką). 5.12.2026: na chwilę schowane pod dotknięciem –
 * właściciel ich nie znalazł, więc wróciły na stałe.
 */
export interface ChatModeration { onDelete: (m: TesterChatMessage) => void; onDetails: (testerId: number) => void; muted: Set<number> }

/**
 * 6.12.2026: czat we własnym przewijanym okienku (wysokość ekranu bez `reserve`), od razu na najnowszych wiadomościach –
 * bez przewijania całej strony z góry na dół. Nowe wiadomości przewijają w dół, jeśli ktoś jest na dole;
 * po przewinięciu w górę przycisk „↓ Najnowsze” (albo „↓ Nowe wiadomości”) wraca na dół jednym dotknięciem.
 */
export function TesterChatList({ messages, me, moderate, onDeleteOwn, reserve = 360 }: {
  messages: TesterChatMessage[]; me: 'tester' | 'admin'; moderate?: ChatModeration;
  /** Tester (5.12.2026): dotknięcie własnej wiadomości pokazuje „Usuń” – znika u wszystkich. */
  onDeleteOwn?: (m: TesterChatMessage) => void;
  /** Ile wysokości ekranu zostaje na resztę (wyspa, nagłówek karty, pole wiadomości) – okienko czatu mieści się na ekranie. */
  reserve?: number;
}) {
  const { height } = useWindowDimensions();
  const ref = useRef<ScrollViewInstance>(null);
  const atBottom = useRef(true);
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const seenId = useRef(lastId);
  useEffect(() => {
    if (lastId === seenId.current) return;
    seenId.current = lastId;
    if (!atBottom.current) setUnseen(true);
  }, [lastId]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const bottom = contentSize.height - contentOffset.y - layoutMeasurement.height < 60;
    atBottom.current = bottom;
    setAway(!bottom);
    if (bottom) setUnseen(false);
  };
  const toBottom = (animated = true) => {
    ref.current?.scrollToEnd({ animated });
    atBottom.current = true;
    setAway(false);
    setUnseen(false);
  };
  if (!messages.length) return <T variant="muted" style={{ textAlign: 'center' }}>Nikt jeszcze nie napisał. Zacznij rozmowę!</T>;
  return (
    <View>
    <ScrollView
      ref={ref}
      style={{ maxHeight: Math.max(280, height - reserve) }}
      nestedScrollEnabled
      onScroll={onScroll}
      scrollEventThrottle={100}
      // pierwsze wczytanie i nowe wiadomości: na dół, chyba że ktoś czyta starsze
      onContentSizeChange={() => { if (atBottom.current) ref.current?.scrollToEnd({ animated: false }); }}
      accessibilityLabel="Wiadomości czatu testerów"
    >
    <View style={{ gap: space.sm, paddingRight: space.xs }}>
      {messages.map((m) => {
        const mine = m.mine ?? m.from === me;
        const nexo = m.from === 'admin';
        const isMuted = !!(moderate && m.testerId != null && moderate.muted.has(m.testerId));
        return (
          <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 2 }}>
            {!mine ? <T variant="small" style={{ fontFamily: font.semibold, fontSize: 12, color: nexo ? colors.accent : colors.textMuted, marginLeft: space.sm }}>{`${m.author ?? (nexo ? 'Nexo' : 'Tester')}${isMuted ? ' · wyciszony' : ''}`}</T> : null}
            <Pressable
              disabled={!!moderate || !(onDeleteOwn && mine)}
              onPress={() => setPicked(picked === m.id ? null : m.id)}
              accessibilityLabel={!moderate && onDeleteOwn && mine ? 'Wiadomość – dotknij, żeby zobaczyć opcje' : undefined}
              style={{ backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: m.photo ? 4 : space.lg, paddingVertical: m.photo ? 4 : space.md, borderWidth: mine ? 0 : 1, borderColor: nexo ? colors.accent : colors.glassBorder, gap: 4 }}
            >
              {m.photo ? <ChatPhoto uri={m.photo} /> : null}
              {m.body ? <T selectable style={{ color: mine ? colors.textOnAccent : colors.text, paddingHorizontal: m.photo ? space.md : 0, paddingBottom: m.photo ? space.xs : 0 }}>{m.body}</T> : null}
            </Pressable>
            {moderate ? (
              <View style={{ flexDirection: 'row', gap: space.md, alignSelf: mine ? 'flex-end' : 'flex-start', marginHorizontal: space.sm }}>
                <ModLink label="🗑 Usuń" danger onPress={() => moderate.onDelete(m)} />
                {!nexo && m.testerId != null ? <ModLink label="Szczegóły osoby" onPress={() => moderate.onDetails(m.testerId!)} /> : null}
              </View>
            ) : null}
            {!moderate && onDeleteOwn && mine && picked === m.id ? (
              <View style={{ flexDirection: 'row', alignSelf: 'flex-end', marginHorizontal: space.sm }}>
                <ModLink label="🗑 Usuń" danger onPress={() => { setPicked(null); onDeleteOwn(m); }} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
    </ScrollView>
    {away ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unseen ? 'Przewiń do nowych wiadomości' : 'Przewiń do najnowszych wiadomości'}
        onPress={() => toBottom()}
        style={{ position: 'absolute', bottom: space.sm, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: unseen ? colors.accent : colors.glassSolid, borderWidth: 1, borderColor: colors.accent }}
      >
        <T style={{ fontFamily: font.semibold, fontSize: 14, color: unseen ? colors.textOnAccent : colors.text }}>{unseen ? '↓ Nowe wiadomości' : '↓ Najnowsze'}</T>
      </Pressable>
    ) : null}
    </View>
  );
}

/** Zdjęcie w wiadomości: szerokość 220, proporcje z pliku; dotknięcie otwiera je w pełnym rozmiarze. */
function ChatPhoto({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(3 / 4);
  useEffect(() => {
    Image.getSize(uri, (w, h) => { if (w > 0 && h > 0) setRatio(Math.min(2, Math.max(0.5, w / h))); }, () => undefined);
  }, [uri]);
  const open = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(uri, '_blank', 'noopener');
    else void Linking.openURL(uri);
  };
  return (
    <Pressable onPress={open} accessibilityRole="imagebutton" accessibilityLabel="Zdjęcie – otwórz w pełnym rozmiarze">
      <Image source={{ uri }} style={{ width: 220, aspectRatio: ratio, borderRadius: radius.md - 2, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel="Zdjęcie z czatu" />
    </Pressable>
  );
}

function ModLink({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={{ paddingVertical: 4 }}>
      <T variant="small" style={{ fontSize: 13, color: danger ? colors.danger : colors.textMuted, textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}

/** Pole wiadomości z przyciskiem „Wyślij”; od 5.12.2026 obok przycisk zdjęcia (z galerii, wysyła od razu). */
export function TesterChatInput({ onSend, onSendPhoto, placeholder = 'Napisz do wszystkich' }: { onSend: (text: string) => Promise<void>; onSendPhoto?: (uri: string) => Promise<void>; placeholder?: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const pickPhoto = async () => {
    if (!onSendPhoto || photoBusy) return;
    setPhotoError(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, exif: false });
    if (res.canceled || !res.assets?.[0]) return;
    setPhotoBusy(true);
    try {
      await onSendPhoto(res.assets[0].uri);
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Nie udało się wysłać zdjęcia.');
    } finally {
      setPhotoBusy(false);
    }
  };
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      await onSend(body);
      setText('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 4 }}>
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
      {onSendPhoto ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel="Wyślij zdjęcie" onPress={pickPhoto} disabled={photoBusy}
          style={{ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, opacity: photoBusy ? 0.5 : 1 }}
        >
          <T style={{ fontSize: 20 }}>{photoBusy ? '…' : '📷'}</T>
        </Pressable>
      ) : null}
      <TextInput
        value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={colors.textMuted} multiline maxLength={2000}
        accessibilityLabel="Treść wiadomości"
        style={{ flex: 1, minHeight: MIN_TOUCH, maxHeight: 112, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingVertical: 10, fontFamily: font.regular, fontSize: 16 }}
      />
      <Button title="Wyślij" onPress={send} loading={busy} disabled={!text.trim()} style={{ paddingHorizontal: space.lg }} />
    </View>
    {photoError ? <T variant="small" style={{ color: colors.danger }}>{photoError}</T> : null}
    </View>
  );
}
