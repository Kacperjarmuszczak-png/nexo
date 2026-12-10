import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, TextInput, View } from 'react-native';
import { Button } from '../Button';
import { GlassCard } from '../GlassCard';
import { T } from '../Text';
import { Chip } from '../ui';
import { colors, font, radius, space } from '../../theme/tokens';
import type { DatePlan } from '../../lib/api';
import { shareText } from '../../lib/share';
import { formatTime, parseTime } from '../../lib/timeInput';
import { getLang, t } from '../../i18n';

/** Po tylu godzinach od spotkania Nexo pyta „Wszystko OK?” (jak DATE_CHECK_HOURS na serwerze). */
const CHECK_HOURS = 3;

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** „dziś 19:30”, „jutro 19:30”, „pt 12.12, 19:30”. */
export function whenLabel(iso: string): string {
  const d = new Date(iso);
  const diff = Math.round((dayStart(d).getTime() - dayStart(new Date()).getTime()) / 864e5);
  const day = diff === 0 ? t('dziś') : diff === 1 ? t('jutro') : d.toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' });
  return `${day}, ${hhmm(d)}`;
}

/**
 * Tekst dla znajomej osoby (8.12.2026, poprawiony na prośbę właściciela): w punktach – z kim, gdzie, kiedy,
 * godzina graniczna i co zrobić, gdy się nie odezwę (najpierw telefon, potem 112 z miejscem spotkania).
 */
export function dateShareText(plan: { place: string; at: string }, name: string): string {
  const until = hhmm(new Date(Date.parse(plan.at) + CHECK_HOURS * 3600e3));
  return [
    t('Idę na randkę – daję Ci znać na wszelki wypadek.'),
    '',
    t('Z kim: {name} (z aplikacji Nexo)', { name }),
    t('Gdzie: {place}', { place: plan.place }),
    t('Kiedy: {when}', { when: whenLabel(plan.at) }),
    '',
    t('Odezwę się najpóźniej do {until}.', { until }),
    t('Jeśli do tej godziny nie napiszę – zadzwoń do mnie.'),
    t('Jeśli nie odbieram i nie oddzwaniam, dzwoń pod 112 i podaj miejsce spotkania z tej wiadomości.'),
  ].join('\n');
}

