import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, StyleSheet, useWindowDimensions } from 'react-native';
import { reducedMotion } from '../lib/motion';

/**
 * Okienko od dołu bez przenikania szkła (11.12.2026, z nagrania właściciela): `Modal animationType="fade"` zmieniał
 * przezroczystość całej warstwy, a na webie rodzic z `opacity` < 1 wyłącza `backdrop-filter` – przez pierwsze klatki karta była
 * przezroczysta i prześwitywała przez nią rozmowa. Tu gaśnie / zapala się tylko przyciemnienie (osobna warstwa), a treść
 * wjeżdża od dołu samym ruchem, więc szkło jest rozmyte od pierwszej klatki.
 */
export function SheetModal({ visible, onRequestClose, dim = 0.75, children }: {
  visible: boolean; onRequestClose: () => void;
  /** Przyciemnienie tła (0–1). */
  dim?: number;
  /** Treść na cały ekran (zwykle Pressable zamykający + karta) – bez własnego koloru tła. */
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const [shown, setShown] = useState(visible);
  const k = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (visible) setShown(true);
    const still = reducedMotion();
    Animated.timing(k, { toValue: visible ? 1 : 0, duration: still ? 0 : visible ? 320 : 240, easing: Easing.out(Easing.cubic), useNativeDriver: false })
      .start(({ finished }) => { if (finished && !visible) setShown(false); });
  }, [visible, k]);
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onRequestClose}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${dim})`, opacity: k }]} />
      <Animated.View style={{ flex: 1, transform: [{ translateY: k.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>
        {children}
      </Animated.View>
    </Modal>
  );
}
