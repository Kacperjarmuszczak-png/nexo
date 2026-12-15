import { useEffect, useState, type ReactNode } from 'react';
import { screenShown } from '../lib/startup';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View, type TextInputProps, type ViewStyle, type StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, MIN_TOUCH, radius, space } from '../theme/tokens';
import { GlassCard } from './GlassCard';
import { BackdropDim, EdgeCover, GlowBackground } from './GlowBackground';
import { LinearGradient } from './Gradient';
import { ScreenMotion } from './ScreenMotion';
import { HeaderPill, LARGE_ISLAND_H, type IslandAction, type IslandDate, type IslandPerson } from './HeaderPill';
import { bottomOffset, tabBarSpace } from './TabBar';
export { Chip } from './ui-chip';
import { T } from './Text';
import { DEFAULT_PALETTE, usePalette } from '../theme/palette';
import { t } from '../i18n';
import { usePathname } from 'expo-router';
import { DESKTOP_MAIN, useDesktop } from '../lib/desktop';

export const FOOTER_TEXT = '© 2026 Kacper Jarmuszczak, twórca aplikacji Nexo.';

/** Stopka z autorem. `polish` – zawsze po polsku (panel, /testy: te ekrany nie są tłumaczone). */
export function Footer({ polish = false }: { polish?: boolean } = {}) {
  return <T variant="small" style={{ textAlign: 'center', marginTop: space.sm, fontSize: 13 }}>{polish ? FOOTER_TEXT : t(FOOTER_TEXT)}</T>;
}

/** Kolor osłony pod wyspą – górna, śliwkowa część obrazu tła (`zachod-gwiazdy`). */
const TOP_SCRIM = 'rgba(38,9,27,0.99)';
/** Na ilu pikselach pod pigułkami osłona gaśnie. */
const SCRIM_FADE = 36;

/** Wysokość górnej kapsułki „Nexo · widok” (patrz HeaderPill). */
const PILL_HEIGHT = MIN_TOUCH + 12;

/** Ile miejsca od góry zajmuje unosząca się kapsułka (dla list przewijanych pod nią). */
export function headerSpace(insetTop: number, large = false): number {
  return insetTop + space.sm + (large ? LARGE_ISLAND_H : PILL_HEIGHT) + space.lg;
}

/**
 * Ekran: tło z poświatą, górna kapsułka „Nexo · widok” unosząca się stale w tym samym miejscu
 * (treść przewija się pod nią – bez osobnego pola z tłem), treść i opcjonalna stopka przypięta
 * nisko przy dolnej krawędzi (np. „Dalej”, pole wiadomości). `tabBar` zostawia miejsce na pasek zakładek.
 */
