import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SheetModal } from '../../components/SheetModal';
import { RoundButton } from '../../components/bits';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Screen, headerSpace } from '../../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOUND_APP_LABELS, FOUND_APP_NAMES, REPORT_REASONS } from '../../content/copy';
import { api, peekCard, peekMessages, peekSpark, type Card, type ChatState, toNexoError, type FoundApp, type Message, type PairQuestionState, type ReportReason, type Spark } from '../../lib/api';
import { withReaction } from '../../lib/api/local';
import { canRecordVoice, formatMs, startRecording, type Recording } from '../../lib/voice';
import { shareText } from '../../lib/share';
import { VoiceMessage } from '../../components/chat/VoiceMessage';
import { ReactionPicker, ReactionPills } from '../../components/chat/Reactions';
import { ScamNotice } from '../../components/chat/ScamNotice';
import { PairQuestionPill, PairQuestionSheet } from '../../components/chat/PairQuestion';
import { DateIslandCard, DateSheet, HelpSheet, dateBadge, dateShareText } from '../../components/chat/DatePlan';
import { useSession } from '../../lib/session';
import { backOr, goTo } from '../../lib/nav';
import { markChatRead } from '../../lib/unread';
import { icebreakers } from '../../lib/icebreakers';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { EndedCard, GoodbyeBubble, GoodbyeSheet } from '../../components/chat/Goodbye';
import { DateIdeaPill, DateIdeasSheet } from '../../components/chat/DateIdeas';
import { dateIdeas } from '../../../shared/dateIdeas';
import { Appear } from '../../components/Appear';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

/** Pigułka „Pomysł na randkę” pokazuje się, gdy rozmowa już trwa (tyle wiadomości obu stron). */
const IDEAS_AFTER = 6;

function confirm(title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: t('Anuluj'), style: 'cancel' }, { text: ok, style: 'destructive', onPress: onOk }]);
}

/** 8. Czat – po obopólnym „tak” para od razu może pisać. Opcje rozmowy są w wyspie. */
/** Przeglądarka z myszką i fizyczną klawiaturą (komputer), a nie telefon z klawiaturą ekranową. */
const DESKTOP_KEYBOARD = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

