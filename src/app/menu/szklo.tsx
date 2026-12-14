import { Image, Platform, View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { Icon } from '../../components/Icon';
import { Slider } from '../../components/Slider';
import { T } from '../../components/Text';
import { Chip, Screen, ToggleRow } from '../../components/ui';
import { GLASS_DEFAULTS, GLASS_LIMITS, GLASS_PRESETS, setGlassPrefs, useGlassPrefs, type GlassPrefs } from '../../lib/glassPrefs';
import { colors, font, radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

const PHOTO = require('../../../assets/people/szymon/01.jpg');
const WEB = Platform.OS === 'web';

type Num = 'blur' | 'band' | 'force' | 'chroma';
const ROWS: { key: Num; label: string; hint: string; show: (v: number) => string; real?: boolean }[] = [
  { key: 'blur', label: 'Rozmycie środka', hint: 'Jak mocno szkło rozmywa to, co pod nim', show: (v) => `${v} px` },
  { key: 'band', label: 'Szerokość brzegu', hint: 'Pas przy krawędzi, w którym tło się zagina', show: (v) => `${v} px`, real: true },
  { key: 'force', label: 'Siła załamania', hint: 'Jak daleko zagina się obraz przy brzegu', show: (v) => v.toFixed(1), real: true },
  { key: 'chroma', label: 'Tęcza przy brzegu', hint: 'Rozszczepienie kolorów jak w pryzmacie', show: (v) => v.toFixed(2), real: true },
];

const same = (a: GlassPrefs, b: GlassPrefs) => a.real === b.real && a.blur === b.blur && a.band === b.band && a.force === b.force && a.chroma === b.chroma;

/**
 * Ty → „Liquid Glass” (14.12.2026, prośba właściciela: suwaki z podglądu „Nexo – prawdziwe szkło” jako własna personalizacja,
 * kafelek `szklo` do dodania do wyspy). Zmiana od razu w całej aplikacji, zapis na tym urządzeniu (`src/lib/glassPrefs.ts`).
 */
export default function GlassSettings() {
  const g = useGlassPrefs();
  return (
    <Screen header="Liquid Glass">
      {/* podgląd: szkło nad zdjęciem – załamanie widać na brzegach pigułki i karty */}
      <View style={{ height: 220, borderRadius: radius.lg, overflow: 'hidden' }}>
        <Image source={PHOTO} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
        <View style={{ flex: 1, justifyContent: 'space-between', padding: space.md }}>
          <GlassCard padded={false} style={{ alignSelf: 'center', borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm, flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Icon name="drop" size={18} />
            <T style={{ fontFamily: font.bold }}>{t('Podgląd')}</T>
          </GlassCard>
          <GlassCard style={{ gap: 2 }}>
            <T style={{ fontFamily: font.bold }}>{t('Tak wygląda szkło w Nexo')}</T>
            <T variant="small">{t('Przesuń suwaki – zmiana od razu w całej aplikacji.')}</T>
          </GlassCard>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GLASS_PRESETS.map((s) => <Chip key={s.name} small label={t(s.name)} selected={same(g, s.prefs)} onPress={() => setGlassPrefs(s.prefs)} />)}
      </View>

      <GlassCard style={{ gap: space.md }}>
        <ToggleRow
          label={t('Prawdziwe szkło')}
          description={WEB ? t('Załamanie światła i tęcza przy brzegu') : t('Załamanie przy brzegu działa w wersji w przeglądarce')}
          value={g.real}
          disabled={!WEB}
          onChange={(real) => setGlassPrefs({ real })}
        />
        {ROWS.map((r) => {
          const off = (r.real && !g.real) || !WEB;
          return (
            <View key={r.key} style={{ gap: 2, opacity: off ? 0.45 : 1 }} pointerEvents={off ? 'none' : 'auto'}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T style={{ fontFamily: font.bold }}>{t(r.label)}</T>
                <T style={{ color: colors.textMuted }}>{r.show(g[r.key])}</T>
              </View>
              <T variant="small">{t(r.hint)}</T>
              <Slider label={t(r.label)} value={g[r.key]} {...GLASS_LIMITS[r.key]} onChange={(v) => setGlassPrefs({ [r.key]: v })} />
            </View>
          );
        })}
      </GlassCard>

      <Button title={t('Przywróć domyślne')} variant="secondary" disabled={same(g, GLASS_DEFAULTS)} onPress={() => setGlassPrefs(GLASS_DEFAULTS)} />
      <T variant="small" style={{ textAlign: 'center' }}>{t('Ustawienie zapisuje się na tym urządzeniu.')}</T>
    </Screen>
  );
}