export function Screen({ children, header, menu = true, footer, scroll = true, style, tabBar = false, bleed = false, person, actions, count, verified, onSettings, settingsLabel, onBack, bigIsland = false, glassFooter = false, keyboardOpen = false, islandFrom, islandDate, underIsland, progress, dim = false }: {
  /** Rozmowa (12.12.2026, „Czytelność”): tło przyciemnione ku dołowi – dymki i podpisy czytelne na jasnym zachodzie. */
  dim?: boolean;
  /** Quiz: postęp w wyspie zamiast nazwy ekranu (`HeaderPill progress`). */
  progress?: { index: number; total: number };
  children: ReactNode; header?: string; menu?: boolean; footer?: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; tabBar?: boolean;
  /** Rozmowa: zdjęcie osoby w bańce wyspy i akcje rozmowy w otwartej wyspie. */
  person?: IslandPerson; actions?: IslandAction[];
  /** Profil osoby ze zweryfikowanym zdjęciem – kółko przy wyspie pokazuje na zmianę procent i zielony ✓. */
  verified?: boolean;
  /** Ikona ustawień w pigułce (ekran bez menu, np. czat testerów). */
  onSettings?: () => void;
  settingsLabel?: string;
  /** Czat, profil osoby: okrągły przycisk „wstecz” obok wyspy (7.12.2026 – w aplikacji z ekranu początkowego nie ma gestu wstecz). */
  onBack?: () => void;
  /** Czat: liczba wymienionych wiadomości – kółko w pigułce wyspy. */
  count?: number;
  /** Treść na cały ekran (np. zdjęcie karty) – bez marginesów; kapsułka i pasek leżą na niej. */
  bleed?: boolean;
  /** Większa wyspa – /testy i panel /admin (10.12.2026). */
  bigIsland?: boolean;
  /**
   * Stopka jako szklany pasek nad treścią (10.12.2026, czat testerów – ze zrzutu właściciela): treść przewija się pod nim
   * i rozmywa, zamiast urywać się twardą krawędzią nad polem wiadomości.
   */
  glassFooter?: boolean;
  /** Klawiatura otwarta (web, rozmowa na /testy): stopka bez dolnego marginesu na pasek domowy – stoi tuż nad klawiaturą. */
  keyboardOpen?: boolean;
  /** Wyspa przy wejściu przechodzi z innego rozmiaru (/testy: lista ↔ rozmowa, 10.12.2026). */
  islandFrom?: 'large' | 'small';
  /** Czat z umówioną randką (11.12.2026): bańka z dniem obok wyspy, karta randki na górze otwartej wyspy. */
  islandDate?: IslandDate;
  /** Rząd tuż pod wyspą (czat: Pytanie dnia, Pomysł na randkę) – stoi w miejscu, treść przewija się pod nim. */
  underIsland?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const pal = usePalette();
  // Laptop (opcja C): na zakładkach głównych zamiast wyspy jest pigułka ✎ i dock (`DeskPill`, `DeskDock`).
  const pathname = usePathname();
  const desktop = useDesktop();
  const showHeader = !!header && !(desktop && DESKTOP_MAIN.includes(pathname));
  const headerTop = insets.top + space.sm;
  const contentTop = header ? headerSpace(insets.top, bigIsland) : insets.top + space.lg;
  const nearBottom = bottomOffset(insets.bottom);
  const bottom = tabBar ? tabBarSpace(insets.bottom) : 0;
  const [footerH, setFooterH] = useState(0);
  const [underH, setUnderH] = useState(0);
  const underTop = headerTop + PILL_HEIGHT + space.sm;
  const floating = !!footer && glassFooter;
  useEffect(() => screenShown(), []);
  return (
    <View style={{ flex: 1, backgroundColor: pal.bgTop }}>
      <GlowBackground />
      {dim ? <BackdropDim /> : null}
      <ScreenMotion dim={dim}>
      {bleed ? (
        <View style={StyleSheet.absoluteFill}>{children}</View>
      ) : scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.content, { paddingTop: contentTop, paddingBottom: space.xl + (floating ? footerH : footer ? 0 : bottom || nearBottom) }, style]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1, paddingTop: contentTop, paddingBottom: space.md + (footer ? 0 : bottom || nearBottom) }, style]}>{children}</View>
      )}
      {floating ? (
        <GlassCard padded={false} onLayout={(e) => setFooterH(e.nativeEvent.layout.height)} style={[styles.footerGlass, { borderColor: pal.glassRim }]}>
          {/* przyciemnienie: tekst przewijany pod paskiem nie miesza się z polem wiadomości */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(22,6,15,0.55)' }]} />
          <View style={[styles.footer, { paddingTop: space.md, paddingBottom: nearBottom }]}>{footer}</View>
        </GlassCard>
      ) : footer ? <View style={[styles.footer, { paddingBottom: keyboardOpen ? space.sm : (tabBar ? space.md + bottom : nearBottom) }]}>{footer}</View> : null}
      {underIsland ? (
        <>
          {/* Osłona (11.12.2026, z nagrania właściciela): rozmowa chowa się pod wyspą i pigułkami w kolor tła,
              zamiast prześwitywać między pigułkami i nad wyspą. Osobna warstwa – bez opacity na rodzicu szkła. */}
          <LinearGradient pointerEvents="none" colors={[TOP_SCRIM, TOP_SCRIM, 'rgba(38,9,27,0)']} locations={[0, (underTop + underH) / (underTop + underH + SCRIM_FADE), 1]}
            style={[styles.scrim, { height: underTop + underH + SCRIM_FADE }]} />
          <View pointerEvents="box-none" onLayout={(e) => setUnderH(e.nativeEvent.layout.height)} style={[styles.header, { top: underTop }]}>{underIsland}</View>
        </>
      ) : null}
      </ScreenMotion>
      {/* krawędź przewijania (15.12.2026): treść chowa się pod wyspą i paskiem zakładek zamiast prześwitywać przez szkło; poza ScreenMotion – stoi przy przejściach */}
      {scroll && !bleed && !underIsland && showHeader ? <EdgeCover top={headerTop + PILL_HEIGHT + space.xs} bottom={tabBar ? bottom - space.sm : 0} /> : null}
      {showHeader ? (
        <View pointerEvents="box-none" style={[styles.header, { top: headerTop }]}>
          <HeaderPill title={header} menu={menu} person={person} actions={actions} count={count} verified={verified} onSettings={onSettings} settingsLabel={settingsLabel} onBack={onBack} large={bigIsland} morphFrom={islandFrom} date={islandDate} progress={progress} />
        </View>
      ) : null}
    </View>
  );
}

