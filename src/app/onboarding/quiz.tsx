import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { reducedMotion } from '../../lib/motion';
import { T } from '../../components/Text';
import { Chip, ErrorText, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { MAX_TAGS, QUIZ, TAGS } from '../../lib/matching';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

/** 2. Quiz – 10 pytań + zainteresowania. Też dla kont z odpowiedziami na dawne pytania (quizOutdated) – wtedy od zera, z zapowiedzią. */
export default function Quiz() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [answers, setAnswers] = useState<(number | null)[]>(() => (me?.answers && !me.quizOutdated ? me.answers : QUIZ.map(() => null)));
  const renewed = !!me?.quizOutdated;
  const [tags, setTags] = useState<string[]>(me?.tags ?? []);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onTags = index === QUIZ.length;
  const q = QUIZ[index];

  // 12.12.2026 (punkt 8): wybór sam przechodzi do następnego pytania – chwilę po podświetleniu, bez „Dalej”.
  const choose = (i: number) => {
    const next = [...answers];
    next[index] = i;
    setAnswers(next);
    const at = index;
    setTimeout(() => setIndex((x) => (x === at ? Math.min(x + 1, QUIZ.length) : x)), reducedMotion() ? 0 : 260);
  };
  const toggleTag = (tag: string) => setTags((s) => (s.includes(tag) ? s.filter((x) => x !== tag) : s.length < MAX_TAGS ? [...s, tag] : s));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.saveQuiz(answers as number[], tags);
      router.replace(routeFor(await refresh()));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const back = index > 0 ? <Pressable accessibilityRole="button" onPress={() => setIndex((x) => x - 1)} hitSlop={12}><T variant="small" style={{ color: colors.textMuted }}>{t('← Wstecz')}</T></Pressable> : undefined;

  return (
    <Screen
      header={t('Quiz')}
      progress={{ index: Math.min(index, QUIZ.length - 1), total: QUIZ.length }}
      footer={
        onTags ? (
          <>
            <ErrorText>{error}</ErrorText>
            <Button title={t('Zapisz odpowiedzi')} onPress={submit} loading={busy} disabled={answers.some((a) => a === null)} />
          </>
        ) : undefined
      }
    >
      <Eyebrow right={back}>{onTags ? t('Co lubisz') : t(TOPICS[q.dimension])}</Eyebrow>
      {!onTags ? (
        <>
          {renewed && index === 0 ? <T variant="muted">{t('Mamy nowe pytania – tym razem o tym, kim jesteś. Odpowiedz jeszcze raz, żeby dopasowania były trafne.')}</T> : null}
          <T accessibilityRole="header" style={styles.question}>{t(q.question)}</T>
          <View style={{ gap: space.sm + 2 }} accessibilityRole="radiogroup">
            {q.options.map((o, i) => {
              const selected = answers[index] === i;
              return (
                <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => choose(i)} style={({ pressed }) => [styles.option, selected && styles.optionOn, pressed && !selected ? { transform: [{ scale: 0.98 }] } : null]}>
                  <View style={[styles.radio, selected && { borderColor: colors.accent }]}>{selected ? <View style={styles.radioDot} /> : null}</View>
                  <T style={{ flex: 1, fontFamily: selected ? font.bold : font.medium, fontSize: 17, lineHeight: 22 }}>{t(o)}</T>
                </Pressable>
              );
            })}
          </View>
          <T variant="small" style={{ textAlign: 'center', marginTop: space.xs }}>{t('Wybór przechodzi sam do następnego pytania.')}</T>
        </>
      ) : (
        <>
          <T variant="title" accessibilityRole="header">{t('Wybierz do {n} zainteresowań.', { n: MAX_TAGS })}</T>
          <T variant="muted">{t('Wybrano {n} z {max}. Wspólne zobaczysz w profilu osoby.', { n: tags.length, max: MAX_TAGS })}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {TAGS.map((tag) => <Chip key={tag} small label={t(tag)} selected={tags.includes(tag)} onPress={() => toggleTag(tag)} disabled={!tags.includes(tag) && tags.length >= MAX_TAGS} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

/** Nazwa wymiaru nad pytaniem (zamiast „Poznajmy Twój typ”). */
const TOPICS: Record<(typeof QUIZ)[number]['dimension'], string> = {
  tempo: 'Zaufanie', humor: 'Dystans do siebie', rozmowa: 'Konflikty', granice: 'Bliskość', styl: 'Decyzje', wartosci: 'Co najważniejsze',
};

const styles = StyleSheet.create({
  question: { fontFamily: font.black, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.text },
  option: { minHeight: MIN_TOUCH + 12, flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, paddingHorizontal: space.lg, paddingVertical: space.md },
  optionOn: { borderColor: colors.accent, borderWidth: 1.5, backgroundColor: 'rgba(255,125,176,0.2)', boxShadow: '0 0 18px rgba(255,125,176,0.35)' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.45)', alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
});
