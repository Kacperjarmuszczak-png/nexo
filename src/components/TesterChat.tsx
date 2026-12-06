import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { Button } from './Button';
import { Icon } from './Icon';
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
              style={{ backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: m.photos?.length ? 4 : space.lg, paddingVertical: m.photos?.length ? 4 : space.md, borderWidth: mine ? 0 : 1, borderColor: nexo ? colors.accent : colors.glassBorder, gap: 4 }}
            >
              {m.photos?.length ? <ChatPhotos uris={m.photos} /> : null}
              {m.body ? <T selectable style={{ color: mine ? colors.textOnAccent : colors.text, paddingHorizontal: m.photos?.length ? space.md : 0, paddingBottom: m.photos?.length ? space.xs : 0 }}>{m.body}</T> : null}
            </Pressable>
            {moderate ? (
              <MessageActions
                alignEnd={mine}
                open={picked === m.id}
                onToggle={() => setPicked(picked === m.id ? null : m.id)}
                deleteLabel={DEL === 'B' ? 'Usuń dla wszystkich' : DEL === 'C' ? 'Usuń z czatu' : 'Usuń wiadomość'}
                onDelete={() => { setPicked(null); moderate.onDelete(m); }}
                onDetails={!nexo && m.testerId != null ? () => moderate.onDetails(m.testerId!) : undefined}
              />
            ) : null}
            {!moderate && onDeleteOwn && mine && picked === m.id ? (
              <MessageActions alignEnd open onToggle={() => setPicked(null)} own
                deleteLabel={DEL === 'B' ? 'Cofnij wysłanie' : DEL === 'C' ? 'Usuń z czatu' : 'Usuń wiadomość'}
                onDelete={() => { setPicked(null); onDeleteOwn(m); }} />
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

const openPhoto = (uri: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(uri, '_blank', 'noopener');
  else void Linking.openURL(uri);
};

/**
 * Zdjęcia w wiadomości: jedno – szerokość 220 i proporcje z pliku; kilka – kafelki 2 w rzędzie.
 * Dotknięcie otwiera zdjęcie w pełnym rozmiarze.
 */
function ChatPhotos({ uris }: { uris: string[] }) {
  const [ratio, setRatio] = useState(3 / 4);
  const single = uris.length === 1 ? uris[0] : null;
  useEffect(() => {
    if (single) Image.getSize(single, (w, h) => { if (w > 0 && h > 0) setRatio(Math.min(2, Math.max(0.5, w / h))); }, () => undefined);
  }, [single]);
  if (single) {
    return (
      <Pressable onPress={() => openPhoto(single)} accessibilityRole="imagebutton" accessibilityLabel="Zdjęcie – otwórz w pełnym rozmiarze">
        <Image source={{ uri: single }} style={{ width: 220, aspectRatio: ratio, borderRadius: radius.md - 2, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel="Zdjęcie z czatu" />
      </Pressable>
    );
  }
  return (
    <View style={{ width: 220, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {uris.map((uri, i) => (
        <Pressable key={uri} onPress={() => openPhoto(uri)} accessibilityRole="imagebutton" accessibilityLabel={`Zdjęcie ${i + 1} z ${uris.length} – otwórz w pełnym rozmiarze`}>
          <Image source={{ uri }} style={{ width: 108, height: 108, borderRadius: radius.md - 4, backgroundColor: colors.glass }} resizeMode="cover" />
        </Pressable>
      ))}
    </View>
  );
}

/** Wariant akcji pod wiadomością (propozycje A–C, 6.12.2026). */
const DEL: 'A' | 'B' | 'C' = (process.env.EXPO_PUBLIC_DEL as 'A' | 'B' | 'C' | undefined) ?? 'A';

function MessageActions({ alignEnd, open, onToggle, deleteLabel, onDelete, onDetails, own = false }: {
  alignEnd: boolean; open: boolean; onToggle: () => void; deleteLabel: string; onDelete: () => void; onDetails?: () => void; own?: boolean;
}) {
  const row = { flexDirection: 'row' as const, flexWrap: 'nowrap' as const, gap: space.sm, alignSelf: alignEnd ? 'flex-end' as const : 'flex-start' as const, marginHorizontal: space.sm, alignItems: 'center' as const };
  if (DEL === 'A') {
    return (
      <View style={row}>
        <Chip icon="trash" label={deleteLabel} onPress={onDelete} />
        {onDetails ? <Chip icon="person" label="Szczegóły osoby" onPress={onDetails} /> : null}
      </View>
    );
  }
  if (DEL === 'B') {
    return (
      <View style={row}>
        <Plain label={deleteLabel} onPress={onDelete} />
        {onDetails ? <><T variant="small" style={{ color: colors.textMuted, fontSize: 13 }}>·</T><Plain label="Szczegóły osoby" onPress={onDetails} /></> : null}
      </View>
    );
  }
  // C: „⋯” rozwija małe menu
  if (!open && !own) {
    return <View style={row}><Chip icon="more" label="Opcje" onPress={onToggle} /></View>;
  }
  return (
    <View style={[row, { padding: 4, borderRadius: 14, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder, gap: 2 }]}>
      <MenuItem icon="trash" label={deleteLabel} danger onPress={onDelete} />
      {onDetails ? <MenuItem icon="person" label="Szczegóły osoby" onPress={onDetails} /> : null}
      <MenuItem icon="x" label="Anuluj" onPress={onToggle} />
    </View>
  );
}

function Chip({ icon, label, onPress }: { icon: 'trash' | 'person' | 'more'; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: colors.glassBorder }}>
      <Icon name={icon} size={14} color={colors.textMuted} />
      <T variant="small" style={{ fontSize: 12.5, color: colors.textMuted }}>{label}</T>
    </Pressable>
  );
}

function Plain({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={{ paddingVertical: 4 }}>
      <T variant="small" style={{ fontSize: 13, color: colors.textMuted }}>{label}</T>
    </Pressable>
  );
}

function MenuItem({ icon, label, onPress, danger = false }: { icon: 'trash' | 'person' | 'x'; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 10 }}>
      <Icon name={icon} size={14} color={danger ? colors.danger : colors.textMuted} />
      <T variant="small" style={{ fontSize: 12.5, color: danger ? colors.danger : colors.text }}>{label}</T>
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

/** Najwyżej tyle zdjęć w jednej wiadomości (tak samo na serwerze: GROUP_PHOTOS). */
const MAX_PHOTOS = 6;
/** Jedna wysokość dla aparatu, pola i „Wyślij” (6.12.2026) – wszystko w jednej linii. */
const ROW_H = MIN_TOUCH + 8;

/**
 * Pole wiadomości z przyciskiem „Wyślij”. Zdjęcia (6.12.2026): 📷 dodaje zdjęcia z galerii do podglądu nad polem
 * (miniatury z ×, najwyżej 6) – nic nie wysyła się samo; można dopisać tekst i dopiero „Wyślij” wysyła całość jako jedną wiadomość.
 */
export function TesterChatInput({ onSend, photos: withPhotos = false, placeholder = 'Wiadomość…' }: {
  onSend: (text: string, photos: string[]) => Promise<void>;
  /** Przycisk 📷 i podgląd wybranych zdjęć. */
  photos?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputH, setInputH] = useState(ROW_H);
  const pickPhotos = async () => {
    if (busy || picked.length >= MAX_PHOTOS) return;
    setError(null);
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.9, exif: false, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - picked.length,
    });
    if (res.canceled || !res.assets?.length) return;
    setPicked((now) => [...now, ...res.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
  };
  const ready = !!text.trim() || picked.length > 0;
  const send = async () => {
    if (!ready || busy) return;
    setError(null);
    setBusy(true);
    try {
      await onSend(text.trim(), picked);
      setText('');
      setPicked([]);
      setInputH(ROW_H);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się wysłać wiadomości.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space.sm }}>
    {picked.length ? (
      <View accessibilityLabel={`Wybrane zdjęcia: ${picked.length}`} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassSolid, padding: space.sm, gap: 6 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingTop: 6, paddingRight: 6 }}>
          {picked.map((uri, i) => (
            <View key={uri}>
              <Image source={{ uri }} style={{ width: 72, height: 72, borderRadius: radius.sm, backgroundColor: colors.glass }} resizeMode="cover" accessibilityLabel={`Wybrane zdjęcie ${i + 1}`} />
              <Pressable
                accessibilityRole="button" accessibilityLabel={`Usuń zdjęcie ${i + 1} z wiadomości`} hitSlop={8} disabled={busy}
                onPress={() => setPicked((now) => now.filter((u) => u !== uri))}
                style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassSolid, borderWidth: 1, borderColor: colors.glassBorder }}
              >
                <T style={{ fontSize: 13, lineHeight: 16, color: colors.text }}>✕</T>
              </Pressable>
            </View>
          ))}
          {picked.length < MAX_PHOTOS ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Dodaj kolejne zdjęcia" onPress={pickPhotos} disabled={busy}
              style={{ width: 72, height: 72, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ fontSize: 24, color: colors.textMuted }}>+</T>
            </Pressable>
          ) : null}
        </ScrollView>
        <T variant="small" style={{ fontSize: 12 }}>{`${picked.length === 1 ? '1 zdjęcie' : `${picked.length} zdjęcia`} (najwyżej ${MAX_PHOTOS}) · dopisz tekst, jeśli chcesz, i dotknij „Wyślij”`}</T>
      </View>
    ) : null}
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
      {withPhotos ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel="Dodaj zdjęcia" onPress={pickPhotos} disabled={busy || picked.length >= MAX_PHOTOS}
          style={{ width: ROW_H, height: ROW_H, borderRadius: ROW_H / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: picked.length ? colors.accent : colors.glassBorder, backgroundColor: colors.glass, opacity: busy || picked.length >= MAX_PHOTOS ? 0.5 : 1 }}
        >
          {/* 6.12.2026: rysowany złoty aparat (linie) zamiast emotki */}
          <Icon name="camera" size={24} color={colors.accent} strokeWidth={1.7} />
        </Pressable>
      ) : null}
      <TextInput
        value={text} onChangeText={setText} placeholder={picked.length ? 'Dodaj tekst…' : placeholder} placeholderTextColor={colors.textMuted} multiline maxLength={2000}
        // web: pole rośnie razem z tekstem (od jednej linii – równo z aparatem i „Wyślij”), do maxHeight
        numberOfLines={1}
        onContentSizeChange={(e) => setInputH(Math.min(120, Math.max(ROW_H, Math.ceil(e.nativeEvent.contentSize.height))))}
        accessibilityLabel="Treść wiadomości"
        style={{ flex: 1, height: inputH, minHeight: ROW_H, maxHeight: 120, borderRadius: ROW_H / 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingTop: 15, paddingBottom: 13, fontFamily: font.regular, fontSize: 16, lineHeight: 22 }}
      />
      <Button title="Wyślij" onPress={send} loading={busy} disabled={!ready} style={{ paddingHorizontal: space.lg, height: ROW_H, minHeight: ROW_H }} />
    </View>
    {error ? <T variant="small" style={{ color: colors.danger }}>{error}</T> : null}
    </View>
  );
}
