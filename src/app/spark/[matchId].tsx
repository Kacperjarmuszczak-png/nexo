import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { RoundButton } from '../../components/bits';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Screen, headerSpace } from '../../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { REPORT_REASONS, TEMPO_LABELS } from '../../content/copy';
import { api, toNexoError, type Message, type ReportReason, type Spark } from '../../lib/api';
import { DEFAULT_RULES, RULE_QUESTIONS, normalizeRules, ruleLabel, type ConversationRules } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';

function confirm(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: 'Anuluj', style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}

const ruleChips = (r: ConversationRules) => [
  `Tempo: ${TEMPO_LABELS[r.tempo].title.toLowerCase()}`,
  ruleLabel('photos', r),
  ruleLabel('video', r),
];

/** Wszystkie zasady: co zaznaczyła każda osoba i co obowiązuje (ostrożniejsza odpowiedź). */
function RulesSummary({ spark }: { spark: Spark }) {
  if (!spark.myRules && !spark.theirRules) return null;
  const merged = spark.rules ? normalizeRules(spark.rules) : null;
  return (
    <GlassCard style={{ gap: space.sm }}>
      <T variant="label">Wasze zasady</T>
      {RULE_QUESTIONS.map((q) => {
        const mine = spark.myRules ? ruleLabel(q.key, spark.myRules) : '—';
        const theirs = spark.theirRules ? ruleLabel(q.key, spark.theirRules) : 'jeszcze nie wybrał(a)';
        const same = spark.myRules && spark.theirRules && mine === theirs;
        return (
          <View key={q.key} style={{ gap: 2, paddingVertical: 2 }}>
            <T style={{ fontFamily: font.semibold }}>{q.title}</T>
            {same ? (
              <T variant="small" style={{ color: colors.success }}>{`Oboje: ${mine}`}</T>
            ) : (
              <>
                <T variant="small">{`Ty: ${mine} · ${spark.name}: ${theirs}`}</T>
                {merged ? <T variant="small" style={{ color: colors.accent }}>{`Obowiązuje: ${ruleLabel(q.key, merged)}`}</T> : null}
              </>
            )}
          </View>
        );
      })}
      <T variant="small">Gdy wybraliście różnie, obowiązuje ostrożniejsza odpowiedź. Wiadomości są bez limitu.</T>
    </GlassCard>
  );
}

/** 8. Czat – para ustala zasady rozmowy (tempo, spotkanie, zdjęcia, głosówki…), potem rozmowa. Opcje rozmowy są w wyspie. */
/** Przeglądarka z myszką i fizyczną klawiaturą (komputer), a nie telefon z klawiaturą ekranową. */
const DESKTOP_KEYBOARD = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

