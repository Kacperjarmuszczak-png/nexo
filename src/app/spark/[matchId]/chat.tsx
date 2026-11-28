import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../../components/Button';
import { GlassCard } from '../../../components/GlassCard';
import { GlowBackground } from '../../../components/GlowBackground';
import { T } from '../../../components/Text';
import { Chip, ErrorText, Field, Row } from '../../../components/ui';
import { REPORT_REASONS, TEMPO_LABELS } from '../../../content/copy';
import { api, toNexoError, type Message, type ReportReason, type Spark } from '../../../lib/api';
import { useSession } from '../../../lib/session';
import { colors, font, MIN_TOUCH, radius, space } from '../../../theme/tokens';

function confirm(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: 'Anuluj', style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}

/** Czat dostępny dopiero po obopólnym zatwierdzeniu i ustaleniu zasad. */
export default function Chat() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const { me, refresh } = useSession();
  const [spark, setSpark] = useState<Spark | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>('obrazliwe_tresci');
  const [details, setDetails] = useState('');
  const list = useRef<FlatList<Message>>(null);

  const loadSpark = useCallback(async () => {
    const all = await api.listSparks();
    setSpark(all.find((s) => s.matchId === matchId) ?? null);
  }, [matchId]);

  useEffect(() => {
    void loadSpark();
    api.listMessages(matchId).then(setMessages);
    return api.subscribeMessages(matchId, (m) => setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m])));
  }, [matchId, loadSpark]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setError(null);
    try {
      await api.sendMessage(matchId, body);
      setText('');
      if (!api.demo) setMessages(await api.listMessages(matchId));
    } catch (e) {
      const err = toNexoError(e);
      setError(err.message);
      if (err.code === 'NEXO_SUSPENDED') await refresh();
    }
    if (!api.demo) {
      const updated = await refresh();
      if (updated?.status === 'suspended') router.replace('/discover');
    }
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
      confirm('Znaleźliśmy się 💞', `${spark.name} proponuje, żebyście razem usunęli konta. Potwierdzenie trwale usunie oba konta i wszystkie dane.`, 'Usuń oba konta', async () => {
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
      confirm('Znaleźliśmy się?', `Zaproponujesz ${spark.name} wspólne usunięcie kont. Konta znikną dopiero, gdy ${spark.name} potwierdzi.`, 'Zaproponuj', async () => {
        await api.requestFoundEachOther(matchId);
        setTimeout(loadSpark, 1600);
        await loadSpark();
      });
    }
  };

  const rules = spark?.rules;
  const partnerProposed = spark?.foundRequestBy && spark.foundRequestBy !== me?.id;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTop }}>
      <GlowBackground />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Row style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Wróć" onPress={() => router.back()} style={{ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, justifyContent: 'center' }}>
              <T variant="heading">‹</T>
            </Pressable>
            <View style={{ flex: 1 }}>
              <T variant="heading">{spark?.name ?? '…'}</T>
              {rules ? (
                <T variant="small">Tempo: {TEMPO_LABELS[rules.tempo].title.toLowerCase()} · zdjęcia: {rules.photos ? 'tak' : 'nie'} · wideo: {rules.video ? 'tak' : 'nie'}</T>
              ) : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Opcje rozmowy" onPress={() => setMenu(true)} style={{ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <T variant="heading">⋯</T>
            </Pressable>
          </Row>

          {partnerProposed ? (
            <Pressable onPress={foundEachOther} accessibilityRole="button" style={{ marginHorizontal: space.lg, backgroundColor: colors.accent2, borderRadius: radius.md, padding: space.md }}>
              <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }}>{spark?.name} proponuje „Znaleźliśmy się”. Dotknij, aby odpowiedzieć.</T>
            </Pressable>
          ) : null}

          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: space.lg, gap: space.sm, flexGrow: 1, justifyContent: messages.length ? 'flex-end' : 'center' }}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={<T variant="muted" style={{ textAlign: 'center' }}>Zasady ustalone. Napisz pierwsze słowo – w Waszym tempie.</T>}
            renderItem={({ item }) => {
              const mine = item.senderId === me?.id;
              return (
                <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: mine ? colors.accent : colors.glassSolid, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, borderWidth: mine ? 0 : 1, borderColor: colors.glassBorder }}>
                  <T style={{ color: mine ? colors.textOnAccent : colors.text }}>{item.body}</T>
                </View>
              );
            }}
          />

          <View style={{ paddingHorizontal: space.lg, gap: space.xs }}>
            <ErrorText>{error}</ErrorText>
            <Row>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={rules?.photos ? 'Wyślij zdjęcie (wkrótce)' : 'Zdjęcia wyłączone zasadami rozmowy'}
                accessibilityState={{ disabled: true }}
                disabled
                style={{ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', opacity: 0.45 }}
              >
                <T variant="heading">▣</T>
              </Pressable>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Napisz wiadomość…"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Treść wiadomości"
                maxLength={2000}
                multiline
                style={{ flex: 1, minHeight: MIN_TOUCH + 4, maxHeight: 120, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.lg, paddingVertical: space.sm, fontFamily: font.regular, fontSize: 16 }}
              />
              <Button title="Wyślij" onPress={send} disabled={!text.trim()} style={{ paddingHorizontal: space.lg }} />
            </Row>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end', padding: space.lg }} onPress={() => setMenu(false)}>
          <GlassCard style={{ gap: space.sm, backgroundColor: colors.tabBar }}>
            <Button title={spark?.foundRequestBy === me?.id ? 'Cofnij „Znaleźliśmy się”' : 'Znaleźliśmy się 💞'} variant="secondary" onPress={foundEachOther} />
            <Button title="Zgłoś" variant="danger" onPress={() => { setMenu(false); setReporting(true); }} />
            <Button title="Zablokuj" variant="danger" onPress={() => spark && confirm('Zablokować?', `${spark.name} nie będzie mogła/mógł do Ciebie pisać ani Cię zobaczyć.`, 'Zablokuj', async () => { setMenu(false); await api.block(spark.otherId); router.replace('/sparks'); })} />
            <Button title="Zamknij" variant="ghost" onPress={() => setMenu(false)} />
          </GlassCard>
        </Pressable>
      </Modal>

      <Modal visible={reporting} transparent animationType="slide" onRequestClose={() => setReporting(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', padding: space.lg }}>
          <GlassCard style={{ gap: space.md, backgroundColor: colors.tabBar }}>
            <T variant="heading">Zgłoś {spark?.name}</T>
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
    </View>
  );
}
