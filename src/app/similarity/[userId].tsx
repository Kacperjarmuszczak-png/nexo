import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../../components/Gradient';
import { BLUR_FADE, BlurSheet } from '../../components/BlurSheet';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { PromptCards } from '../../components/PromptCards';
import { SimilarityMap } from '../../components/SimilarityMap';
import { Portrait } from '../../components/Portrait';
import { Segments } from '../../components/Segments';
import { realPhotosFor } from '../../components/faces';
import { T } from '../../components/Text';
import { Chip, ErrorText, ScoreBar, Screen, headerSpace } from '../../components/ui';
import { bottomOffset } from '../../components/TabBar';
import { api, peekCard, peekSparkWith, toNexoError, type Card, type ReportReason, type Spark } from '../../lib/api';
import { ReportSheet } from '../../components/ReportSheet';
import { backOr } from '../../lib/nav';
import { colors, font, space } from '../../theme/tokens';
import { t } from '../../i18n';
import { RespectBadge, VerifiedBadge } from '../../components/VerifiedBadge';

// Nazwy wymiarów od nowych pytań (4.12.2026): zaufanie, dystans do siebie, konflikty, bliskość (klucze w kodzie bez zmian).
const LABELS = { tempo: 'Zaufanie', humor: 'Dystans do siebie', rozmowa: 'Konflikty', granice: 'Bliskość' } as const;
const label = (k: keyof typeof LABELS) => t(LABELS[k]);

/**
 * 7. Profil osoby (projekt 4, wybór właściciela 30.11.2026): jedno zdjęcie na cały ekran, niżej płynnie rozmyte,
 * a na nim szklane karty – o mnie, dlaczego pasujecie (podobieństwo), wspólne. Otwiera się z czatu i z karty w Odkrywaj.
 * U góry zwykła pigułka z kółkiem „ile Nexo zna Twój typ”.
 */
