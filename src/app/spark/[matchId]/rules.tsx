import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../../../components/Button';
import { GlassCard } from '../../../components/GlassCard';
import { T } from '../../../components/Text';
import { ErrorText, Screen, ToggleRow } from '../../../components/ui';
import { TEMPO_LABELS } from '../../../content/copy';
import { api, toNexoError, type Spark } from '../../../lib/api';
import type { Tempo } from '../../../lib/matching';
import { colors, font, MIN_TOUCH, radius, space } from '../../../theme/tokens';

/** 8. Iskra – para ustala zasady rozmowy (tempo, zdjęcia, wideo), potem czat. */
export default function SparkRules() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const [spark, setSpark] = useState<Spark | null>(null);
  const [tempo, setTempo] = useState<Tempo>('swobodnie');
  const [photos, setPhotos] = useState(false);
  const [video, setVideo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listSparks().then((all) => setSpark(all.find((s) => s.matchId === matchId) ?? null));
  }, [matchId]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const status = await api.setRules(matchId, { tempo, photos, video });
      if (status === 'active') router.replace({ pathname: '/spark/[matchId]/chat', params: { matchId } });
      else setSpark((s) => (s ? { ...s, myRulesSet: true } : s));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <T variant="label" style={{ color: colors.accent }}>Iskra ✨</T>
      <T variant="title" accessibilityRole="header">Ty i {spark?.name ?? '…'} – ustalcie zasady</T>
      <T variant="muted">Każde z Was wybiera osobno. Obowiązują ostrożniejsze ustawienia: wolniejsze tempo, a zdjęcia i wideo tylko, gdy obie osoby się zgodzą.</T>
      {spark?.myRulesSet ? (
        <GlassCard><T>Twoje zasady są zapisane. Czat ruszy, gdy {spark.name} też je ustali. Możesz je jeszcze zmienić.</T></GlassCard>
      ) : null}

      <T variant="label">Tempo</T>
      <View style={{ gap: space.sm }} accessibilityRole="radiogroup">
        {(Object.keys(TEMPO_LABELS) as Tempo[]).map((t) => {
          const on = tempo === t;
          return (
            <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setTempo(t)}
              style={{ minHeight: MIN_TOUCH + 16, borderRadius: radius.md, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glass, padding: space.md, gap: 2 }}>
              <T style={{ fontFamily: font.semibold, color: on ? colors.textOnAccent : colors.text }}>{TEMPO_LABELS[t].title}</T>
              <T variant="small" style={{ color: on ? colors.textOnAccent : colors.textMuted }}>{TEMPO_LABELS[t].description}</T>
            </Pressable>
          );
        })}
      </View>

      <GlassCard style={{ gap: space.sm }}>
        <ToggleRow label="Zdjęcia w rozmowie" description="Czy chcesz wymieniać się zdjęciami?" value={photos} onChange={setPhotos} />
        <ToggleRow label="Rozmowy wideo" description="Czy chcesz móc umówić się na wideo?" value={video} onChange={setVideo} />
      </GlassCard>

      <ErrorText>{error}</ErrorText>
      <Button title={spark?.myRulesSet ? 'Zaktualizuj zasady' : 'Zapisz zasady'} onPress={save} loading={busy} />
      <Button title="Wróć" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
