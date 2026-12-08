import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { api, type VerificationStatus } from '../lib/api';
import { useSession } from '../lib/session';
import { VERIFIED_GREEN } from './VerifiedBadge';
import { colors, font, radius, space } from '../theme/tokens';
import { t } from '../i18n';

const KEY = 'nexo-zacheta-weryfikacji';
/** Po „✕” zachęta wraca po 3 dniach. */
const SNOOZE_MS = 3 * 864e5;

function snoozed(): boolean {
  try {
    return Date.now() - Number(globalThis.localStorage?.getItem(KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
}

/**
 * Zachęta do weryfikacji selfie w Odkrywaj (8.12.2026): mała szklana pigułka pod wyspą dla osób bez znaczka ✓
 * (i bez selfie czekającego na decyzję). Dotknięcie = „Weryfikacja zdjęcia”, ✕ chowa na 3 dni.
 */
export function VerifyNudge() {
  const router = useRouter();
  const { me } = useSession();
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [hidden, setHidden] = useState(snoozed);

  useEffect(() => {
    if (me && !me.verified && !hidden) api.getVerification().then(setStatus).catch(() => undefined);
  }, [me, hidden]);

  if (!me || me.verified || hidden || !status || status === 'pending' || status === 'approved') return null;
  const close = () => {
    try {
      globalThis.localStorage?.setItem(KEY, String(Date.now()));
    } catch {
      // bez pamięci – schowane do przeładowania
    }
    setHidden(true);
  };
  return (
    <GlassCard padded={false} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, paddingLeft: 6, paddingRight: 4, paddingVertical: 5, alignSelf: 'center', maxWidth: 360 }}>
      <Pressable onPress={() => router.push('/menu/weryfikacja')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: VERIFIED_GREEN, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: '#fff', fontFamily: font.bold, fontSize: 14, lineHeight: 18 }}>✓</T>
        </View>
        <View style={{ flexShrink: 1 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 17 }} numberOfLines={1}>{status === 'rejected' ? t('Wyślij selfie jeszcze raz') : t('Zweryfikuj zdjęcie')}</T>
          <T style={{ fontSize: 11, lineHeight: 14, color: colors.textMuted }} numberOfLines={1}>{t('Zweryfikowanym profilom łatwiej zaufać')}</T>
        </View>
      </Pressable>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('Schowaj')} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
        <T style={{ color: colors.textMuted, fontSize: 15 }}>✕</T>
      </Pressable>
    </GlassCard>
  );
}
