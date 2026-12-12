import { Icon } from './Icon';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { GlassCard } from './GlassCard';
import { T } from './Text';
import { api, type Me } from '../lib/api';
import { passkeySupported } from '../lib/passkey';
import { colors, font, radius, space } from '../theme/tokens';
import { t } from '../i18n';

const KEY = 'nexo-zabezpiecz-konto';
/** Przypomnienie pojawia się dzień po założeniu konta; „✕” chowa je na tydzień. */
const AFTER_MS = 864e5;
const SNOOZE_MS = 7 * 864e5;

function snoozed(): boolean {
  try {
    return Date.now() - Number(globalThis.localStorage?.getItem(KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
}

/** Czy przypominać o zabezpieczeniu konta: brak klucza dostępu, konto starsze niż dzień, nie schowane. */
export function recoveryNeeded(me: Me | null): boolean {
  if (!me || api.demo || me.passkeys === undefined || me.passkeys > 0 || !me.createdAt) return false;
  return Date.now() - Date.parse(me.createdAt) > AFTER_MS && !snoozed();
}

/**
 * „Zabezpiecz konto” w Odkrywaj (12.12.2026): logowanie jest tylko kodem konta, pokazanym raz – po wyczyszczeniu
 * przeglądarki albo zmianie telefonu bez niego konto przepada. Pigułka prowadzi do Ustawień (klucz dostępu, nowy kod).
 */
export function RecoveryNudge() {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const close = () => {
    try {
      globalThis.localStorage?.setItem(KEY, String(Date.now()));
    } catch {
      // bez pamięci – schowane do przeładowania
    }
    setHidden(true);
  };
  const passkey = passkeySupported();
  return (
    <GlassCard padded={false} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, paddingLeft: 6, paddingRight: 4, paddingVertical: 4, alignSelf: 'center', maxWidth: 360 }}>
      <Pressable onPress={() => router.push('/menu/settings')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="key" size={16} color="#fff" strokeWidth={2} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 17 }} numberOfLines={1}>{passkey ? t('Zabezpiecz konto Face ID') : t('Masz zapisany kod konta?')}</T>
          <T style={{ fontSize: 11, lineHeight: 14, color: colors.textMuted }} numberOfLines={1}>{t('Bez tego nie odzyskasz konta na nowym telefonie')}</T>
        </View>
      </Pressable>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('Schowaj')} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
        <T style={{ color: colors.textMuted, fontSize: 15 }}>✕</T>
      </Pressable>
    </GlassCard>
  );
}
