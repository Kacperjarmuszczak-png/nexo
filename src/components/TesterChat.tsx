import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE, usePalette } from '../theme/palette';
import { Icon } from './Icon';
import { LinearGradient } from './Gradient';
import { T } from './Text';

/**
 * Wspólny czat testerów (3.12.2026) – ta sama rozmowa na stronie /testy i w panelu. `me` = kto patrzy:
 * moje wiadomości po prawej (serwer oznacza je `mine`), przy cudzych imię autora (moderator to „Nexo”).
 */
/**
 * Moderacja w panelu (`muted` – numery wyciszonych z zapisu): pod każdą wiadomością zawsze widoczna pigułka „⋯ Opcje”
 * (od 6.12.2026, wcześniej czerwone „🗑 Usuń”) – menu „Usuń z czatu”, przy testerach „Szczegóły osoby” (wyciszanie i reszta –
 * w „Zarządzaniu testerami” pod zębatką), „Anuluj”.
 */
export interface ChatModeration { onDelete: (m: TesterChatMessage) => void; onDetails: (testerId: number) => void; muted: Set<number> }

/**
 * 6.12.2026: czat we własnym przewijanym okienku (wysokość ekranu bez `reserve`), od razu na najnowszych wiadomościach –
 * bez przewijania całej strony z góry na dół. Nowe wiadomości przewijają w dół, jeśli ktoś jest na dole;
 * po przewinięciu w górę przycisk „↓ Najnowsze” (albo „↓ Nowe wiadomości”) wraca na dół jednym dotknięciem.
 */
/** Szerokość zdjęć w wiadomości (zdjęcie stoi samo, tekst w dymku pod nim – jak w Messengerze). */
const PHOTO_W = 220;
const AVATAR = 28;
/** Wiadomości od Nexo (10.12.2026, prośba właściciela): złota ramka, złote kółko „n” i złoty podpis – wszędzie, także na różowym /testy. */
const GOLD = GOLD_PALETTE.accent;
const GOLD_LIGHT = GOLD_PALETTE.accent2;
/** Seria wiadomości jednej osoby: najwyżej 5 min odstępu; po 30 min przerwy – godzina na środku. */
const RUN_MS = 5 * 60_000;
const BREAK_MS = 30 * 60_000;
const at = (m: TesterChatMessage) => new Date(m.createdAt).getTime() || 0;
const sameRun = (a: TesterChatMessage, b: TesterChatMessage, me: 'tester' | 'admin') =>
  (a.mine ?? a.from === me) === (b.mine ?? b.from === me) && a.from === b.from && (a.author ?? '') === (b.author ?? '') && at(b) - at(a) <= RUN_MS;
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
/** „14:05”, „wczoraj 9:30”, „3 gru 14:05” – godzina między seriami. */
function stamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(today) - day(d)) / 86400000);
  if (diff === 0) return hm;
  if (diff === 1) return `wczoraj ${hm}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hm}`;
}
/** Sama emotka (1–3) – duża, bez dymka. */
function bigEmoji(body: string): boolean {
  const t = body.trim();
  if (!t || t.length > 24 || !/^[\p{Extended_Pictographic}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}\s]+$/u.test(t)) return false;
  return (t.match(/\p{Extended_Pictographic}/gu)?.length ?? 0) <= 3;
}

/** Kółko z inicjałem przy ostatniej wiadomości serii (Nexo – złote „n”). Też na liście czatów na /testy. */
export function Avatar({ name, nexo, size = AVATAR, group = false }: { name: string; nexo: boolean; size?: number; group?: boolean }) {
  const colors = usePalette();
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: nexo ? GOLD : group ? colors.accent : colors.glassStrong, borderWidth: nexo || group ? 0 : 1, borderColor: colors.glassBorder }}>
      {nexo || group ? <LinearGradient colors={nexo ? [GOLD_LIGHT, GOLD] : [colors.accent2, colors.accent]} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
      {group ? <Icon name="chat" size={size * 0.48} color={colors.textOnAccent} strokeWidth={2} />
        : <T style={{ fontFamily: font.black, fontSize: size * 0.46, lineHeight: size * 0.58, color: nexo ? GOLD_PALETTE.textOnAccent : colors.text }}>{nexo ? 'n' : (name.trim()[0] ?? '?').toUpperCase()}</T>}
    </View>
  );
}

