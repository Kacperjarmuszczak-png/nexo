import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../../components/Button';
import { Eyebrow, ProgressRow } from '../../components/bits';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Row, Screen, Stepper } from '../../components/ui';
import { GENDER_LABELS, SEEKING_LABELS } from '../../content/copy';
import { api, toNexoError } from '../../lib/api';
import { GENDERS, type Gender } from '../../lib/matching';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { radius, space } from '../../theme/tokens';
import { t } from '../../i18n';

export default function ProfileSetup() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const editing = me?.onboardingStep === 'done';
  const [name, setName] = useState(me?.displayName ?? '');
  const [bio, setBio] = useState(me?.bio ?? '');
  const [city, setCity] = useState(me?.city ?? '');
  const [gender, setGender] = useState<Gender | null>(me?.gender ?? null);
  const [seeking, setSeeking] = useState<Gender[]>(me?.seeking ?? []);
  const [minAge, setMinAge] = useState(me?.minAge ?? 18);
  const [maxAge, setMaxAge] = useState(Math.min(me?.maxAge ?? 35, 35));
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 0.9, exif: false });
    if (!res.canceled) setPhoto(res.assets[0].uri);
  };

  const toggleSeeking = (g: Gender) => setSeeking((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]));

  const submit = async () => {
    if (!gender) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveProfile({ displayName: name.trim(), bio: bio.trim(), city: city.trim(), gender, seeking, minAge, maxAge, photoUri: photo });
      const next = await refresh();
      editing ? router.back() : router.replace(routeFor(next));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={t('Profil')}
      menu={false}
      footer={<><ErrorText>{error}</ErrorText><Button title={editing ? t('Zapisz') : t('Dalej')} onPress={submit} loading={busy} disabled={!name.trim() || !gender || seeking.length === 0} /></>}
    >
      {editing ? null : <ProgressRow value={2 / 5} label={t('Krok 2 z 5')} />}
      <Eyebrow>{t('O Tobie')}</Eyebrow>
      <T variant="title" accessibilityRole="header">{t('Kim jesteś?')}</T>
      <Row>
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={t('Wybierz zdjęcie')} style={{ width: 96, height: 128, borderRadius: radius.md, overflow: 'hidden' }}>
          <Portrait uri={photo ?? me?.photoUrl ?? null} hue={330} style={{ flex: 1 }} />
          {!photo && !me?.photoUrl ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 30 }}>+</T></View> : null}
        </Pressable>
        <View style={{ flex: 1, gap: space.xs }}>
          <T>{t('Zdjęcie (opcjonalne)')}</T>
          <T variant="small">{t('Widzą je tylko osoby, które Nexo Ci pokaże. Usuwamy z niego metadane, np. lokalizację.')}</T>
        </View>
      </Row>
      <Field label={t('Imię')} value={name} onChangeText={setName} maxLength={40} autoComplete="given-name" />
      <Field label={t('Miasto (opcjonalnie)')} value={city} onChangeText={setCity} maxLength={40} placeholder={t('np. Kraków')} hint={t('Wpisujesz sam(a). Nexo nie używa lokalizacji telefonu.')} />
      <Field label={t('Kilka słów o sobie')} value={bio} onChangeText={setBio} maxLength={300} multiline hint={`${bio.length}/300`} />

      <T variant="label">{t('Jestem')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GENDERS.map((g) => <Chip key={g} label={t(GENDER_LABELS[g])} selected={gender === g} onPress={() => setGender(g)} />)}
      </View>

      <T variant="label">{t('Szukam (możesz wybrać kilka)')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GENDERS.map((g) => <Chip key={g} label={t(SEEKING_LABELS[g])} selected={seeking.includes(g)} onPress={() => toggleSeeking(g)} />)}
      </View>
      <T variant="small">{t('Pokażemy Ci tylko osoby, które szukają kogoś takiego jak Ty – i odwrotnie.')}</T>

      <Row>
        <Stepper label={t('Wiek od')} value={minAge} min={18} max={maxAge} onChange={setMinAge} />
        <Stepper label={t('Wiek do')} value={maxAge} min={minAge} max={35} onChange={setMaxAge} />
      </Row>
    </Screen>
  );
}
