import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, font, radius, space } from '../theme/tokens';
import { NeonByeLogo } from './NeonByeLogo';
import { T } from './Text';
import { t } from '../i18n';

/** Plan startu (decyzja właściciela 29.11.2026). */
const LAUNCH_DATES = [
  { date: '1 stycznia 2027', label: 'start dla testerów' },
  { date: '1 kwietnia 2027', label: 'oficjalna premiera Nexo' },
];

/** Ekran wyłączonej strony („Do zobaczenia!”): animowane neonowe logo „nexo / bye!” (3.12.2026) na ciemnym, bordowo-czarnym tle. */
export function OfflineScreen() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', zIndex: 1000 }]} accessibilityViewIsModal>
      {/* Ciemne tło jak w podglądzie neonu (3.12.2026): bordowa poświata za logo, dalej czerń */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, DARK_GLOW]} />
      <View style={styles.center}>
        <NeonByeLogo width={300} />
        <T accessibilityRole="header" style={styles.title}>{t('Do zobaczenia!')}</T>
        <T variant="muted" style={styles.text}>{t('Nexo jest wyłączone przez twórcę aplikacji do czasu startu dla testerów. To nie awaria – po prostu przygotowujemy się do premiery 💗')}</T>
        <View style={styles.dates}>
          {LAUNCH_DATES.map((d) => (
            <View key={d.date} style={styles.date}>
              <T style={styles.dateDay}>{t(d.date)}</T>
              <T variant="small" style={styles.dateLabel}>{t(d.label)}</T>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const DARK_GLOW = (Platform.OS === 'web'
  ? { backgroundImage: 'radial-gradient(ellipse 70% 42% at 50% 31%, #3a0a1c 0%, #1c0510 45%, #070103 75%, #000 100%)' }
  : { backgroundColor: '#12040A' }) as ViewStyle;

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  title: { fontFamily: font.black, fontSize: 28, lineHeight: 34, marginTop: 4, textAlign: 'center' },
  dates: { marginTop: space.xl, gap: space.sm, alignSelf: 'stretch', maxWidth: 340, width: '100%', marginHorizontal: 'auto' },
  date: { paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center' },
  dateDay: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, color: colors.accent },
  dateLabel: { marginTop: 2, textAlign: 'center' },
  text: { marginTop: space.sm + 2, textAlign: 'center', fontSize: 15, lineHeight: 24 },
});
