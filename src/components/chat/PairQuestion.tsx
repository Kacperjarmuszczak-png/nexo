import { Icon } from '../Icon';
import { Pressable, View } from 'react-native';
import { SheetModal } from '../SheetModal';
import { Button } from '../Button';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { colors, font, radius, space } from '../../theme/tokens';
import { PAIR_QUESTIONS } from '../../../shared/pairQuestions.ts';
import type { PairQuestionState } from '../../lib/api';
import { t } from '../../i18n';

/**
 * Pigułka „Pytanie dnia” z kropką, gdy jeszcze nie odpowiedziano (8.12.2026). Od 11.12.2026 pod wyspą czatu –
 * krótki napis, szkło z rozmyciem (treść rozmowy przewija się pod nią); pełny stan w etykiecie dostępności.
 */
export function PairQuestionPill({ state, onPress }: { state: PairQuestionState | null; onPress: () => void }) {
  if (!state) return null;
  const both = state.mine !== null && state.theirs !== null;
  const label = state.mine === null ? t('Pytanie dnia – odpowiedz') : both ? t('Pytanie dnia – zobacz odpowiedzi') : t('Pytanie dnia – czekamy na drugą osobę');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => (pressed ? { transform: [{ scale: 0.96 }] } : null)}>
      <GlassCard padded={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill, ...(state.mine === null ? { borderColor: colors.accent } : null) }}>
        <Icon name="chat" size={16} />
        <T style={{ fontSize: 15, lineHeight: 19, fontFamily: font.semibold }}>{t('Pytanie dnia')}</T>
        {state.mine === null ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
      </GlassCard>
    </Pressable>
  );
}

/** Okienko pytania dnia: 4 odpowiedzi; po własnej widać odpowiedź drugiej osoby i można o niej napisać. */
export function PairQuestionSheet({ state, name, visible, onAnswer, onDiscuss, onClose }: {
  state: PairQuestionState | null; name: string; visible: boolean;
  onAnswer: (i: number) => void; onDiscuss: (text: string) => void; onClose: () => void;
}) {
  const q = state ? PAIR_QUESTIONS[state.index] : null;
  return (
    <SheetModal visible={visible} onRequestClose={onClose} dim={0.75}>
      <Pressable style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }} onPress={onClose}>
        <Pressable onPress={() => undefined}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="label">{t('Pytanie dnia')}</T>
            {q && state ? (
              <>
                <T style={{ fontFamily: font.bold, fontSize: 22, lineHeight: 28 }}>{t(q.question)}</T>
                {state.mine === null ? (
                  <>
                    <T variant="small">{t('Odpowiedź osoby {name} zobaczysz po swojej. Jutro nowe pytanie.', { name })}</T>
                    {q.options.map((o, i) => (
                      <Pressable key={o} onPress={() => onAnswer(i)} accessibilityRole="button"
                        style={({ pressed }) => ({ padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: pressed ? colors.glassStrong : colors.glass })}>
                        <T style={{ fontFamily: font.semibold }}>{t(o)}</T>
                      </Pressable>
                    ))}
                  </>
                ) : (
                  <>
                    <Answer who={t('Ty')} text={t(q.options[state.mine])} accent />
                    {state.theirs !== null ? (
                      <Answer who={name} text={t(q.options[state.theirs])} />
                    ) : (
                      <T variant="small">{t('{name} jeszcze nie odpowiada – damy znać.', { name })}</T>
                    )}
                    {state.theirs !== null ? (
                      <T style={{ fontFamily: font.semibold, color: state.theirs === state.mine ? colors.success : colors.accent2 }}>
                        {state.theirs === state.mine ? t('Tak samo! 🎉') : t('Inaczej – jest o czym pogadać 😉')}
                      </T>
                    ) : null}
                    <Button title={t('Napisz o tym')} variant="primary" onPress={() => onDiscuss(state.theirs !== null && state.theirs !== state.mine
                      ? t('„{answer}”? Opowiadaj! 😄', { answer: t(q.options[state.theirs]) })
                      : t('{question} Ja: {answer}', { question: t(q.question), answer: t(q.options[state.mine!]) }))} />
                  </>
                )}
              </>
            ) : <T variant="muted">…</T>}
            <Button title={t('Zamknij')} variant="ghost" onPress={onClose} />
          </GlassCard>
        </Pressable>
      </Pressable>
    </SheetModal>
  );
}

function Answer({ who, text, accent }: { who: string; text: string; accent?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: accent ? 'rgba(255,125,176,0.18)' : colors.glassStrong }}>
      <T variant="small" style={{ minWidth: 64 }}>{who}</T>
      <T style={{ flex: 1, fontFamily: font.semibold }}>{text}</T>
    </View>
  );
}
