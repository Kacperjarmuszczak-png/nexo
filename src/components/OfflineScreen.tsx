import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, font, radius, space } from '../theme/tokens';
import { GlowBackground } from './GlowBackground';
import { NexoByeLogo } from './NexoByeLogo';
import { T } from './Text';

/** Plan startu (decyzja właściciela 29.11.2026). */
const LAUNCH_DATES = [
  { date: '1 stycznia 2027', label: 'start dla testerów' },
  { date: '1 kwietnia 2027', label: 'oficjalna premiera Nexo' },
];

/** Ekran wyłączonej strony (projekt 4 „Do zobaczenia!”): przechylone logo na różowej poświacie. */
export function OfflineScreen() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgTop, zIndex: 1000 }]} accessibilityViewIsModal>
      <GlowBackground />
      {/* Różowa poświata za logo (520 px, za logo – nad środkiem ekranu) */}
      <View style={styles.glow} pointerEvents="none">
        <Svg width={GLOW} height={GLOW}>
          <Defs>
            <RadialGradient id="nexoOfflineGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} />
              <Stop offset="0.65" stopColor={colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={GLOW} height={GLOW} fill="url(#nexoOfflineGlow)" />
        </Svg>
      </View>
      <View style={styles.center}>
        <View style={{ transform: [{ rotate: '-6deg' }] }}>
          <NexoByeLogo size={140} />
        </View>
        <T accessibilityRole="header" style={styles.title}>Do zobaczenia!</T>
        <T variant="muted" style={styles.text}>{'Nexo jest wyłączone przez twórcę aplikacji do czasu startu dla testerów. To nie awaria – po prostu przygotowujemy się do premiery 💗'}</T>
        <View style={styles.dates}>
          {LAUNCH_DATES.map((d) => (
            <View key={d.date} style={styles.date}>
              <T style={styles.dateDay}>{d.date}</T>
              <T variant="small" style={styles.dateLabel}>{d.label}</T>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const GLOW = 520;

const styles = StyleSheet.create({
  glow: { position: 'absolute', left: '50%', top: '50%', width: GLOW, height: GLOW, marginLeft: -GLOW / 2, marginTop: -GLOW / 2 - 150 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  title: { fontFamily: font.black, fontSize: 28, lineHeight: 34, marginTop: 34, textAlign: 'center' },
  dates: { marginTop: space.xl, gap: space.sm, alignSelf: 'stretch', maxWidth: 340, width: '100%', marginHorizontal: 'auto' },
  date: { paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center' },
  dateDay: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, color: colors.accent },
  dateLabel: { marginTop: 2, textAlign: 'center' },
  text: { marginTop: space.sm + 2, textAlign: 'center', fontSize: 15, lineHeight: 24 },
});
