import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow } from '../../components/bits';
import { GlassCard } from '../../components/GlassCard';
import { T } from '../../components/Text';
import { Checkbox, Screen } from '../../components/ui';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { colors, font, space } from '../../theme/tokens';

/** Kod konta – pokazywany raz, po założeniu konta lub wygenerowaniu nowego kodu w ustawieniach. */
export default function AccountCode() {
  const { code = '', from } = useLocalSearchParams<{ code?: string; from?: string }>();
  const router = useRouter();
  const { refresh } = useSession();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (Platform.OS === 'web' && globalThis.navigator?.clipboard) {
      await globalThis.navigator.clipboard.writeText(code).catch(() => undefined);
      setCopied(true);
      return;
    }
    await Share.share({ message: `Mój kod konta Nexo: ${code}` }).catch(() => undefined);
  };

  const next = async () => {
    if (from === 'settings') return router.back();
    router.replace(routeFor(await refresh()));
  };

  return (
    <Screen header="Kod konta" menu={false} footer={<Button title="Dalej" disabled={!saved} onPress={next} />}>
      <Eyebrow>Zapisz go teraz</Eyebrow>
      <T variant="title" accessibilityRole="header">Twój kod konta.</T>
      <GlassCard style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
        <T selectable accessibilityLabel={`Kod konta: ${code.split('').join(' ')}`} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.bold, fontSize: 21, letterSpacing: 1, color: colors.accent, textAlign: 'center' }}>{code}</T>
        <Button title={copied ? 'Skopiowano' : Platform.OS === 'web' ? 'Kopiuj' : 'Zapisz / udostępnij sobie'} variant="secondary" onPress={copy} />
      </GlassCard>
      <View style={{ gap: space.sm }}>
        <T variant="muted">Tym kodem zalogujesz się na innym urządzeniu lub po wylogowaniu. Pokazujemy go tylko teraz – nie mamy maila, na który moglibyśmy go wysłać.</T>
        <T variant="muted">Nikomu go nie podawaj. Gdy ktoś go pozna, w Ustawieniach wygenerujesz nowy.</T>
      </View>
      <Checkbox label="Zapisałem/am kod" checked={saved} onChange={setSaved}><T>Zapisałem/am kod w bezpiecznym miejscu.</T></Checkbox>
    </Screen>
  );
}
