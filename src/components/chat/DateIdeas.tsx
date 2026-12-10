import { Modal, Pressable, View } from 'react-native';
import { Button } from '../Button';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { colors, font, radius, space } from '../../theme/tokens';
import type { DateIdea } from '../../../shared/dateIdeas';
import { t } from '../../i18n';

/** Pigułka nad polem wiadomości (obok „Pytanie dnia”), gdy rozmowa już trwa. */
export function DateIdeaPill({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Pomysł na randkę od Nexo')}
      style={({ pressed }) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: pressed ? colors.glassStrong : colors.glass, borderWidth: 1, borderColor: colors.glassBorder })}>
      <T style={{ fontSize: 14 }}>💡</T>
      <T style={{ fontSize: 13, lineHeight: 18, fontFamily: font.semibold }}>{t('Pomysł na randkę')}</T>
    </Pressable>
  );
}

/** Tekst propozycji wpisywany do pola (nie wysyła się sam). */
export function ideaMessage(i: DateIdea): string {
  return t('Mam pomysł na pierwsze spotkanie: {title}. {text} Co Ty na to?', { title: t(i.title).toLowerCase(), text: t(i.text) });
}

/**
 * „Pierwsza randka od Nexo” (10.12.2026): 3 pomysły z tego, co macie wspólnego. „Zaproponuj w rozmowie” wpisuje propozycję do pola,
 * „Umówione – Idę na randkę” otwiera zapis spotkania z podpowiedzią miejsca (bezpieczeństwo: ktoś zaufany wie, gdzie jesteś).
 */
export function DateIdeasSheet({ visible, name, ideas, onPropose, onPlan, onClose }: {
  visible: boolean; name: string; ideas: DateIdea[]; onPropose: (text: string) => void; onPlan: (place: string) => void; onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end', padding: space.lg }} onPress={onClose}>
        <Pressable onPress={() => undefined}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="label">{t('Pierwsza randka od Nexo')}</T>
            <T style={{ fontFamily: font.bold, fontSize: 22, lineHeight: 28 }}>{t('Pomysły dla Ciebie i {name}', { name })}</T>
            <T variant="small">{t('Z Waszych wspólnych zainteresowań i odpowiedzi z quizu. Zawsze w miejscu publicznym.')}</T>
            {ideas.map((i) => (
              <View key={i.title} style={{ gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, padding: space.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <T style={{ fontSize: 22 }}>{i.emoji}</T>
                  <T style={{ fontFamily: font.bold, fontSize: 16, flex: 1 }}>{t(i.title)}</T>
                </View>
                <T style={{ fontSize: 14, lineHeight: 20, color: colors.textMuted }}>{t(i.text)}</T>
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Button title={t('Zaproponuj')} onPress={() => onPropose(ideaMessage(i))} style={{ flex: 1, minHeight: 40 }} />
                  <Button title={t('Umówione')} variant="secondary" onPress={() => onPlan(t(i.place))} style={{ flex: 1, minHeight: 40 }} />
                </View>
              </View>
            ))}
            <T variant="small">{t('„Umówione” otwiera „Idę na randkę” – wyślesz miejsce i godzinę komuś zaufanemu.')}</T>
            <Button title={t('Zamknij')} variant="ghost" onPress={onClose} />
          </GlassCard>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
