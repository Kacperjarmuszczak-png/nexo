import { useRouter } from 'expo-router';
import { goTo } from '../../lib/nav';
import { View } from 'react-native';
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
  if (!me) return null;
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
        {typeText ? <T style={{ fontSize: 16, lineHeight: 23 }}>{typeText}</T> : null}
        {!hasTaste ? <T variant="small">{t('Zaznacz w „Twój gust”, co Ci się podoba – Nexo opisze tu Twój typ dokładniej.')}</T> : null}
      </GlassCard>
      <Eyebrow>{t('Twoje miejsce')}</Eyebrow>
      <View style={{ gap: space.xs }}>
        <IconRow icon="person" title={t('Edytuj profil')} subtitle={t('Imię, zdjęcie, miasto, kogo szukasz')} onPress={() => router.push('/onboarding/profile')} />
        <IconRow icon="heart" title={t('Twój gust')} subtitle={t('Kogo szukasz, wygląd i styl życia')} onPress={() => router.push('/menu/gust')} />
        <IconRow icon="shield" title={t('Weryfikacja zdjęcia')} subtitle={me.verified ? t('Zdjęcie zweryfikowane ✓') : t('Selfie i znaczek na Twojej karcie')} onPress={() => router.push('/menu/weryfikacja')} />
        <IconRow icon="star" title={t('Podobieństwo')} subtitle={t('Wyniki z Waszych dopasowań')} onPress={() => goTo('/results', '/me')} />
        <IconRow icon="info" title={t('Informacje')} subtitle={t('Jak Nexo proponuje osoby')} onPress={() => router.push('/menu/informacje')} />
        <IconRow icon="settings" title={t('Ustawienia')} subtitle={t('Konto, powiadomienia i zgody')} onPress={() => router.push('/menu/settings')} />
      </View>
      <Footer />
    </Screen>
  );
}
