import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import { RoundButton } from '../../components/bits';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Screen, headerSpace } from '../../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOUND_APP_LABELS, FOUND_APP_NAMES, REPORT_REASONS } from '../../content/copy';
import { api, peekCard, peekMessages, peekSpark, type Card, toNexoError, type FoundApp, type Message, type ReportReason, type Spark } from '../../lib/api';
import { useSession } from '../../lib/session';
import { backOr, goTo } from '../../lib/nav';
import { markChatRead } from '../../lib/unread';
import { icebreakers } from '../../lib/icebreakers';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { Appear } from '../../components/Appear';
import { colors, font, MIN_TOUCH, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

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
  const insets = useSafeAreaInsets();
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
    return api.subscribeMessages(matchId, (m) => {
      setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m]));
      markChatRead(matchId);
    });
  }, [matchId, loadSpark]);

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

  const input = active ? (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
      <TextInput
        value={text}
        onChangeText={setText}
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
      {text.trim() ? <RoundButton icon="send" label={t('Wyślij')} variant="accent" size={MIN_TOUCH} onPress={send} /> : null}
    </View>
  ) : undefined;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bgTop }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        header={spark?.name ?? t('Czat')}
        onBack={() => backOr('/sparks')}
        scroll={false}
        style={{ paddingTop: 0 }}
        footer={<><ErrorText>{error}</ErrorText>{input}</>}
        // Wyspa w czacie: imię w pigułce, zdjęcie w bańce, opcje rozmowy po otwarciu.
        person={spark ? { seed: spark.otherId, photoUrl: spark.photoUrl, hue: spark.hue, verified: !!spark.verified } : undefined}
        // Licznik wymienionych wiadomości (obie strony) w kółku w pigułce – gdy rozmowa trwa.
        count={active ? messages.length : undefined}
        actions={spark ? [
          { icon: 'person', title: t('Profil: {name}', { name: spark.name }), subtitle: spark.score != null ? t('Zdjęcie, opis i podobieństwo {score}%', { score: spark.score }) : t('Zdjęcie, opis i podobieństwo'), onPress: () => router.push({ pathname: '/similarity/[userId]', params: { userId: spark.otherId } }) },
          {
            icon: 'heart',
            title: spark.foundConfirmed ? t('Przechodzicie na {app}', { app: appName(spark.foundApp) }) : iProposed ? t('Cofnij „Znaleźliśmy się”') : t('Znaleźliśmy się'),
            subtitle: spark.foundConfirmed ? t('Oboje potwierdziliście · dotknij, aby cofnąć') : iProposed ? t('Czekamy na potwierdzenie: {app}', { app: t(FOUND_APP_NAMES[spark.foundApp ?? 'inna']) }) : t('Przejdźcie razem na Instagram lub Messengera'),
            onPress: foundEachOther,
          },
          { icon: 'x', title: t('Zgłoś lub zablokuj'), subtitle: t('Natychmiast i bezpiecznie'), onPress: () => setMenu(true) },
        ] : undefined}
      >
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md, paddingTop: headerSpace(insets.top) }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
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

          {active ? messages.map((m) => {
            const mine = m.senderId === me?.id;
            const fresh = (freshIds.current[m.id] ??= !seen.current.has(m.id));
            return (
              <Appear key={m.id} from={mine ? 'right' : 'left'} pop={fresh} index={0} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }} skip={!fresh}>
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? colors.accent : colors.glassStrong, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderWidth: mine ? 0 : 1, borderColor: colors.glassBorder }}>
                <T style={{ color: mine ? colors.textOnAccent : colors.text, fontFamily: mine ? font.semibold : font.regular }}>{m.body}</T>
              </View>
              </Appear>
            );
          }) : null}

        </ScrollView>
      </Screen>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end', padding: space.lg }} onPress={() => setMenu(false)}>
          <GlassCard style={{ gap: space.sm }}>
            <Button title={t('Zgłoś')} variant="danger" onPress={() => { setMenu(false); setReporting(true); }} />
            <Button title={t('Zablokuj')} variant="danger" onPress={() => spark && confirm(t('Zablokować?'), t('{name} nie będzie mogła/mógł do Ciebie pisać ani Cię zobaczyć.', { name: spark.name }), t('Zablokuj'), async () => { setMenu(false); await api.block(spark.otherId); goTo('/sparks', `/spark/${matchId}`); })} />
            <Button title={t('Zamknij')} variant="ghost" onPress={() => setMenu(false)} />
          </GlassCard>
        </Pressable>
      </Modal>

      <Modal visible={pickApp} transparent animationType="fade" onRequestClose={() => setPickApp(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end', padding: space.lg }} onPress={() => setPickApp(false)}>
          <GlassCard style={{ gap: space.sm }}>
            <T variant="heading">{t('Znaleźliśmy się')}</T>
            <T variant="small">{t('Gdzie chcecie dalej rozmawiać? {name} musi to potwierdzić. Konta w Nexo zostają.', { name: spark?.name ?? '' })}</T>
            {(['instagram', 'messenger', 'inna'] as const).map((a) => (
              <Button key={a} title={t(FOUND_APP_NAMES[a])} variant="secondary" onPress={() => propose(a)} />
            ))}
            <Button title={t('Anuluj')} variant="ghost" onPress={() => setPickApp(false)} />
          </GlassCard>
        </Pressable>
      </Modal>

      <Modal visible={reporting} transparent animationType="slide" onRequestClose={() => setReporting(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end', padding: space.lg }}>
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
      </Modal>
    </KeyboardAvoidingView>
  );
}