export function TesterChatList({ messages, me, moderate, onDeleteOwn, reserve = 360, fill = false }: {
  messages: TesterChatMessage[]; me: 'tester' | 'admin'; moderate?: ChatModeration;
  /** Tester (5.12.2026): dotknięcie własnej wiadomości pokazuje „Usuń” – znika u wszystkich. */
  onDeleteOwn?: (m: TesterChatMessage) => void;
  /** Ile wysokości ekranu zostaje na resztę (wyspa, nagłówek karty, pole wiadomości) – okienko czatu mieści się na ekranie. */
  reserve?: number;
  /**
   * Otwarta rozmowa na /testy (10.12.2026, z nagrania właściciela): okienko wypełnia miejsce między nagłówkiem a polem wiadomości
   * (rodzic z flex: 1) – przy klawiaturze kurczy się razem ze stroną, zamiast przewijać całą stronę.
   */
  fill?: boolean;
}) {
  const colors = usePalette();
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
    // Okienko czatu (10.12.2026, ze zrzutu właściciela): wiadomości w zaokrąglonym, lekko przyciemnionym polu –
    // przewijana treść chowa się pod jego brzegiem, a nie urywa w połowie karty.
    <View style={{ borderRadius: radius.md, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.16)', borderWidth: 1, borderColor: colors.glassBorder, ...(fill ? { flex: 1 } : null) }}>
    <ScrollView
      ref={ref}
      // web: przewijanie listy nie przechodzi dalej na stronę (iPhone z klawiaturą przesuwał wtedy całą stronę)
      style={[fill ? { flex: 1 } : { maxHeight: Math.max(280, height - reserve) }, Platform.OS === 'web' ? ({ overscrollBehavior: 'contain' } as object) : null]}
      contentContainerStyle={{ paddingHorizontal: space.sm, paddingVertical: space.md }}
      nestedScrollEnabled
      onScroll={onScroll}
      scrollEventThrottle={100}
      // pierwsze wczytanie i nowe wiadomości: na dół, chyba że ktoś czyta starsze
      onContentSizeChange={() => { if (atBottom.current) ref.current?.scrollToEnd({ animated: false }); }}
      // klawiatura zmniejsza okienko – ostatnie wiadomości zostają widoczne nad polem
      onLayout={() => { if (atBottom.current) ref.current?.scrollToEnd({ animated: false }); }}
      accessibilityLabel="Wiadomości czatu testerów"
    >
    <View>
      {messages.map((m, i) => {
        const mine = m.mine ?? m.from === me;
        const nexo = m.from === 'admin';
        const isMuted = !!(moderate && m.testerId != null && moderate.muted.has(m.testerId));
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const timeBreak = !prev || at(m) - at(prev) > BREAK_MS;
        const first = timeBreak || !sameRun(prev, m, me);
        const last = !next || at(next) - at(m) > BREAK_MS || !sameRun(m, next, me);
        // Messenger (10.12.2026): w serii jednej osoby rogi od strony autora są małe, pierwszy i ostatni dymek domykają serię.
        const big = 20, small = 5;
        const corners = mine
          ? { borderTopLeftRadius: big, borderBottomLeftRadius: big, borderTopRightRadius: first ? big : small, borderBottomRightRadius: last ? big : small }
          : { borderTopRightRadius: big, borderBottomRightRadius: big, borderTopLeftRadius: first ? big : small, borderBottomLeftRadius: last ? big : small };
        const emoji = !m.photos?.length && bigEmoji(m.body);
        const textColor = mine ? colors.textOnAccent : colors.text;
        const name = m.author ?? (nexo ? 'Nexo' : 'Tester');
        return (
          <View key={m.id} style={{ marginTop: i === 0 ? 0 : timeBreak ? space.md : first ? space.md : 2 }}>
            {timeBreak ? <T style={{ textAlign: 'center', fontFamily: font.semibold, fontSize: 11, lineHeight: 14, color: colors.textMuted, marginBottom: space.sm }}>{stamp(m.createdAt)}</T> : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: mine ? 'flex-end' : 'flex-start', gap: 6 }}>
              {!mine ? (last ? <Avatar name={name} nexo={nexo} /> : <View style={{ width: AVATAR }} />) : null}
              <View style={{ maxWidth: '78%', alignItems: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                {!mine && first ? <T style={{ fontFamily: font.semibold, fontSize: 11, lineHeight: 14, color: nexo ? GOLD_LIGHT : colors.textMuted, marginLeft: space.md }}>{nexo ? 'Nexo · zespół' : `${name}${isMuted ? ' · wyciszony' : ''}`}</T> : null}
                <View style={{ flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                <Pressable
                  disabled={!!moderate || !(onDeleteOwn && mine)}
                  onPress={() => setPicked(picked === m.id ? null : m.id)}
                  accessibilityLabel={!moderate && onDeleteOwn && mine ? 'Wiadomość – dotknij, żeby zobaczyć opcje' : undefined}
                  style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 2, flexShrink: 1 }}
                >
                  {m.photos?.length ? <ChatPhotos uris={m.photos} gold={nexo && !mine} /> : null}
                  {emoji ? <T selectable style={{ fontSize: 40, lineHeight: 48 }}>{m.body.trim()}</T> : m.body ? (
                    <View style={[{ maxWidth: '100%', overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 9, backgroundColor: mine ? colors.accent : colors.glassStrong }, nexo && !mine ? { borderWidth: 1.5, borderColor: GOLD, backgroundColor: 'rgba(212,168,87,0.14)' } : null, corners]}>
                      {mine ? <LinearGradient colors={[colors.accent2, colors.accent]} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
                      <T selectable style={{ color: textColor, fontSize: 15, lineHeight: 21 }}>{m.body}</T>
                    </View>
                  ) : null}
                </Pressable>
                {/* panel: „⋯” obok dymka jak w Messengerze (10.12.2026, wcześniej pigułka „⋯ Opcje” pod każdą wiadomością) */}
                {moderate ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Opcje wiadomości" onPress={() => setPicked(picked === m.id ? null : m.id)} hitSlop={8}
                    style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: picked === m.id ? colors.glassStrong : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: colors.glassBorder }}>
                    <Icon name="more" size={14} color={colors.textMuted} />
                  </Pressable>
                ) : null}
                </View>
                {moderate && picked === m.id ? (
                  <MessageActions
                    alignEnd={mine}
                    open
                    onToggle={() => setPicked(picked === m.id ? null : m.id)}
                    onDelete={() => { setPicked(null); moderate.onDelete(m); }}
                    onDetails={!nexo && m.testerId != null ? () => moderate.onDetails(m.testerId!) : undefined}
                  />
                ) : null}
                {!moderate && onDeleteOwn && mine && picked === m.id ? (
                  <MessageActions alignEnd open onToggle={() => setPicked(null)} own
                    onDelete={() => { setPicked(null); onDeleteOwn(m); }} />
                ) : null}
              </View>
            </View>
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
function ChatPhotos({ uris, gold = false }: { uris: string[]; gold?: boolean }) {
  const colors = usePalette();
  const [ratio, setRatio] = useState(3 / 4);
  const single = uris.length === 1 ? uris[0] : null;
  useEffect(() => {
    if (single) Image.getSize(single, (w, h) => { if (w > 0 && h > 0) setRatio(Math.min(2, Math.max(0.5, w / h))); }, () => undefined);
  }, [single]);
  if (single) {
    return (
      <Pressable onPress={() => openPhoto(single)} accessibilityRole="imagebutton" accessibilityLabel="Zdjęcie – otwórz w pełnym rozmiarze">
        <Image source={{ uri: single }} style={{ width: PHOTO_W, aspectRatio: ratio, borderRadius: 18, backgroundColor: colors.glass, ...(gold ? { borderWidth: 1.5, borderColor: GOLD } : null) }} resizeMode="cover" accessibilityLabel="Zdjęcie z czatu" />
      </Pressable>
    );
  }
  return (
    <View style={{ width: PHOTO_W, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {uris.map((uri, i) => (
        <Pressable key={uri} onPress={() => openPhoto(uri)} accessibilityRole="imagebutton" accessibilityLabel={`Zdjęcie ${i + 1} z ${uris.length} – otwórz w pełnym rozmiarze`}>
          <Image source={{ uri }} style={{ width: 108, height: 108, borderRadius: 14, backgroundColor: colors.glass, ...(gold ? { borderWidth: 1.5, borderColor: GOLD } : null) }} resizeMode="cover" />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Akcje pod wiadomością (6.12.2026, wariant C z propozycji A–C): w panelu pod każdą wiadomością mała pigułka „⋯ Opcje”,
 * po dotknięciu menu „Usuń z czatu” (czerwone), przy testerach „Szczegóły osoby” i ✕ (zamyka). Tester – po dotknięciu
 * własnej wiadomości od razu menu.
 */
function MessageActions({ alignEnd, open, onToggle, onDelete, onDetails, own = false }: {
  alignEnd: boolean; open: boolean; onToggle: () => void; onDelete: () => void; onDetails?: () => void; own?: boolean;
}) {
  const colors = usePalette();
  const row = { flexDirection: 'row' as const, gap: space.sm, alignSelf: alignEnd ? 'flex-end' as const : 'flex-start' as const, marginHorizontal: space.sm, alignItems: 'center' as const };
  if (!open && !own) {
    return (
      <View style={row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Opcje wiadomości" onPress={onToggle} hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: colors.glassBorder }}>
          <Icon name="more" size={14} color={colors.textMuted} />
          <T variant="small" style={{ fontSize: 12.5, color: colors.textMuted }}>Opcje</T>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={[row, { padding: 4, borderRadius: 14, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder, gap: 2 }]}>
      <MenuItem icon="trash" label="Usuń z czatu" danger onPress={onDelete} />
      {onDetails ? <MenuItem icon="person" label="Szczegóły osoby" onPress={onDetails} /> : null}
      <MenuItem icon="x" label="Anuluj" iconOnly onPress={onToggle} />
    </View>
  );
}

function MenuItem({ icon, label, onPress, danger = false, iconOnly = false }: { icon: 'trash' | 'person' | 'x'; label: string; onPress: () => void; danger?: boolean; iconOnly?: boolean }) {
  const colors = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      hitSlop={4} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: iconOnly ? 8 : 9, borderRadius: 10 }}>
      <Icon name={icon} size={14} color={danger ? colors.danger : colors.textMuted} />
      {iconOnly ? null : <T variant="small" numberOfLines={1} style={{ fontSize: 12.5, color: danger ? colors.danger : colors.text }}>{label}</T>}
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
  const colors = usePalette();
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
        <T variant="small" style={{ fontSize: 12 }}>{`${picked.length === 1 ? '1 zdjęcie' : `${picked.length} zdjęcia`} (najwyżej ${MAX_PHOTOS}) · dopisz tekst, jeśli chcesz, i dotknij strzałki`}</T>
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
        style={{ flex: 1, height: inputH, minHeight: ROW_H, maxHeight: 120, borderRadius: ROW_H / 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingTop: 15, paddingBottom: 13, fontFamily: font.regular, fontSize: 16, lineHeight: 22, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : null) }}
      />
      {/* Messenger (10.12.2026): okrągły przycisk ze strzałką zamiast „Wyślij” */}
      <Pressable accessibilityRole="button" accessibilityLabel="Wyślij" accessibilityState={{ disabled: !ready || busy, busy }} onPress={send} disabled={!ready || busy}
        style={{ width: ROW_H, height: ROW_H, borderRadius: ROW_H / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: ready ? colors.accent : colors.glass, borderWidth: ready ? 0 : 1, borderColor: colors.glassBorder, opacity: busy ? 0.6 : 1 }}>
        {ready ? <LinearGradient colors={[colors.accent2, colors.accent]} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        {busy ? <ActivityIndicator color={colors.textOnAccent} /> : <Icon name="send" size={22} color={ready ? colors.textOnAccent : colors.textMuted} strokeWidth={2} />}
      </Pressable>
    </View>
    {error ? <T variant="small" style={{ color: colors.danger }}>{error}</T> : null}
    </View>
  );
}
