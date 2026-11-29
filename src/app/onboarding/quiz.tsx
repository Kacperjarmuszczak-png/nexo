import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow, ProgressRow } from '../../components/bits';
import { T } from '../../components/Text';
import { Chip, ErrorText, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { MAX_TAGS, QUIZ, TAGS } from '../../lib/matching';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';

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

  const back = index > 0 ? <Pressable accessibilityRole="button" onPress={() => setIndex((x) => x - 1)} hitSlop={12}><T variant="small" style={{ color: colors.textMuted }}>← Wstecz</T></Pressable> : undefined;

  return (
    <Screen
      header="Quiz"
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          {onTags ? (
            <Button title="Zapisz odpowiedzi" onPress={submit} loading={busy} disabled={answers.some((a) => a === null)} />
          ) : (
            <Button title="Dalej" disabled={answers[index] === null} onPress={() => setIndex((x) => x + 1)} />
          )}
        </>
      }
    >
      <ProgressRow value={(onTags ? QUIZ.length : index + 1) / QUIZ.length} label={onTags ? 'Na koniec' : `Pytanie ${index + 1} z ${QUIZ.length}`} />
      <Eyebrow right={back}>{onTags ? 'Co lubisz' : 'Poznajmy Twój typ'}</Eyebrow>
      {!onTags ? (
        <>
          <T variant="title" accessibilityRole="header">{q.question}</T>
          <View style={{ gap: space.md }} accessibilityRole="radiogroup">
            {q.options.map((o, i) => {
              const selected = answers[index] === i;
              return (
                <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => choose(i)} style={[styles.option, selected && styles.optionOn]}>
                  <T style={{ fontFamily: selected ? font.bold : font.medium, fontSize: 17 }}>{o}</T>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <>
          <T variant="title" accessibilityRole="header">Wybierz do {MAX_TAGS} zainteresowań.</T>
          <T variant="muted">{`Wybrano ${tags.length} z ${MAX_TAGS}. Wspólne zobaczysz przy podobieństwie.`}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {TAGS.map((t) => <Chip key={t} small label={t} selected={tags.includes(t)} onPress={() => toggleTag(t)} disabled={!tags.includes(t) && tags.length >= MAX_TAGS} />)}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { minHeight: MIN_TOUCH + 16, borderRadius: radius.md + 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, paddingHorizontal: space.xl, justifyContent: 'center' },
  optionOn: { borderColor: colors.accent, borderWidth: 2, backgroundColor: 'rgba(255,125,176,0.12)' },
});
