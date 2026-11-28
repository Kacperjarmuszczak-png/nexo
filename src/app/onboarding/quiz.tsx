import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { T } from '../../components/Text';
import { Chip, ErrorText, ProgressCounter, Row, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { MAX_TAGS, QUIZ, TAGS } from '../../lib/matching';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';

const DIMENSION_LABEL: Record<string, string> = { tempo: 'Tempo', humor: 'Humor', rozmowa: 'Rozmowa', granice: 'Granice', styl: 'Styl życia', wartosci: 'Wartości' };

/** 2. Quiz – 10 pytań + zainteresowania. */
export default function Quiz() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [answers, setAnswers] = useState<(number | null)[]>(me?.answers ?? QUIZ.map(() => null));
  const [tags, setTags] = useState<string[]>(me?.tags ?? []);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onTags = index === QUIZ.length;
  const q = QUIZ[index];

  const choose = (i: number) => {
    const next = [...answers];
    next[index] = i;
    setAnswers(next);
    setTimeout(() => setIndex((x) => Math.min(x + 1, QUIZ.length)), 180);
  };

  const toggleTag = (t: string) => setTags((s) => (s.includes(t) ? s.filter((x) => x !== t) : s.length < MAX_TAGS ? [...s, t] : s));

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

  return (
    <Screen>
      <T variant="label">Krok 3 z 5 · Quiz</T>
      <ProgressCounter current={Math.min(index + 1, QUIZ.length + 1)} total={QUIZ.length + 1} label="Pytanie" />
      {!onTags ? (
        <>
          <T variant="label" style={{ color: colors.accent }}>{DIMENSION_LABEL[q.dimension]}</T>
          <T variant="title" accessibilityRole="header">{q.question}</T>
          <View style={{ gap: space.sm }} accessibilityRole="radiogroup">
            {q.options.map((o, i) => {
              const selected = answers[index] === i;
              return (
                <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => choose(i)} style={[styles.option, selected && styles.optionOn]}>
                  <T style={{ color: selected ? colors.textOnAccent : colors.text, fontFamily: font.medium }}>{o}</T>
                </Pressable>
              );
            })}
          </View>
          <Row style={{ justifyContent: 'space-between' }}>
            <Button title="Wstecz" variant="ghost" disabled={index === 0} onPress={() => setIndex((x) => x - 1)} />
            <Button title="Dalej" variant="secondary" disabled={answers[index] === null} onPress={() => setIndex((x) => x + 1)} />
          </Row>
        </>
      ) : (
        <>
          <T variant="title" accessibilityRole="header">Co lubisz?</T>
          <T variant="muted">Wybierz do {MAX_TAGS} zainteresowań. Wspólne tagi zobaczysz przy podobieństwie.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {TAGS.map((t) => <Chip key={t} label={t} selected={tags.includes(t)} onPress={() => toggleTag(t)} disabled={!tags.includes(t) && tags.length >= MAX_TAGS} />)}
          </View>
          <ErrorText>{error}</ErrorText>
          <Button title="Zapisz odpowiedzi" onPress={submit} loading={busy} disabled={answers.some((a) => a === null)} />
          <Button title="Wstecz" variant="ghost" onPress={() => setIndex(QUIZ.length - 1)} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { minHeight: MIN_TOUCH + 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, paddingHorizontal: space.lg, justifyContent: 'center' },
  optionOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