export default function SparkScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const { me, refresh } = useSession();
  // Start z zapamiętanych danych – bez mignięcia pustego czatu; świeże dochodzą w tle.
  const [spark, setSpark] = useState<Spark | null>(() => peekSpark(matchId));
  const [messages, setMessages] = useState<Message[]>(() => peekMessages(matchId) ?? []);
  const [card, setCard] = useState<Card | null>(() => { const s = peekSpark(matchId); return s ? peekCard(s.otherId) : null; });
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [pickApp, setPickApp] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>('obrazliwe_tresci');
  const [details, setDetails] = useState('');
  const [inputHeight, setInputHeight] = useState<number>(MIN_TOUCH);
  // 8.12.2026: reakcje, głosówki, pytanie dnia, „Idę na randkę”
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [recMs, setRecMs] = useState(0);
  const [pq, setPq] = useState<PairQuestionState | null>(null);
  const [pqOpen, setPqOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [byeOpen, setByeOpen] = useState(false);
  // „Pierwsza randka od Nexo” (10.12.2026): pomysły z kart obu osób; „Umówione” otwiera „Idę na randkę” z podpowiedzią miejsca.
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [placeHint, setPlaceHint] = useState<string | undefined>(undefined);
  const insets = useSafeAreaInsets();
  // Wysokość rzędu pod wyspą (Pytanie dnia, Pomysł na randkę) – o tyle niżej zaczyna się rozmowa.
  const [underH, setUnderH] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  // Wiadomości widoczne przy otwarciu rozmowy stoją; nowe (wysłane albo przychodzące) wyskakują jak dymek (7.12.2026).
  const seen = useRef(new Set<string>((peekMessages(matchId) ?? []).map((m) => m.id)));
  const freshIds = useRef<Record<string, boolean>>({});

  const loadSpark = useCallback(async () => {
    const all = await api.listSparks();
    const found = all.find((s) => s.matchId === matchId) ?? null;
    setSpark(found);
    // Profil z wyspy otwiera się od razu z danymi – pobieramy go zawczasu.
    // Z karty biorą się też podpowiedzi pierwszej wiadomości (wspólne zainteresowania, miasto).
    if (found) api.getCard(found.otherId).then((c) => setCard(c ?? null)).catch(() => undefined);
  }, [matchId]);

  useEffect(() => {
    void loadSpark();
    // Otwarta rozmowa = przeczytana; nowe wiadomości przy otwartej rozmowie też od razu przeczytane.
    api.listMessages(matchId).then((list) => {
      list.forEach((m) => seen.current.add(m.id)); // pierwsze wczytanie – bez wyskakiwania
      setMessages(list);
      markChatRead(matchId);
    });
    api.getPairQuestion(matchId).then(setPq).catch(() => undefined);
    // Reakcje drugiej osoby na starsze wiadomości – odświeżenie całej listy co 15 s (nowe wiadomości przychodzą co 3 s).
    const refreshAll = setInterval(() => {
      api.listMessages(matchId).then((list) => setMessages((all) => (list.length >= all.length ? list : all))).catch(() => undefined);
    }, 15000);
    const unsubscribe = api.subscribeMessages(matchId, (m) => {
      setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m]));
      markChatRead(matchId);
    });
    return () => {
      clearInterval(refreshAll);
      unsubscribe();
    };
  }, [matchId, loadSpark]);

  // „Przeczytane” i „pisze…” (10.12.2026): stan rozmowy co 3 s (tylko przy widocznej karcie), pisanie zgłaszane najwyżej co 3 s.
  const [chat, setChat] = useState<ChatState | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      api.chatState(matchId).then((c) => alive && setChat(c)).catch(() => undefined);
    };
    tick();
    const timer = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(timer); };
  }, [matchId]);
  // Po nowej wiadomości stan sprawdzamy od razu (po chwili) – „Przeczytane” i „pisze…” bez czekania na kolejne odpytanie.
  useEffect(() => {
    if (!messages.length) return undefined;
    const id = setTimeout(() => api.chatState(matchId).then(setChat).catch(() => undefined), 700);
    return () => clearTimeout(id);
  }, [matchId, messages.length]);
  const typedAt = useRef(0);
  const onType = (v: string) => {
    setText(v);
    if (v.trim() && Date.now() - typedAt.current > 3000) {
      typedAt.current = Date.now();
      void api.setTyping(matchId);
    }
  };

  // Licznik nagrania głosówki.
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setRecMs(Date.now() - recording.startedAt), 250);
    return () => clearInterval(timer);
  }, [recording]);
  // Wyjście z rozmowy w trakcie nagrywania – nagranie przepada, mikrofon się wyłącza.
  const recRef = useRef<Recording | null>(null);
  recRef.current = recording;
  useEffect(() => () => recRef.current?.cancel(), []);

  const react = (m: Message, emoji: string | null) => {
    setPickFor(null);
    setMessages((all) => withReaction(all, m.id, emoji));
    api.react(matchId, m.id, emoji).catch((e) => setError(toNexoError(e).message));
  };

  const startVoice = async () => {
    setError(null);
    try {
      const rec = await startRecording(() => void sendVoiceRef.current());
      setRecMs(0);
      setRecording(rec);
    } catch {
      setError(t('Nie mamy dostępu do mikrofonu. Zezwól na niego w ustawieniach przeglądarki.'));
    }
  };
  const sendVoice = async () => {
    const rec = recording;
    if (!rec) return;
    setRecording(null);
    const { blob, ms } = await rec.stop();
    if (ms < 700) return; // przypadkowe dotknięcie
    try {
      await api.sendVoice(matchId, blob, ms);
      if (!api.demo) setMessages(await api.listMessages(matchId));
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };
  const sendVoiceRef = useRef(sendVoice);
  sendVoiceRef.current = sendVoice;
  const cancelVoice = () => {
    recording?.cancel();
    setRecording(null);
  };

  const answerPq = async (i: number) => {
    try {
      setPq(await api.answerPairQuestion(matchId, i));
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };
  const openPq = () => {
    setPqOpen(true);
    api.getPairQuestion(matchId).then(setPq).catch(() => undefined);
  };

  const answerDate = async (answer: 'ok' | 'help' | 'cancel') => {
    if (!spark?.date) return;
    await api.answerDate(spark.date.id, answer).catch(() => undefined);
    if (answer === 'help') setHelpOpen(true);
    await loadSpark();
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
    if (updated?.status === 'suspended') goTo('/discover', `/spark/${matchId}`);
  };

  const submitReport = async () => {
    if (!spark) return;
    try {
      await api.report(spark.otherId, matchId, reason, details);
      setReporting(false);
      goTo('/sparks', `/spark/${matchId}`);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const appName = (a?: FoundApp | null) => t(FOUND_APP_LABELS[a ?? 'inna']);

  // „Znaleźliśmy się”: obie osoby potwierdzają przejście na inną aplikację (Instagram, Messenger…). Konta zostają.
  const foundEachOther = () => {
    if (!spark || !me) return;
    setMenu(false);
    const app = appName(spark.foundApp);
    if (spark.foundConfirmed) {
      confirm(t('Cofnąć przejście?'), t('Potwierdzenie przejścia na {app} zostanie wycofane u Was obojga.', { app }), t('Cofnij'), async () => {
        await api.cancelFoundEachOther(matchId);
        await loadSpark();
      });
    } else if (spark.foundRequestBy && spark.foundRequestBy !== me.id) {
      confirm(t('Znaleźliśmy się'), t('{name} proponuje, żebyście przeszli na {app}. Potwierdzasz? Konta w Nexo zostają, kontaktami wymienicie się w czacie.', { name: spark.name, app }), t('Potwierdzam'), async () => {
        await api.confirmFoundEachOther(matchId);
        await loadSpark();
      });
    } else if (spark.foundRequestBy === me.id) {
      confirm(t('Cofnąć propozycję?'), t('Propozycja przejścia na {app} zostanie wycofana.', { app }), t('Cofnij'), async () => {
        await api.cancelFoundEachOther(matchId);
        await loadSpark();
      });
    } else {
      setPickApp(true);
    }
  };

  const propose = async (app: FoundApp) => {
    setPickApp(false);
    setError(null);
    try {
      await api.requestFoundEachOther(matchId, app);
      await loadSpark();
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  const active = spark?.status === 'active';
  const lastMineId = [...messages].reverse().find((m) => m.senderId === me?.id)?.id;
  // Gdy rozmowa trwa, nagłówek jest mniejszy – więcej miejsca na wiadomości.
  const talking = active && messages.length > 0;
  const partnerProposed = !!spark?.foundRequestBy && spark.foundRequestBy !== me?.id && !spark.foundConfirmed;
  const iProposed = !!spark?.foundRequestBy && spark.foundRequestBy === me?.id && !spark.foundConfirmed;

  // Czekając na potwierdzenie drugiej osoby, co kilka sekund sprawdzamy, czy już odpowiedziała.
  useEffect(() => {
    if (!iProposed) return;
    const timer = setInterval(() => void loadSpark(), 5000);
    const first = setTimeout(() => void loadSpark(), 1600);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [iProposed, loadSpark]);

  const recordingBar = recording ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ flex: 1, height: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.glass }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger }} />
        <T style={{ fontFamily: font.semibold }}>{formatMs(recMs)}</T>
        <T variant="small" style={{ flex: 1 }} numberOfLines={1}>{t('Nagrywanie…')}</T>
        <Pressable onPress={cancelVoice} accessibilityRole="button" hitSlop={8}><T style={{ color: colors.textMuted, fontFamily: font.semibold }}>{t('Anuluj')}</T></Pressable>
      </View>
      <RoundButton icon="send" label={t('Wyślij nagranie')} variant="accent" size={MIN_TOUCH} onPress={() => void sendVoice()} />
    </View>
  ) : null;

  // „Zakończ z szacunkiem” (10.12.2026): po zakończeniu zamiast pola – informacja i „Usuń z listy czatów”.
  const ended = spark?.ended ?? null;
  const endChat = async (g: { preset?: number; text?: string }) => {
    await api.endChat(matchId, g);
    await loadSpark();
    setMessages(await api.listMessages(matchId));
  };
  const hideChat = async () => {
    try {
      await api.hideChat(matchId);
      goTo('/sparks', `/spark/${matchId}`);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };
  const input = active && ended ? <EndedCard byMe={ended.byMe} name={spark?.name ?? ''} onHide={() => void hideChat()} /> : active ? (
    <View style={{ gap: space.sm }}>
    {recordingBar ?? (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
      <TextInput
        value={text}
        onChangeText={onType}
        placeholder={t('Napisz wiadomość')}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('Treść wiadomości')}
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
      {text.trim() ? <RoundButton icon="send" label={t('Wyślij')} variant="accent" size={MIN_TOUCH} onPress={send} />
        : canRecordVoice() ? <RoundButton icon="mic" label={t('Nagraj wiadomość głosową')} size={MIN_TOUCH} onPress={() => void startVoice()} /> : null}
    </View>
    )}
    </View>
  ) : undefined;

  // Pod wyspą (11.12.2026, styl 4): Pytanie dnia i Pomysł na randkę – zawsze pod ręką, bez przewijania.
  const showIdea = messages.length >= IDEAS_AFTER && !spark?.date;
  const underIsland = active && !ended && (pq || showIdea) ? (
    <View onLayout={(e) => setUnderH(e.nativeEvent.layout.height)} style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: space.sm }}>
      <PairQuestionPill state={pq} onPress={openPq} />
      {showIdea ? <DateIdeaPill onPress={() => setIdeasOpen(true)} /> : null}
    </View>
  ) : null;
  // Randka w wyspie (11.12.2026, styl 4): bańka z dniem obok wyspy, w otwartej wyspie karta z „Zmień”, „Wyślij znajomej osobie”, „Odwołaj”.
  const plan = spark?.date ?? null;
  const islandDate = spark && plan ? {
    ...dateBadge(plan, spark.name),
    card: (close: (after?: () => void) => void) => (
      <DateIslandCard plan={plan} name={spark.name}
        onChange={() => close(() => setDateOpen(true))}
        onShare={() => close(() => void shareText(dateShareText(plan, spark.name)))}
        onCancel={() => close(() => void answerDate('cancel'))}
        onOk={() => close(() => void answerDate('ok'))}
        onHelp={() => close(() => void answerDate('help'))} />
    ),
  } : undefined;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bgTop }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        header={spark?.name ?? t('Czat')}
        onBack={() => backOr('/sparks')}
        scroll={false}
        style={{ paddingTop: 0 }}
        footer={<><ErrorText>{error}</ErrorText>{input}</>}
        islandDate={islandDate}
        underIsland={underIsland}
        // Wyspa w czacie: imię w pigułce, zdjęcie w bańce, opcje rozmowy po otwarciu.
        person={spark ? { seed: spark.otherId, photoUrl: spark.photoUrl, hue: spark.hue, verified: !!spark.verified, score: spark.score } : undefined}
        // Licznik wymienionych wiadomości (obie strony) w kółku w pigułce – gdy rozmowa trwa.
        count={active ? messages.length : undefined}
        actions={spark ? [
          { icon: 'person', short: t('Profil'), title: t('Profil: {name}', { name: spark.name }), subtitle: spark.score != null ? t('Zdjęcie, opis i {score}% dopasowania', { score: spark.score }) : t('Zdjęcie, opis i dopasowanie'), onPress: () => router.push({ pathname: '/similarity/[userId]', params: { userId: spark.otherId } }) },
          {
            icon: 'heart',
            title: spark.foundConfirmed ? t('Przechodzicie na {app}', { app: appName(spark.foundApp) }) : iProposed ? t('Cofnij „Znaleźliśmy się”') : t('Znaleźliśmy się'),
            subtitle: spark.foundConfirmed ? t('Oboje potwierdziliście · dotknij, aby cofnąć') : iProposed ? t('Czekamy na potwierdzenie: {app}', { app: t(FOUND_APP_NAMES[spark.foundApp ?? 'inna']) }) : t('Przejdźcie razem na Instagram lub Messengera'),
            onPress: foundEachOther,
            short: spark.foundConfirmed || iProposed ? undefined : t('Znaleźliśmy się'),
          },
          ...(ended ? [] : [{ icon: 'spark' as const, short: t('Pomysł na randkę'), title: t('Pomysł na randkę od Nexo'), subtitle: t('Z tego, co macie wspólnego'), onPress: () => setIdeasOpen(true) }]),
          // Z umówioną randką „Zmień” jest w karcie randki na górze wyspy.
          ...(spark.date ? [] : [{ icon: 'calendar' as const, title: t('Idę na randkę'), subtitle: t('Wyślij miejsce i godzinę komuś zaufanemu'), onPress: () => setDateOpen(true) }]),
          ...(ended ? [] : [{ icon: 'sun' as const, short: t('Zakończ'), title: t('Zakończ z szacunkiem'), subtitle: t('Życzliwe pożegnanie zamiast znikania'), onPress: () => setByeOpen(true) }]),
          { icon: 'x', short: t('Zgłoś'), danger: true, title: t('Zgłoś lub zablokuj'), subtitle: t('Natychmiast i bezpiecznie'), onPress: () => setMenu(true) },
        ] : undefined}
      >
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md, paddingTop: headerSpace(insets.top) + (underIsland ? underH + space.sm : 0) }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <View style={{ alignItems: 'center', gap: space.sm }}>
            <T accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: font.bold, fontSize: talking ? 30 : 44, lineHeight: talking ? 36 : 56, letterSpacing: talking ? -0.6 : -1.2, color: colors.accent }}>{t('Jest na tak.')}</T>
            {spark?.verified ? <VerifiedBadge small /> : null}
            <T variant={talking ? 'small' : 'muted'}>{talking ? t('Ty i {name}', { name: spark?.name ?? '…' }) : t('Ty i {name}. Napisz pierwszą wiadomość.', { name: spark?.name ?? '…' })}</T>

          </View>

          {partnerProposed ? (
            <Pressable onPress={foundEachOther} accessibilityRole="button" style={{ backgroundColor: colors.accent2, borderRadius: radius.md, padding: space.md }}>
              <T style={{ color: colors.textOnAccent, fontFamily: font.semibold }}>{t('{name} proponuje przejście na {app}. Dotknij, aby potwierdzić.', { name: spark?.name ?? '', app: appName(spark?.foundApp) })}</T>
            </Pressable>
          ) : iProposed ? (
            <GlassCard style={{ gap: space.xs }}>
              <T style={{ fontFamily: font.semibold }}>{t('Znaleźliśmy się')} – {t(FOUND_APP_NAMES[spark?.foundApp ?? 'inna'])}</T>
              <T variant="small">{t('Czekamy, aż {name} potwierdzi przejście.', { name: spark?.name ?? '' })}</T>
            </GlassCard>
          ) : spark?.foundConfirmed ? (
            <GlassCard style={{ gap: space.xs }}>
              <T style={{ fontFamily: font.semibold, color: colors.success }}>{t('Oboje potwierdziliście: przechodzicie na {app}.', { app: appName(spark.foundApp) })}</T>
              <T variant="small">{t('Wymieńcie się kontaktami tutaj w czacie. Konta w Nexo zostają – możesz je usunąć w Ustawieniach.')}</T>
            </GlassCard>
          ) : null}

          {active && messages.length === 0 && spark ? (
            <View style={{ gap: space.sm, marginTop: space.md }}>
              <T variant="small" style={{ textAlign: 'center' }}>{t('Nie wiesz, jak zacząć? Dotknij, żeby wpisać:')}</T>
              {icebreakers(card, me?.city, matchId).map((line) => (
                <Pressable key={line} accessibilityRole="button" accessibilityLabel={t('Wpisz: {text}', { text: line })} onPress={() => setText(line)}
                  style={({ pressed }) => ({ alignSelf: 'center', maxWidth: '92%', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: pressed ? colors.glassStrong : colors.glass, paddingHorizontal: space.lg, paddingVertical: space.md })}>
                  <T style={{ textAlign: 'center' }}>{line}</T>
                </Pressable>
              ))}
            </View>
          ) : null}

          {active ? messages.map((m, i) => {
            const mine = m.senderId === me?.id;
            const seenHere = mine && m.id === lastMineId && readUpTo(messages, i, chat?.readUpTo ?? null);
            const fresh = (freshIds.current[m.id] ??= !seen.current.has(m.id));
            const myReaction = m.reactions?.find((r) => r.mine)?.emoji;
            if (m.kind === 'goodbye') return <GoodbyeBubble key={m.id} body={m.body} mine={mine} />;
            return (
              <Appear key={m.id} from={mine ? 'right' : 'left'} pop={fresh} index={0} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', gap: 6 }} skip={!fresh}>
              {/* Dotknięcie wiadomości = wybór reakcji (8.12.2026). */}
              <Pressable onPress={() => setPickFor((cur) => (cur === m.id ? null : m.id))} onLongPress={() => setPickFor(m.id)} accessibilityHint={t('Dotknij, aby zareagować')}
                style={{ alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: colors.glassBorder }}>
                {m.kind === 'voice'
                  ? <VoiceMessage url={m.audioUrl} ms={m.audioMs ?? 0} mine={mine} />
                  : <T style={{ color: mine ? colors.textOnAccent : colors.text, fontFamily: mine ? font.semibold : font.regular }}>{m.body}</T>}
              </Pressable>
              <ReactionPills list={m.reactions} mine={mine} onToggle={(e) => react(m, myReaction === e ? null : e)} />
              {pickFor === m.id ? <ReactionPicker mine={mine} current={myReaction} onPick={(e) => react(m, e)} onClose={() => setPickFor(null)} /> : null}
              {seenHere ? <T variant="small" style={{ alignSelf: 'flex-end', fontSize: 12, color: colors.textMuted }} accessibilityLiveRegion="polite">{t('Przeczytane')}</T> : null}
              {!mine && m.warn ? <ScamNotice kind={m.warn} onReport={() => { setReason('inne'); setDetails(t('Podejrzana wiadomość: prośba o pieniądze, dane do płatności albo link.')); setReporting(true); }} /> : null}
              </Appear>
            );
          }) : null}

          {active && chat?.typing ? (
            <View accessibilityLiveRegion="polite" accessibilityLabel={t('{name} pisze…', { name: spark?.name ?? '' })}
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.glassStrong, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
              <TypingDots />
              <T variant="small" style={{ color: colors.textMuted }}>{t('{name} pisze…', { name: spark?.name ?? '' })}</T>
            </View>
          ) : null}

          {/* Cicha rozmowa (8.12.2026): 2 dni bez odpowiedzi – podpowiedź, jak wrócić do rozmowy. */}
          {active && !ended && spark?.quiet === 'waiting' && messages.length > 0 && messages[messages.length - 1].senderId !== me?.id ? (
            <GlassCard style={{ gap: space.sm, marginTop: space.sm }}>
              <T style={{ fontFamily: font.semibold }}>{t('{name} czeka na Twoją odpowiedź. Może tak?', { name: spark.name })}</T>
              {icebreakers(card, me?.city, `${matchId}-cisza`).slice(0, 2).map((line) => (
                <Pressable key={line} accessibilityRole="button" accessibilityLabel={t('Wpisz: {text}', { text: line })} onPress={() => setText(line)}
                  style={({ pressed }) => ({ borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: pressed ? colors.glassStrong : colors.glass, padding: space.md })}>
                  <T>{line}</T>
                </Pressable>
              ))}
              {/* 10.12.2026: albo życzliwe pożegnanie zamiast znikania. */}
              <Pressable accessibilityRole="button" onPress={() => setByeOpen(true)} style={{ alignSelf: 'center', paddingVertical: space.xs }}>
                <T variant="small" style={{ color: colors.accent, fontFamily: font.semibold }}>{t('Nie chcesz kontynuować? Zakończ z szacunkiem')}</T>
              </Pressable>
            </GlassCard>
          ) : null}

        </ScrollView>
      </Screen>

      <PairQuestionSheet state={pq} name={spark?.name ?? ''} visible={pqOpen} onAnswer={(i) => void answerPq(i)}
        onDiscuss={(line) => { setText(line); setPqOpen(false); }} onClose={() => setPqOpen(false)} />
      <DateIdeasSheet visible={ideasOpen} name={spark?.name ?? ''} ideas={dateIdeas(card?.sharedTags ?? [], matchId, card?.shape)}
        onPropose={(line) => { setIdeasOpen(false); setText(line); }}
        onPlan={(place) => { setIdeasOpen(false); setPlaceHint(place); setDateOpen(true); }}
        onClose={() => setIdeasOpen(false)} />
      <DateSheet visible={dateOpen} name={spark?.name ?? ''} plan={spark?.date} initialPlace={placeHint}
        onSave={async (place, at) => { const plan = await api.planDate(matchId, place, at); await loadSpark(); return plan; }} onClose={() => setDateOpen(false)} />
      <HelpSheet visible={helpOpen} name={spark?.name ?? ''} onReport={() => { setHelpOpen(false); setReporting(true); }} onClose={() => setHelpOpen(false)} />

      <GoodbyeSheet visible={byeOpen} name={spark?.name ?? ''} onSend={endChat} onClose={() => setByeOpen(false)} />
      <SheetModal visible={menu} onRequestClose={() => setMenu(false)} dim={0.8}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }} onPress={() => setMenu(false)}>
          <GlassCard style={{ gap: space.sm }}>
            <Button title={t('Zgłoś')} variant="danger" onPress={() => { setMenu(false); setReporting(true); }} />
            <Button title={t('Zablokuj')} variant="danger" onPress={() => spark && confirm(t('Zablokować?'), t('{name} nie będzie mogła/mógł do Ciebie pisać ani Cię zobaczyć.', { name: spark.name }), t('Zablokuj'), async () => { setMenu(false); await api.block(spark.otherId); goTo('/sparks', `/spark/${matchId}`); })} />
            <Button title={t('Zamknij')} variant="ghost" onPress={() => setMenu(false)} />
          </GlassCard>
        </Pressable>
      </SheetModal>

      <SheetModal visible={pickApp} onRequestClose={() => setPickApp(false)} dim={0.8}>
        <Pressable style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }} onPress={() => setPickApp(false)}>
          <GlassCard style={{ gap: space.sm }}>
            <T variant="heading">{t('Znaleźliśmy się')}</T>
            <T variant="small">{t('Gdzie chcecie dalej rozmawiać? {name} musi to potwierdzić. Konta w Nexo zostają.', { name: spark?.name ?? '' })}</T>
            {(['instagram', 'messenger', 'inna'] as const).map((a) => (
              <Button key={a} title={t(FOUND_APP_NAMES[a])} variant="secondary" onPress={() => propose(a)} />
            ))}
            <Button title={t('Anuluj')} variant="ghost" onPress={() => setPickApp(false)} />
          </GlassCard>
        </Pressable>
      </SheetModal>

      <SheetModal visible={reporting} onRequestClose={() => setReporting(false)} dim={0.85}>
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.lg }}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="heading">{t('Zgłoś: {name}', { name: spark?.name ?? '' })}</T>
            <T variant="small">{t('Zgłoszona osoba zostaje od razu zawieszona do czasu weryfikacji przez moderatora. Rozmowa zostanie zamknięta, a osoba zablokowana.')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {REPORT_REASONS.map((r) => <Chip key={r.id} label={t(r.label)} selected={reason === r.id} onPress={() => setReason(r.id)} />)}
            </View>
            <Field label={t('Szczegóły (opcjonalnie)')} value={details} onChangeText={setDetails} multiline maxLength={1000} />
            <Button title={t('Wyślij zgłoszenie')} variant="danger" onPress={submitReport} />
            <Button title={t('Anuluj')} variant="ghost" onPress={() => setReporting(false)} />
          </GlassCard>
        </View>
      </SheetModal>
    </KeyboardAvoidingView>
  );
}

/** Czy druga osoba przeczytała wiadomość o indeksie `i`: wskaźnik z serwera to id wiadomości (liczba), w demo – id z listy. */
function readUpTo(list: Message[], i: number, upTo: string | null): boolean {
  if (!upTo) return false;
  const at = list.findIndex((m) => m.id === upTo);
  if (at >= 0) return i <= at;
  const a = Number(list[i].id);
  const b = Number(upTo);
  return Number.isFinite(a) && Number.isFinite(b) && a <= b;
}

/** Trzy kropki „pisze…” – rozjaśniają się po kolei. */
function TypingDots() {
  const [k, setK] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setK((x) => (x + 1) % 3), 400);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityElementsHidden importantForAccessibility="no">
      {[0, 1, 2].map((d) => <View key={d} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text, opacity: d === k ? 1 : 0.35 }} />)}
    </View>
  );
}
