import { Icon } from '../Icon';
import { Pressable, View } from 'react-native';
import { SheetModal } from '../SheetModal';
import { Button } from '../Button';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { colors, font, radius, space } from '../../theme/tokens';
import type { DateIdea } from '../../../shared/dateIdeas';
import { t } from '../../i18n';

/** Pigułka obok „Pytanie dnia” (od 11.12.2026 pod wyspą czatu, szkło z rozmyciem), gdy rozmowa już trwa. */
export function DateIdeaPill({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Pomysł na randkę od Nexo')} style={({ pressed }) => (pressed ? { transform: [{ scale: 0.96 }] } : null)}>
      <GlassCard padded={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill }}>
        <Icon name="bulb" size={16} />
        <T style={{ fontSize: 15, lineHeight: 19, fontFamily: font.semibold }}>{t('Pomysł na randkę')}</T>
      </GlassCard>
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
    <SheetModal visible={visible} onRequestClose={onClose} dim={0.75}>
      <Pressable style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }} onPress={onClose}>
        <Pressable onPress={() => undefined}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="label">{t('Pierwsza randka od Nexo')}</T>
            <T style={{ fontFamily: font.bold, fontSize: 22, lineHeight: 28 }}>{t('Pomysły dla Ciebie i {name}', { name })}</T>
            <T variant="small">{t('Z Waszych wspólnych zainteresowań i odpowiedzi z quizu. Zawsze w miejscu publicznym.')}</T>
            {ideas.map((i) => (
              <View key={i.title} style={{ gap: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, padding: space.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <T style={{ fontSize: 22 }}>{i.emoji}</T>
                  <T style={{ fontFamily: font.bold, fontSize: 17, flex: 1 }}>{t(i.title)}</T>
                </View>
                <T style={{ fontSize: 15, lineHeight: 21, color: colors.textMuted }}>{t(i.text)}</T>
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
    </SheetModal>
  );
}