/** „Idę na randkę” (8.12.2026): miejsce i godzina, zapis w Nexo i od razu „Udostępnij” znajomej osobie. */
export function DateSheet({ visible, name, plan, initialPlace, onSave, onClose }: {
  visible: boolean; name: string; plan?: DatePlan | null; /** Podpowiedź miejsca z „Pierwszej randki od Nexo” (gdy nie ma planu). */ initialPlace?: string;
  onSave: (place: string, at: string) => Promise<DatePlan | null>; onClose: () => void;
}) {
  const [place, setPlace] = useState('');
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('19:00');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Tylko przy otwarciu – zapis odświeża plan (prop), a komunikat „Skopiowano” ma zostać.
  useEffect(() => {
    if (!visible) return;
    setError(null);
    setNote(null);
    if (plan) {
      const d = new Date(plan.at);
      setPlace(plan.place);
      setTime(hhmm(d));
      setDay(Math.max(0, Math.min(2, Math.round((dayStart(d).getTime() - dayStart(new Date()).getTime()) / 864e5))));
    } else if (initialPlace) setPlace(initialPlace);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const save = async () => {
    const hm = parseTime(time);
    if (!place.trim() || !hm) {
      setError(t('Wpisz miejsce i godzinę, np. 19:30.'));
      return;
    }
    const at = dayStart(new Date());
    at.setDate(at.getDate() + day);
    at.setHours(hm[0], hm[1]);
    try {
      const saved = await onSave(place.trim(), at.toISOString());
      const r = await shareText(dateShareText(saved ?? { place: place.trim(), at: at.toISOString() }, name));
      if (r === 'copied') setNote(t('Skopiowano – wklej w wiadomości do znajomej osoby.'));
      else onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end', padding: space.lg }} onPress={onClose}>
        <Pressable onPress={() => undefined}>
          <GlassCard style={{ gap: space.md }}>
            <T variant="label">{t('Idę na randkę')}</T>
            <T style={{ fontFamily: font.bold, fontSize: 22, lineHeight: 28 }}>{t('Daj znać komuś zaufanemu')}</T>
            <T variant="small">{t('Zapisz, gdzie i kiedy się spotykacie, i wyślij to znajomej osobie. {hours} godziny po spotkaniu Nexo zapyta, czy wszystko OK. {name} tego nie widzi.', { hours: CHECK_HOURS, name })}</T>
            {/* Owijka View: na webie samo pole leżałoby pod szklanym tłem karty (absolute). */}
            <View>
            <TextInput value={place} onChangeText={setPlace} placeholder={t('Miejsce, np. Kawiarnia Pod Arkadami, Rynek 5')} placeholderTextColor={colors.textMuted} maxLength={200}
              accessibilityLabel={t('Miejsce spotkania')}
              style={{ minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, paddingHorizontal: space.md, fontFamily: font.regular, fontSize: 16 }} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
              {[t('Dziś'), t('Jutro'), t('Pojutrze')].map((label, i) => <Chip key={label} label={label} selected={day === i} onPress={() => setDay(i)} />)}
              <TextInput value={time} onChangeText={(v) => setTime(formatTime(v))} placeholder="19:30" placeholderTextColor={colors.textMuted} maxLength={5} inputMode="numeric"
                accessibilityLabel={t('Godzina spotkania')}
                style={{ width: 84, height: 40, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, color: colors.text, textAlign: 'center', fontFamily: font.semibold, fontSize: 16 }} />
            </View>
            {error ? <T style={{ color: colors.danger }}>{error}</T> : null}
            {note ? <T style={{ color: colors.success }}>{note}</T> : null}
            <Button title={note ? t('Gotowe') : t('Zapisz i wyślij znajomej osobie')} onPress={note ? onClose : save} />
            <Button title={t('Anuluj')} variant="ghost" onPress={onClose} />
          </GlassCard>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Karta w rozmowie: zaplanowane spotkanie albo – po nim – „Wszystko OK?”. */
export function DateCard({ plan, name, onShare, onCancel, onOk, onHelp }: {
  plan: DatePlan; name: string; onShare: () => void; onCancel: () => void; onOk: () => void; onHelp: () => void;
}) {
  if (plan.ask) {
    return (
      <GlassCard style={{ gap: space.sm, borderColor: colors.accent }}>
        <T style={{ fontFamily: font.bold, fontSize: 18 }}>{t('Jak poszło spotkanie z {name}?', { name })}</T>
        <T variant="small">{t('Daj znać, że wszystko OK. Jeśli coś było nie tak – jesteśmy tu.')}</T>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title={t('Wszystko OK')} onPress={onOk} style={{ flex: 1 }} />
          <Button title={t('Potrzebuję pomocy')} variant="danger" onPress={onHelp} style={{ flex: 1 }} />
        </View>
      </GlassCard>
    );
  }
  return (
    <GlassCard style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <T style={{ fontSize: 18 }}>📅</T>
        <T style={{ flex: 1, fontFamily: font.semibold }}>{t('Randka: {place}, {when}', { place: plan.place, when: whenLabel(plan.at) })}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: space.lg }}>
        <Pressable onPress={onShare} accessibilityRole="button" hitSlop={8}><T style={{ color: colors.accent, fontFamily: font.semibold, fontSize: 14 }}>{t('Wyślij znajomej osobie')}</T></Pressable>
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8}><T style={{ color: colors.textMuted, fontFamily: font.semibold, fontSize: 14 }}>{t('Odwołaj')}</T></Pressable>
      </View>
    </GlassCard>
  );
}

/** Po „Potrzebuję pomocy”: 112, zgłoszenie osoby, zablokowanie. */
export function HelpSheet({ visible, name, onReport, onClose }: { visible: boolean; name: string; onReport: () => void; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end', padding: space.lg }}>
        <GlassCard style={{ gap: space.md }}>
          <T style={{ fontFamily: font.bold, fontSize: 22 }}>{t('Jesteśmy z Tobą')}</T>
          <T>{t('Jeśli grozi Ci niebezpieczeństwo, zadzwoń pod 112. Możesz też zgłosić osobę {name} – konto zostanie od razu wstrzymane, a moderator to sprawdzi.', { name })}</T>
          <Button title={t('Zadzwoń pod 112')} variant="danger" onPress={() => void Linking.openURL('tel:112').catch(() => undefined)} />
          <Button title={t('Zgłoś: {name}', { name })} variant="secondary" onPress={onReport} />
          <Button title={t('Zamknij')} variant="ghost" onPress={onClose} />
        </GlassCard>
      </View>
    </Modal>
  );
}
