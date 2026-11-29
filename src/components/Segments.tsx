import { StyleSheet, View } from 'react-native';
import { colors, space } from '../theme/tokens';

/** Krótkie paski postępu pod górną pigułką (jak w relacjach): która to osoba w bieżącej piątce. */
export function Segments({ count, index }: { count: number; index: number }) {
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={`Osoba ${index + 1} z ${count}`}
      accessibilityValue={{ min: 1, max: count, now: index + 1 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.bar, i <= index && styles.on]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xs + 2, alignSelf: 'center', width: 236 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,244,247,0.28)' },
  on: { backgroundColor: colors.text },
});
