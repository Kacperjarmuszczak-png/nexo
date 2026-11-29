import { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { TesterChatMessage } from '../lib/api';
import { font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GOLD_PALETTE as colors } from '../theme/palette';
import { Button } from './Button';
import { T } from './Text';

/**
 * Czat z testerem – wspólny dla strony naboru i panelu. `me` = kto patrzy (jego wiadomości po prawej).
 * Wiadomość z kodem dostępu pokazuje kartę z kodem (i u testera przycisk „Załóż konto”).
 */
export function TesterChatList({ messages, me, onCreateAccount, joined }: {
  messages: TesterChatMessage[]; me: 'tester' | 'admin'; onCreateAccount?: (code: string) => void; joined?: boolean;
}) {
  return (
    <View style={{ gap: space.sm }}>
      {messages.map((m) => {
        const mine = m.from === me;
        return (
          <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: space.sm, backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: colors.glassBorder }}>
            <T style={{ color: mine ? colors.textOnAccent : colors.text }}>{m.body}</T>
            {m.accessCode ? (
              <View style={{ gap: space.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: mine ? colors.textOnAccent : colors.accent, padding: space.md, alignItems: 'center' }}>
                <T variant="small" style={{ color: mine ? colors.textOnAccent : colors.textMuted }}>Kod dostępu</T>
                <T selectable style={{ fontFamily: font.bold, fontSize: 18, letterSpacing: 1, color: mine ? colors.textOnAccent : colors.accent }}>{m.accessCode}</T>
                {onCreateAccount ? (joined ? <T variant="small">Konto założone ✓</T> : <Button title="Załóż konto" onPress={() => onCreateAccount(m.accessCode!)} />) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Pole wiadomości z przyciskiem „Wyślij”. */
export function TesterChatInput({ onSend, placeholder = 'Napisz wiadomość' }: { onSend: (text: string) => Promise<void>; placeholder?: string }) {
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