export function Field({ label, hint, ...rest }: TextInputProps & { label: string; hint?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="label">{label}</T>
      <TextInput
        placeholderTextColor={p.textMuted}
        accessibilityLabel={label}
        accessibilityHint={hint}
        {...rest}
        style={[styles.input, { color: p.text, borderColor: p.glassBorder, backgroundColor: p.glass }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, rest.style]}
      />
      {hint ? <T variant="small">{hint}</T> : null}
    </View>
  );
}

export function Checkbox({ checked, onChange, children, label }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; label: string }) {
  const p = usePalette();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} onPress={() => onChange(!checked)} style={styles.checkRow}>
      <View style={[styles.box, { borderColor: p.accent }, checked && { backgroundColor: p.accent }]}>{checked ? <T style={{ color: p.textOnAccent, fontFamily: font.bold }}>✓</T> : null}</View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function ToggleRow({ label, description, value, onChange, disabled }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const p = usePalette();
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <T>{label}</T>
        {description ? <T variant="small">{description}</T> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: p.accent, false: p.accent === DEFAULT_PALETTE.accent ? '#3a3a3c' : '#3a3833' }}
        thumbColor={p.text}
      />
    </View>
  );
}

export function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ gap: space.xs }} accessible accessibilityLabel={`${label}: ${value} procent`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T style={{ fontSize: 17 }}>{label}</T>
        <T style={{ color: colors.accent, fontFamily: font.bold, fontSize: 17 }}>{value}%</T>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.max(2, Math.min(100, value))}%` }]} />
      </View>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const p = usePalette();
  if (!children) return null;
  return <T accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ color: p.danger }}>{children}</T>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', gap: space.md, alignItems: 'center' }, style]}>{children}</View>;
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <T variant="label">{label}</T>
      <Row style={{ gap: space.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: mniej', { label })} onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn}>
          <T variant="heading">−</T>
        </Pressable>
        <T variant="heading" style={{ minWidth: 36, textAlign: 'center' }} accessibilityLabel={`${label}: ${value}`}>{value}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: więcej', { label })} onPress={() => onChange(Math.min(max, value + 1))} style={styles.stepBtn}>
          <T variant="heading">+</T>
        </Pressable>
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 9 },
  header: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center', zIndex: 10 },
  content: { paddingHorizontal: space.lg, gap: space.lg, width: '100%', maxWidth: 520, alignSelf: 'center' },
  footerGlass: { position: 'absolute', left: 0, right: 0, bottom: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderBottomWidth: 0 },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, width: '100%', maxWidth: 520, alignSelf: 'center', gap: space.sm },
  input: {
    minHeight: MIN_TOUCH + 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    color: colors.text, paddingHorizontal: space.lg, paddingVertical: space.md, fontFamily: font.regular, fontSize: 17,
  },
  checkRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: space.xs },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: colors.accent },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: MIN_TOUCH + 8 },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  stepBtn: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass,
    alignItems: 'center', justifyContent: 'center',
  },
});
