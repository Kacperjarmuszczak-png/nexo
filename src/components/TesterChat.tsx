import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { Button } from './Button';
import { T } from './Text';

/**
 * Wspólny czat testerów (3.12.2026) – ta sama rozmowa na stronie /testy i w panelu. `me` = kto patrzy:
 * moje wiadomości po prawej (serwer oznacza je `mine`), przy cudzych imię autora (moderator to „Nexo”).
 */
/** Moderacja w panelu: usuwanie wiadomości i wyciszanie osób (`muted` – numery wyciszonych z zapisu). */
export interface ChatModeration { onDelete: (m: TesterChatMessage) => void; onMute: (m: TesterChatMessage, mute: boolean) => void; muted: Set<number> }

/**
 * 6.12.2026: czat we własnym przewijanym okienku (wysokość ekranu bez `reserve`), od razu na najnowszych wiadomościach –
 * bez przewijania całej strony z góry na dół. Nowe wiadomości przewijają w dół, jeśli ktoś jest na dole;
 * po przewinięciu w górę przycisk „↓ Najnowsze” (albo „↓ Nowe wiadomości”) wraca na dół jednym dotknięciem.
 */
export function TesterChatList({ messages, me, moderate, reserve = 360 }: {
  messages: TesterChatMessage[]; me: 'tester' | 'admin'; moderate?: ChatModeration;
  /** Ile wysokości ekranu zostaje na resztę (wyspa, nagłówek karty, pole wiadomości) – okienko czatu mieści się na ekranie. */
  reserve?: number;
}) {
  const { height } = useWindowDimensions();
  const ref = useRef<ScrollViewInstance>(null);
  const atBottom = useRef(true);
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(false);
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
            <View style={{ backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: nexo ? colors.accent : colors.glassBorder }}>
              <T selectable style={{ color: mine ? colors.textOnAccent : colors.text }}>{m.body}</T>
            </View>
            {moderate ? (
              <View style={{ flexDirection: 'row', gap: space.md, alignSelf: mine ? 'flex-end' : 'flex-start', marginHorizontal: space.sm }}>
                <ModLink label="Usuń" onPress={() => moderate.onDelete(m)} />
                {!nexo && m.testerId != null ? <ModLink label={isMuted ? 'Przywróć pisanie' : 'Wycisz'} onPress={() => moderate.onMute(m, !isMuted)} /> : null}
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

function ModLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={{ paddingVertical: 4 }}>
      <T variant="small" style={{ fontSize: 12, color: colors.textMuted, textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}

/** Pole wiadomości z przyciskiem „Wyślij”. */
export function TesterChatInput({ onSend, placeholder = 'Napisz do wszystkich' }: { onSend: (text: string) => Promise<void>; placeholder?: string }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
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
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' }}>
      <TextInput
        value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={colors.textMuted} multiline maxLength={2000}
        accessibilityLabel="Treść wiadomości"
        style={{ flex: 1, minHeight: MIN_TOUCH, maxHeight: 112, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingVertical: 10, fontFamily: font.regular, fontSize: 16 }}
      />
      <Button title="Wyślij" onPress={send} loading={busy} disabled={!text.trim()} style={{ paddingHorizontal: space.lg }} />
    </View>
  );
}
