import { TypeChangeCard } from '../../components/TypeChange';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Button } from '../../components/Button';
import { renderTypeGraphic, typeGraphicData } from '../../lib/typeGraphic';
import { shareImage } from '../../lib/share';
import { Eyebrow, IconRow, ProgressRow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Chip, Footer, Row, Screen } from '../../components/ui';
import { ageFromBirthdate } from '../../lib/matching';
import { describeSeeking } from '../../content/copy';
import { useSession } from '../../lib/session';
import { font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';
import { VerifiedBadge } from '../../components/VerifiedBadge';

/** Zakładka „Ty”: profil, Twój typ (z gustu), gust i ustawienia. */
export default function Me() {
  const router = useRouter();
  const { me } = useSession();
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  if (!me) return null;
  // 8.12.2026: grafika „Mój typ według Nexo” do relacji (tylko w przeglądarce – rysuje ją canvas).
  const shareType = async () => {
    setSharing(true);
    setShareNote(null);
    try {
      const png = await renderTypeGraphic(typeGraphicData(me), me.displayName ?? '');
      const r = await shareImage(png, 'moj-typ-nexo.png', t('Mój typ według Nexo ✨'));
      if (r === 'downloaded') setShareNote(t('Zapisano obrazek – dodaj go w relacji na Instagramie.'));
      if (r === 'failed') setShareNote(t('Nie udało się przygotować obrazka. Spróbuj ponownie.'));
    } catch {
      setShareNote(t('Nie udało się przygotować obrazka. Spróbuj ponownie.'));
    }
    setSharing(false);
  };
  const pct = Math.round(me.confidence * 100);
  // Twój typ = to, co zaznaczono w „Twój gust”.
  const typeText = describeSeeking(me);
  const hasTaste = Object.keys(me.lookPrefs ?? {}).length > 0;
  const age = me.birthdate ? ageFromBirthdate(me.birthdate) : null;
  return (
    <Screen header="Ty" tabBar verified={!!me.verified}>
      <Row style={{ gap: space.lg }}>
        <Portrait uri={me.photoUrl} hue={330} seed={me.id} style={{ width: 84, height: 84, borderRadius: radius.lg }} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <T style={{ fontFamily: font.bold, fontSize: 28 }}>{me.displayName}{age ? `, ${age}` : ''}</T>
            {me.verified ? <VerifiedBadge /> : null}
          </View>
          <T variant="muted">{me.city ?? t('Bez miasta')}</T>
        </View>
      </Row>
      <GlassCard style={{ gap: space.md }}>
        <T variant="label">{t('Twój typ · {pct}% poznany', { pct })}</T>
        <ProgressRow value={pct / 100} label="" />
        {typeText ? <T style={{ fontSize: 17, lineHeight: 24 }}>{typeText}</T> : null}
        {!hasTaste ? <T variant="small">{t('Zaznacz w „Twój gust”, co Ci się podoba – Nexo opisze tu Twój typ dokładniej.')}</T> : null}
        {Platform.OS === 'web' && me.answers?.length ? (
          <Button title={t('Udostępnij „Mój typ” na Instagramie')} variant="secondary" loading={sharing} onPress={() => void shareType()} />
        ) : null}
        {shareNote ? <T variant="small">{shareNote}</T> : null}
      </GlassCard>
      <TypeChangeCard me={me} />
      <Eyebrow>{t('Twoje miejsce')}</Eyebrow>
      <View style={{ gap: space.xs }}>
        <IconRow icon="camera" title={t('Twoje zdjęcia')} subtitle={t('Na karcie: {n} z {max}', { n: me.photos?.length ?? (me.photoUrl ? 1 : 0), max: 6 })} onPress={() => router.push('/menu/zdjecia')} />
        <IconRow icon="person" title={t('Edytuj profil')} subtitle={t('Imię, zdjęcie, miasto, kogo szukasz')} onPress={() => router.push('/onboarding/profile')} />
        <IconRow icon="heart" title={t('Twój gust')} subtitle={t('Kogo szukasz, wygląd i styl życia')} onPress={() => router.push('/menu/gust')} />
        <IconRow icon="chat" title={t('Pytania w profilu')} subtitle={me.prompts?.length ? t('Odpowiedzi na karcie: {n} z 3', { n: me.prompts.length }) : t('Do 3 krótkich odpowiedzi na Twojej karcie')} onPress={() => router.push('/menu/pytania')} />
        <IconRow icon="shield" title={t('Weryfikacja zdjęcia')} subtitle={me.verified ? t('Zdjęcie zweryfikowane ✓') : t('Selfie i znaczek na Twojej karcie')} onPress={() => router.push('/menu/weryfikacja')} />
        <IconRow icon="drop" title="Liquid Glass" subtitle={t('Rozmycie i załamanie szkła')} onPress={() => router.push('/menu/szklo')} />
        <IconRow icon="info" title={t('Informacje')} subtitle={t('Jak Nexo proponuje osoby')} onPress={() => router.push('/menu/informacje')} />
        <IconRow icon="settings" title={t('Ustawienia')} subtitle={t('Konto, powiadomienia i zgody')} onPress={() => router.push('/menu/settings')} />
      </View>
      <Footer />
    </Screen>
  );
}