export default function SparkScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const { me, refresh } = useSession();
  const [spark, setSpark] = useState<Spark | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [rules, setRules] = useState<ConversationRules>(DEFAULT_RULES);
  const [showRules, setShowRules] = useState(false);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>('obrazliwe_tresci');
  const [details, setDetails] = useState('');
  const [inputHeight, setInputHeight] = useState<number>(MIN_TOUCH);
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);

  const loadSpark = useCallback(async () => {
    const all = await api.listSparks();
    const found = all.find((s) => s.matchId === matchId) ?? null;
    setSpark(found);
    if (found?.myRules) setRules(normalizeRules(found.myRules));
  }, [matchId]);

  useEffect(() => {
    void loadSpark();
    api.listMessages(matchId).then(setMessages);
    return api.subscribeMessages(matchId, (m) => setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])));
  }, [matchId, loadSpark]);

  const saveRules = async () => {
    setError(null);
    try {
      await api.setRules(matchId, rules);
      setEditing(false);
      await loadSpark();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    try {
      await api.sendMessage(matchId, body);
      setText('');
      setInputHeight(MIN_TOUCH);
      if (!api.demo) setMessages(await api.listMessages(matchId));
    } catch (e) {
      const err = toNexoError(e);
      setError(err.message);
    }
    const updated = await refresh();
    if (updated?.status === 'suspended') router.replace('/discover');
  };

  const submitReport = async () => {
    if (!spark) return;
    try {
      await api.report(spark.otherId, matchId, reason, details);
      setReporting(false);
      router.replace('/sparks');
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const foundEachOther = () => {
    if (!spark || !me) return;
    setMenu(false);
    if (spark.foundRequestBy && spark.foundRequestBy !== me.id) {
      confirm('Znaleźliśmy się', `${spark.name} proponuje, żebyście razem usunęli konta. Potwierdzenie trwale usunie oba konta i wszystkie dane.`, 'Usuń oba konta', async () => {
        await api.confirmFoundEachOther(matchId);
        await refresh();
        router.replace('/');
      });
    } else if (spark.foundRequestBy === me.id) {
      confirm('Cofnąć propozycję?', 'Propozycja wspólnego usunięcia kont zostanie wycofana.', 'Cofnij', async () => {
        await api.cancelFoundEachOther(matchId);
        await loadSpark();
      });
    } else {
      confirm('Znaleźliśmy się?', `Zaproponujesz ${spark.name} wspólne usunięcie kont. Konta znikną dopiero, gdy druga osoba potwierdzi.`, 'Zaproponuj', async () => {
        await api.requestFoundEachOther(matchId);
        await loadSpark();
        setTimeout(loadSpark, 1600);
      });
    }
  };

  const active = spark?.status === 'active' && !!spark.rules;
  const choosing = !!spark && (!spark.myRulesSet || editing);
  const partnerProposed = !!spark?.foundRequestBy && spark.foundRequestBy !== me?.id;

  const input = active ? (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Napisz wiadomość"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Treść wiadomości"
        maxLength={2000}
        multiline
        numberOfLines={1}
        onSubmitEditing={send}
        onKeyPress={(e) => {
          // Komputer (#11): Enter wysyła, Shift+Enter = nowa linia. Na telefonie Enter dalej robi nową linię.
          const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean };
          if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && DESKTOP_KEYBOARD) {
            (e as unknown as { preventDefault?: () => void }).preventDefault?.();
            send();
          }
        }}
        style={{ flex: 1, minHeight: MIN_TOUCH, height: inputHeight, maxHeight: 112, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingVertical: 10, fontFamily: font.regular, fontSize: 16, lineHeight: 22 }}
        onContentSizeChange={(e) => {
          // Tolerancja kilku pikseli: na webie (Safari) wysokość treści zaokrągla się w górę, a każda zmiana
          // wysokości pola zmieniała ją znowu – nieskończona pętla aktualizacji (React #185). Nowa linia to ok. 22 px.
          const next = Math.min(112, Math.max(MIN_TOUCH, Math.ceil(e.nativeEvent.contentSize.height) + 2));
          setInputHeight((h) => (Math.abs(next - h) <= 4 ? h : next));
        }}
      />
      {text.trim() ? <RoundButton icon="send" label="Wyślij" variant="accent" size={MIN_TOUCH} onPress={send} /> : null}
    </View>
  ) : undefined;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bgTop }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        header={spark?.name ?? 'Czat'}
        scroll={false}
        style={{ paddingTop: 0 }}
        footer={<><ErrorText>{error}</ErrorText>{input}</>}
        // Wyspa w czacie: imię w pigułce, zdjęcie w bańce, opcje rozmowy po otwarciu.
        person={spark ? { seed: spark.otherId, photoUrl: spark.photoUrl, hue: spark.hue } : undefined}
        // Licznik wymienionych wiadomości (obie strony) w kółku w pigułce – gdy rozmowa trwa.
        count={active ? messages.length : undefined}
        actions={spark ? [
          { icon: 'person', title: `Profil: ${spark.name}`, subtitle: spark.score != null ? `Zdjęcia, opis i podobieństwo ${spark.score}%` : 'Zdjęcia, opis i podobieństwo', onPress: () => router.push({ pathname: '/similarity/[userId]', params: { userId: spark.otherId } }) },
          { icon: 'shield', title: 'Zasady rozmowy', subtitle: spark.rules ? ruleChips(spark.rules).join(' · ') : 'Tempo, spotkanie, zdjęcia, głosówki…', onPress: () => setEditing(true) },
          { icon: 'heart', title: spark.foundRequestBy === me?.id ? 'Cofnij „Znaleźliśmy się”' : 'Znaleźliśmy się', subtitle: 'Zakończcie i usuńcie konta razem', onPress: foundEachOther },
          { icon: 'x', title: 'Zgłoś lub zablokuj', subtitle: 'Natychmiast i bezpiecznie', onPress: () => setMenu(true) },
        ] : undefined}
      >
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md, paddingTop: headerSpace(insets.top) }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <View style={{ alignItems: 'center', gap: space.sm }}>
            {/* Gdy rozmowa trwa, nagłówek jest mniejszy – więcej miejsca na wiadomości. */}
            <T accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: font.bold, fontSize: active ? 30 : 44, lineHeight: active ? 36 : 56, letterSpacing: active ? -0.6 : -1.2, color: colors.accent }}>Jest na tak.</T>
            <T variant={active ? 'small' : 'muted'}>{active ? `Ty i ${spark?.name ?? '…'}` : `Ty i ${spark?.name ?? '…'}. Ustalcie zasady rozmowy.`}</T>

          </View>

          {choosing ? (
            <GlassCard style={{ gap: space.md }}>
              {RULE_QUESTIONS.map((q) => (
                <View key={q.key} style={{ gap: space.sm }}>
                  <T variant="label">{q.title}</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    {q.options.map((o) => (
                      <Chip key={String(o.value)} small label={o.label} selected={normalizeRules(rules)[q.key] === o.value} onPress={() => setRules({ ...rules, [q.key]: o.value })} />
                    ))}
                  </View>
                  {q.key === 'tempo' ? <T variant="small">{TEMPO_LABELS[rules.tempo].description}</T> : null}
                  {q.key === 'tempo' && spark?.theirRules ? <T variant="small" style={{ color: colors.accent2 }}>{`${spark.name} wybrał(a): ${ruleLabel('tempo', spark.theirRules)}`}</T> : null}
                  {q.key !== 'tempo' && spark?.theirRules ? <T variant="small" style={{ color: colors.accent2 }}>{`${spark.name}: ${ruleLabel(q.key, spark.theirRules)}`}</T> : null}
                </View>
              ))}
              <T variant="small">Obowiązują ostrożniejsze ustawienia z Waszych dwóch wyborów. Każde z Was widzi, co zaznaczyła druga osoba.</T>
              <Button title="Zapisz zasady" onPress={saveRules} />
              {spark?.myRulesSet ? <Button title="Anuluj" variant="ghost" onPress={() => setEditing(false)} /> : null}
            </GlassCard>
          ) : spark ? (
            <View style={{ gap: space.sm }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Pokaż wszystkie zasady" onPress={() => setShowRules((v) => !v)} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm }}>
                {ruleChips(spark.rules ?? rules).map((c) => <Chip key={c} label={c} selected={false} small={active} />)}
                <Chip label={showRules ? 'Ukryj zasady' : 'Wszystkie zasady'} selected={showRules} small={active} onPress={() => setShowRules((v) => !v)} />
              </Pressable>
              {showRules || !active ? <RulesSummary spark={spark} /> : null}
            </View>
          ) : null}

          {spark && spark.myRulesSet && !active && !editing ? (
            <View style={{ alignItems: 'center', gap: space.sm }}>
              <T variant="muted" style={{ textAlign: 'center' }}>Twoje zasady są zapisane. Czat ruszy, gdy {spark.name} też je ustali.</T>
              <Button title="Zmień swoje zasady" variant="ghost" onPress={() => setEditing(true)} />
            </View>
          ) : null}

          {partnerProposed ? (
            <Pressable onPress={foundEachOther} accessibilityRole="button" style={{ backgroundColor: colors.accent2, borderRadius: radius.md, padding: space.md }}>
              <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }}>{spark?.name} proponuje „Znaleźliśmy się”. Dotknij, aby odpowiedzieć.</T>
            </Pressable>
          ) : null}

          {active ? messages.map((m) => {
            const mine = m.senderId === me?.id;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: colors.glassBorder }}>
                <T style={{ color: mine ? colors.textOnAccent : colors.text, fontFamily: mine ? font.semibold : font.regular }}>{m.body}</T>
              </View>
            );
          }) : null}

        </ScrollView>
      </Screen>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,2,5,0.8)', justifyContent: 'flex-end', padding: space.lg }} onPress={() => setMenu(false)}>
          <GlassCard intensity={70} tint="rgba(20,20,22,0.62)" style={{ gap: space.sm }}>
            <Button title={spark?.foundRequestBy === me?.id ? 'Cofnij „Znaleźliśmy się”' : 'Znaleźliśmy się'} variant="secondary" onPress={foundEachOther} />
            <Button title="Zgłoś" variant="danger" onPress={() => { setMenu(false); setReporting(true); }} />
            <Button title="Zablokuj" variant="danger" onPress={() => spark && confirm('Zablokować?', `${spark.name} nie będzie mogła/mógł do Ciebie pisać ani Cię zobaczyć.`, 'Zablokuj', async () => { setMenu(false); await api.block(spark.otherId); router.replace('/sparks'); })} />
            <Button title="Zamknij" variant="ghost" onPress={() => setMenu(false)} />
          </GlassCard>
        </Pressable>
      </Modal>

      <Modal visible={reporting} transparent animationType="slide" onRequestClose={() => setReporting(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(10,2,5,0.85)', justifyContent: 'flex-end', padding: space.lg }}>
          <GlassCard intensity={70} tint="rgba(20,20,22,0.62)" style={{ gap: space.md }}>
            <T variant="heading">Zgłoś: {spark?.name}</T>
            <T variant="small">Zgłoszona osoba zostaje od razu zawieszona do czasu weryfikacji przez moderatora. Rozmowa zostanie zamknięta, a osoba zablokowana.</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {REPORT_REASONS.map((r) => <Chip key={r.id} label={r.label} selected={reason === r.id} onPress={() => setReason(r.id)} />)}
            </View>
            <Field label="Szczegóły (opcjonalnie)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
            <Button title="Wyślij zgłoszenie" variant="danger" onPress={submitReport} />
            <Button title="Anuluj" variant="ghost" onPress={() => setReporting(false)} />
          </GlassCard>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
