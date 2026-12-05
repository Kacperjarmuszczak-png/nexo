import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassCard } from './GlassCard';
import { usePalette } from '../theme/palette';
import { space } from '../theme/tokens';

/** Okienko pod ikoną ustawień w wyspie (5.12.2026): czat testerów („Konto testera”) i panel. Przewija się na małym ekranie. */
export function SettingsSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const pal = usePalette();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} accessibilityLabel="Zamknij" onPress={onClose} />
      <View style={{ position: 'absolute', top: insets.top + 72, right: space.md, left: space.md, maxWidth: 420, alignSelf: 'flex-end' }} pointerEvents="box-none">
        <ScrollView style={{ maxHeight: height - insets.top - insets.bottom - 72 - space.md }} keyboardShouldPersistTaps="handled">
          <GlassCard style={{ gap: space.sm, backgroundColor: pal.glassSolid }}>{children}</GlassCard>
        </ScrollView>
      </View>
    </Modal>
  );
}
