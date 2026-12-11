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
import { WEEKDAYS } from '../../lib/liveIsland';
import { Icon } from '../Icon';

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

/**
 * Bańka z dniem randki obok wyspy w czacie (11.12.2026, styl 4 z artefaktu „Nexo – randka w wyspie, pytanie dnia pod wyspą”):
 * u góry dzień („DZIŚ”, „JUTRO”, „PT”), pod nim godzina; po spotkaniu – „?” (Nexo pyta, jak poszło).
 */
export function dateBadge(plan: DatePlan, name: string): { top: string; bottom: string; label: string; ask: boolean } {
  if (plan.ask) return { top: '', bottom: '?', label: t('Jak poszło spotkanie z {name}?', { name }), ask: true };
  const d = new Date(plan.at);
  const diff = Math.round((dayStart(d).getTime() - dayStart(new Date()).getTime()) / 864e5);
  const top = diff === 0 ? t('dziś') : diff === 1 ? t('jutro') : t(WEEKDAYS[d.getDay()]);
  return { top: top.toUpperCase(), bottom: hhmm(d), label: t('Randka: {place}, {when}', { place: plan.place, when: whenLabel(plan.at) }), ask: false };
}

/** Mały przycisk w karcie randki w wyspie. */
function IslandButton({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={4}
      style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center', alignItems: 'center',
        borderColor: danger ? 'rgba(255,120,120,0.5)' : colors.glassBorder, backgroundColor: pressed ? colors.glassStrong : colors.glass })}>
      <T style={{ fontSize: 14, fontFamily: font.semibold, color: danger ? '#FFB4B4' : colors.text }}>{label}</T>
    </Pressable>
  );
}

/**
 * Randka na górze otwartej wyspy w czacie (11.12.2026, zamiast karty na początku rozmowy – nie trzeba przewijać do góry):
 * miejsce i godzina, „Zmień”, „Wyślij znajomej osobie”, „Odwołaj”; po spotkaniu „Jak poszło?”.
 */
export function DateIslandCard({ plan, name, onChange, onShare, onCancel, onOk, onHelp }: {
  plan: DatePlan; name: string; onChange: () => void; onShare: () => void; onCancel: () => void; onOk: () => void; onHelp: () => void;
}) {
  const badge = dateBadge(plan, name);
  return (
    <View style={{ gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: 'rgba(255,107,181,0.14)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          {plan.ask ? <T style={{ fontFamily: font.black, fontSize: 22, color: colors.textOnAccent }}>?</T> : <Icon name="calendar" size={22} color={colors.textOnAccent} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: font.bold, fontSize: 16, lineHeight: 21 }}>{plan.ask ? badge.label : t('Randka: {place}, {when}', { place: plan.place, when: whenLabel(plan.at) })}</T>
          <T variant="small">{plan.ask ? t('Daj znać, że wszystko OK. Jeśli coś było nie tak – jesteśmy tu.') : t('{name} tego nie widzi.', { name })}</T>
        </View>
      </View>
      {/* Przyciski jeden pod drugim, na całą szerokość (styl 4). */}
      <View style={{ gap: space.sm }}>
        {plan.ask ? (
          <>
            <IslandButton label={t('Wszystko OK')} onPress={onOk} />
            <IslandButton label={t('Potrzebuję pomocy')} danger onPress={onHelp} />
          </>
        ) : (
          <>
            <IslandButton label={t('Zmień')} onPress={onChange} />
            <IslandButton label={t('Wyślij znajomej osobie')} onPress={onShare} />
            <IslandButton label={t('Odwołaj')} danger onPress={onCancel} />
          </>
        )}
      </View>
    </View>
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
