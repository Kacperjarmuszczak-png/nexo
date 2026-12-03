import { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { Button } from './Button';
import { T } from './Text';

/**
 * Wspólny czat testerów (3.12.2026) – ta sama rozmowa na stronie /testy i w panelu. `me` = kto patrzy:
 * moje wiadomości po prawej (serwer oznacza je `mine`), przy cudzych imię autora (moderator to „Nexo”).
 */
export function TesterChatList({ messages, me }: { messages: TesterChatMessage[]; me: 'tester' | 'admin' }) {
  if (!messages.length) return <T variant="muted" style={{ textAlign: 'center' }}>Nikt jeszcze nie napisał. Zacznij rozmowę!</T>;
  return (
    <View style={{ gap: space.sm }}>
      {messages.map((m) => {
        const mine = m.mine ?? m.from === me;
        const nexo = m.from === 'admin';
        return (
          <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 2 }}>
            {!mine ? <T variant="small" style={{ fontFamily: font.semibold, fontSize: 12, color: nexo ? colors.accent : colors.textMuted, marginLeft: space.sm }}>{m.author ?? (nexo ? 'Nexo' : 'Tester')}</T> : null}
            <View style={{ backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: nexo ? colors.accent : colors.glassBorder }}>
              <T selectable style={{ color: mine ? colors.textOnAccent : colors.text }}>{m.body}</T>
            </View>
          </View>
        );
      })}
    </View>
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