export default function Profile() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [photo, setPhoto] = useState(0);
  // Karta zwykle jest już znana (Odkrywaj, czat) – ekran od razu ma zdjęcie i dane, bez „Ładowanie…”.
  const [card, setCard] = useState<Card | null | undefined>(() => peekCard(userId) ?? undefined);
  const [spark, setSpark] = useState<Spark | null>(() => peekSparkWith(userId));
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('falszywy_profil');

  useEffect(() => {
    api.getCard(userId).then(setCard).catch(() => setCard((c) => c ?? null));
    api.listSparks().then((all) => setSpark(all.find((s) => s.otherId === userId) ?? null)).catch(() => undefined);
  }, [userId]);

  const approve = async () => {
    setError(null);
    try {
      const { matchId } = await api.decide(userId, 'approve');
      if (matchId) router.replace({ pathname: '/spark/[matchId]', params: { matchId } });
      else setApproved(true);
    } catch (e) {
      setError(toNexoError(e).message);
    }
  };

  // Zgłoszenie bez rozmowy (12.12.2026): np. osoba wygląda na niepełnoletnią albo profil jest fałszywy.
  const report = async (reason: ReportReason, details: string) => {
    await api.report(userId, spark?.matchId ?? null, reason, details);
    setReporting(false);
    backOr('/discover');
  };
  const openReport = (reason: ReportReason) => {
    setReportReason(reason);
    setReporting(true);
  };

  const footer = spark ? (
    // Bez „Napisz wiadomość” (prośba właściciela 30.11.2026) – tylko powrót do miejsca, z którego otwarto profil.
    <Button title={t('Wróć')} variant="ghost" onPress={() => backOr('/discover')} />
  ) : card && !approved ? (
    <><ErrorText>{error}</ErrorText><Button title={t('Tak – jest dopasowanie')} onPress={approve} /><Button title={t('Wróć')} variant="ghost" onPress={() => backOr('/discover')} /></>
  ) : (
    <Button title={t('Wróć')} variant="secondary" onPress={() => backOr('/discover')} />
  );

  // Imię zaczyna się mniej więcej w 40% wysokości – nad nim ostre zdjęcie, niżej rozmyta warstwa z kartami.
  const nameTop = Math.round(height * 0.4);
  const blurTop = nameTop + 40;
  const footerSpace = (spark ? 56 : 64 + 56) + bottomOffset(insets.bottom) + space.xl + space.lg;

  if (card === undefined) {
    // Jeszcze bez danych: od razu zdjęcie (bez napisu „Ładowanie…”), karty pojawią się po chwili.
    return (
      <Screen header="Profil" bleed onBack={() => backOr('/discover')}>
        <Portrait uri={spark?.photoUrl ?? null} hue={spark?.hue ?? 0} seed={userId} style={StyleSheet.absoluteFill} large />
      </Screen>
    );
  }
  if (!card) {
    return (
      <Screen header="Profil">
        <T variant="heading">{t('Ta osoba nie jest już dostępna.')}</T>
        <Button title={t('Wróć')} variant="secondary" onPress={() => backOr('/discover')} />
      </Screen>
    );
  }

  const eyebrow = [card.city, card.age, t('{score}% dopasowania', { score: card.score })].filter(Boolean).join(' · ');
  // Galeria (11.12.2026): kilka zdjęć konta albo zdjęcia profilu przykładowego – dotknięcie prawej / lewej strony zdjęcia.
  const own = card.photoUrl && card.photos && card.photos.length > 1 ? card.photos : null;
  const count = own?.length ?? (card.photoUrl ? 1 : realPhotosFor(card.id)?.length ?? 1);
  const flip = (x: number) => {
    if (x > width * 0.5) setPhoto((i) => Math.min(count - 1, i + 1));
    else setPhoto((i) => Math.max(0, i - 1));
  };
  return (
    <Screen header="Profil" bleed verified={!!card.verified} onBack={() => backOr('/discover')}>
      <Portrait uri={own ? own[photo % own.length] : card.photoUrl} hue={card.hue} seed={card.id} style={StyleSheet.absoluteFill} large photoIndex={photo} />
      {count > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: space.lg, right: space.lg, top: headerSpace(insets.top) - space.sm }}>
          <Segments count={count} index={photo} />
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: blurTop - BLUR_FADE, bottom: 0 }}>
        <BlurSheet />
      </View>
      <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ paddingTop: count > 1 ? 0 : nameTop, paddingHorizontal: space.lg, paddingBottom: footerSpace, gap: space.md }}>
        {count > 1 ? (
          <Pressable
            style={{ height: nameTop - space.md, marginHorizontal: -space.lg }}
            onPress={(e) => flip(e.nativeEvent.pageX)}
            accessibilityRole="button"
            accessibilityLabel={t('Zdjęcie {n} z {count}. Dotknij prawej strony – następne, lewej – poprzednie.', { n: photo + 1, count })}
          />
        ) : null}
        <View style={{ gap: 2 }}>
          <T style={styles.eyebrow}>{eyebrow}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <T accessibilityRole="header" style={styles.name}>{card.name}</T>
            {card.verified ? <VerifiedBadge /> : null}
          </View>
          {card.respectful ? <View style={{ marginTop: 6 }}><RespectBadge /></View> : null}
        </View>
        {card.bio ? (
          <GlassCard style={{ gap: space.xs }}>
            <T variant="small">{t('O mnie')}</T>
            <T style={{ fontSize: 16, lineHeight: 23 }}>{t(card.bio)}</T>
          </GlassCard>
        ) : null}
        <PromptCards prompts={card.prompts} />
        <SimilarityMap shape={card.shape} name={card.name} />
        <GlassCard style={{ gap: space.md }}>
          <T variant="small">{t('Dlaczego pasujecie · {score}% dopasowania', { score: card.score })}</T>
          {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((k) => (
            <ScoreBar key={k} label={label(k)} value={card.breakdown?.[k] ?? 0} />
          ))}
        </GlassCard>
        {(card.sharedTags ?? []).length || card.looksMatched?.length ? (
          <GlassCard style={{ gap: space.sm }}>
            <T variant="small">{t('Wspólne')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {(card.sharedTags ?? []).map((tag) => <Chip key={tag} label={t(tag)} selected small />)}
              {(card.looksMatched ?? []).map((tag) => <Chip key={`g-${tag}`} label={t(tag)} selected={false} small />)}
            </View>
            {card.looksMatched?.length ? <T variant="small">{t('Obramowane – pasuje do Twojego gustu.')}</T> : null}
          </GlassCard>
        ) : null}
        {approved ? <T style={{ color: colors.accent }}>{t('Zatwierdzone. Dopasowanie pojawi się, gdy {name} też zatwierdzi.', { name: card.name })}</T> : null}
        <T variant="small" style={styles.note}>{t('Dopasowanie liczymy w obie strony: jak bardzo pasujecie do tego, czego szuka każde z Was.')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.lg, marginTop: space.sm }}>
          <Pressable onPress={() => openReport('osoba_niepelnoletnia')} accessibilityRole="button" hitSlop={8}>
            <T variant="small" style={styles.link}>{t('Wygląda na niepełnoletnią osobę?')}</T>
          </Pressable>
          <Pressable onPress={() => openReport('falszywy_profil')} accessibilityRole="button" hitSlop={8}>
            <T variant="small" style={styles.link}>{t('Zgłoś profil')}</T>
          </Pressable>
        </View>
      </ScrollView>
      {/* Przyciski na dole: treść chowa się pod ciemnym przejściem, zamiast prześwitywać pod „Wróć”. */}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)', 'rgba(0,0,0,0.94)']} locations={[0, 0.45, 1]} style={[styles.footerShade, { height: footerSpace }]} />
      <View style={[styles.footer, { paddingBottom: bottomOffset(insets.bottom) }]}>{footer}</View>
      <ReportSheet visible={reporting} name={card.name} inChat={!!spark} initialReason={reportReason} onSubmit={report} onClose={() => setReporting(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontFamily: font.bold, fontSize: 13, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.accent, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
  name: { fontFamily: font.black, fontSize: 48, lineHeight: 62, marginVertical: -4, letterSpacing: -1.5, color: colors.text, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 10 },
  note: { color: 'rgba(255,255,255,0.78)' },
  link: { color: 'rgba(255,255,255,0.7)', textDecorationLine: 'underline' },
  footerShade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm, maxWidth: 520, alignSelf: 'center', width: '100%' },
});
