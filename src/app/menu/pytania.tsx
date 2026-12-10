import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Screen } from '../../components/ui';
import { api, toNexoError, type ProfilePrompt } from '../../lib/api';
import { backOr } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { PROFILE_PROMPT_LEN, PROFILE_PROMPTS, PROFILE_PROMPTS_MAX } from '../../../shared/profilePrompts';
import { colors, font, space } from '../../theme/tokens';
import { t } from '../../i18n';

/**
 * Ty → Pytania w profilu (10.12.2026): do 3 krótkich odpowiedzi na gotowe pytania („Idealna niedziela to…”).
 * Pokazują się na karcie w Odkrywaj (w informacjach o osobie) i w profilu osoby – łatwiej zacząć rozmowę.
 */
export default function ProfilePrompts() {
  const { me, refresh } = useSession();
  const [items, setItems] = useState<ProfilePrompt[]>(() => me?.prompts ?? []);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sesja może dojść po otwarciu ekranu – wtedy wczytujemy zapisane odpowiedzi (o ile nic jeszcze nie zmieniono).
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current && me?.prompts) setItems(me.prompts);
  }, [me?.prompts]);
  const used = new Set(items.map((p) => p.q));
  const change = (next: ProfilePrompt[]) => { touched.current = true; setItems(next); setSaved(false); };
  // picking = indeks zmienianego pytania albo items.length dla nowego
  const choose = (q: number) => {
    if (picking === null) return;
    const next = [...items];
    if (picking < items.length) next[picking] = { q, a: items[picking].a };
    else next.push({ q, a: '' });
    change(next);
    setPicking(null);
  };
  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.saveProfilePrompts(items.filter((p) => p.a.trim()));
      await refresh();
      setSaved(true);
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header="Pytania w profilu"
      footer={<><Button title={saved ? t('Zapisane ✓') : t('Zapisz')} loading={busy} onPress={save} /><Button title={t('Wróć')} variant="ghost" onPress={() => backOr('/me')} /></>}
    >
      <T variant="title" accessibilityRole="header">{t('Pytania w profilu.')}</T>
      <T variant="muted">{t('Wybierz do {n} pytań i odpowiedz krótko, po swojemu. Odpowiedzi widać na Twojej karcie – to najłatwiejszy początek rozmowy.', { n: PROFILE_PROMPTS_MAX })}</T>
      {items.map((p, i) => (
        <GlassCard key={`${p.q}-${i}`} style={{ gap: space.sm }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Zmień pytanie')} onPress={() => setPicking(i)}>
            <T style={{ fontFamily: font.bold, fontSize: 17, color: colors.accent }}>{t(PROFILE_PROMPTS[p.q])}</T>
          </Pressable>
          <Field
            label={t('Twoja odpowiedź')}
            multiline
            maxLength={PROFILE_PROMPT_LEN}
            value={p.a}
            onChangeText={(a) => change(items.map((x, j) => (j === i ? { ...x, a } : x)))}
            placeholder={t('Krótko – jedno, dwa zdania')}
            hint={`${p.a.length}/${PROFILE_PROMPT_LEN}`}
          />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Chip small selected={false} label={t('Zmień pytanie')} onPress={() => setPicking(i)} />
            <Chip small selected={false} label={t('Usuń')} onPress={() => change(items.filter((_, j) => j !== i))} />
          </View>
        </GlassCard>
      ))}
      {items.length < PROFILE_PROMPTS_MAX && picking === null ? (
        <Button title={t('+ Dodaj pytanie')} variant="secondary" onPress={() => setPicking(items.length)} />
      ) : null}
      {picking !== null ? (
        <GlassCard style={{ gap: space.sm }}>
          <T variant="label">{t('Wybierz pytanie')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {PROFILE_PROMPTS.map((q, idx) => (used.has(idx) && items[picking]?.q !== idx ? null : (
              <Chip key={q} small label={t(q)} selected={items[picking]?.q === idx} onPress={() => choose(idx)} />
            )))}
          </View>
          <Button title={t('Anuluj')} variant="ghost" onPress={() => setPicking(null)} />
        </GlassCard>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
