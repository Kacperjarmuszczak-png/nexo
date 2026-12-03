import { useRouter } from 'expo-router';
import { backOr } from '../../lib/nav';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { GlassCard } from '../../components/GlassCard';
import { SeekingCard } from '../../components/SeekingCard';
import { T } from '../../components/Text';
import { Chip, ErrorText, Footer, ScoreBar, Screen } from '../../components/ui';
import { api, toNexoError } from '../../lib/api';
import { LOOK_TRAITS, TASTE_CONFIDENCE_MAX, tasteCompleteness, type LookPrefs, type Looks } from '../../lib/matching';
import { useSession } from '../../lib/session';
import { describeSeeking } from '../../content/copy';
import { colors, space } from '../../theme/tokens';
import { t } from '../../i18n';

/** Menu → Twój gust: wygląd i styl życia – kim jesteś i co Ci się podoba. Wszystko opcjonalne. */
export default function Gust() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [looks, setLooks] = useState<Looks>(me?.looks ?? {});
  const [prefs, setPrefs] = useState<LookPrefs>(me?.lookPrefs ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Zaznaczenia z konta wczytujemy, gdy dane konta już są (ekran bywa otwierany zaraz po starcie aplikacji,
  // zanim się wczytają) – inaczej pola były puste, a „Zapisz” nadpisywało gust tym, co akurat zaznaczono.
  const loaded = useRef(!!me);
  useEffect(() => {
    if (loaded.current || !me) return;
    loaded.current = true;
    setLooks(me.looks ?? {});
    setPrefs(me.lookPrefs ?? {});
  }, [me]);

  const toggleOwn = (trait: string, option: string) => {
    setSaved(false);
    setLooks((l) => {
      const next = { ...l };
      if (next[trait] === option) delete next[trait];
      else next[trait] = option;
      return next;
    });
  };
  const toggleLike = (trait: string, option: string) => {
    setSaved(false);
    setPrefs((p) => {
      const cur = p[trait] ?? [];
      const list = cur.includes(option) ? cur.filter((x) => x !== option) : [...cur, option];
      const next = { ...p };
      if (list.length) next[trait] = list;
      else delete next[trait];
      return next;
    });
  };

  // Czy coś zmieniono względem zapisanego gustu (wtedy podpowiedź „zapisz”).
  const changed = !!me && (JSON.stringify(looks) !== JSON.stringify(me.looks ?? {}) || JSON.stringify(prefs) !== JSON.stringify(me.lookPrefs ?? {}));
  const anyLike = (trait: string, all: string[]) => {
    setSaved(false);
    setPrefs((p) => {
      const next = { ...p };
      if ((p[trait]?.length ?? 0) >= all.length) delete next[trait];
      else next[trait] = all;
      return next;
    });
  };

  // Zapis automatyczny: chwilę po każdej zmianie (bez przycisku „Zapisz”) – opis „Twój typ” i procent
  // aktualizują się same, także w menu i na zakładce „Ty”. Zapisujemy tylko to, co faktycznie zmieniono.
  const latest = useRef({ looks, prefs });
  latest.current = { looks, prefs };
  useEffect(() => {
    if (!me || !changed) return undefined;
    const timer = setTimeout(async () => {
      setBusy(true);
      setError(null);
      try {
        await api.saveLooks(latest.current.looks, latest.current.prefs);
        await refresh();
        setSaved(true);
      } catch (e) {
        setError(toNexoError(e).message);
      } finally {
        setBusy(false);
      }
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [looks, prefs, changed]);

  // Opis na żywo – z tego, co właśnie zaznaczono (jeszcze przed zapisem).
  const liveText = describeSeeking(me ? { ...me, lookPrefs: prefs } : null);

  return (
    <Screen
      header="Twój gust"
      footer={<><T variant="small" style={{ textAlign: 'center' }}>{!me ? t('Wczytywanie…') : busy || changed ? t('Zapisywanie…') : saved ? t('Zapisano automatycznie ✓') : t('Zmiany zapisują się same')}</T><Button title={t('Wróć')} variant="secondary" onPress={() => backOr('/me')} /></>}
    >
      <T variant="title" accessibilityRole="header">{t('Twój gust.')}</T>
      <SeekingCard />
      <T variant="muted">{t('Wygląd i styl życia: kim jesteś i co Ci się podoba. Wszystko opcjonalne – pomiń, co chcesz. To nie filtr: osoby pasujące do Twojego gustu dostają wyższy wynik, a na karcie zobaczysz, w czym pasują.')}</T>
      {/* Gust wlicza się do „Twój typ poznany w X%” (do +45%) – pasek rośnie na bieżąco z każdą odpowiedzią. */}
      <GlassCard style={{ gap: space.sm }}>
        <ScoreBar label={t('Gust wypełniony')} value={Math.round(tasteCompleteness(looks, prefs) * 100)} />
        <T variant="small">{t('Im więcej uzupełnisz, tym lepiej Nexo zna Twój typ – sam gust daje do {max}%, resztę dokładają Twoje decyzje „Tak” / „Nie”. Teraz: Twój typ poznany w {pct}%.', { max: Math.round(TASTE_CONFIDENCE_MAX * 100), pct: Math.round((me?.confidence ?? 0) * 100) })}</T>
      </GlassCard>
      {liveText ? (
        <GlassCard style={{ gap: space.xs }}>
          <T variant="label">{t('Twój typ według Nexo')}</T>
          <T style={{ fontSize: 15, lineHeight: 22 }}>{liveText}</T>
        </GlassCard>
      ) : null}
      {LOOK_TRAITS.map((trait) => (
        <GlassCard key={trait.id} style={{ gap: space.sm }}>
          <T variant="label">{t(trait.label)}</T>
          <T variant="small">{t(trait.own)}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {trait.options.map((o) => <Chip key={o.id} small label={t(o.label)} selected={looks[trait.id] === o.id} onPress={() => toggleOwn(trait.id, o.id)} />)}
          </View>
          <T variant="small" style={{ marginTop: space.xs }}>{t(trait.likes)}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {trait.options.map((o) => <Chip key={o.id} small label={t(o.label)} selected={!!prefs[trait.id]?.includes(o.id)} onPress={() => toggleLike(trait.id, o.id)} />)}
          </View>
          {/* „Bez znaczenia” to też odpowiedź: zaznacza wszystko, zapisuje się i liczy do wypełnienia gustu. */}
          <View style={{ flexDirection: 'row' }}>
            <Chip small label={t('Bez znaczenia')} selected={(prefs[trait.id]?.length ?? 0) >= trait.options.length} onPress={() => anyLike(trait.id, trait.options.map((o) => o.id))} />
          </View>
        </GlassCard>
      ))}
      <ErrorText>{error}</ErrorText>
      <Footer />
    </Screen>
  );
}
