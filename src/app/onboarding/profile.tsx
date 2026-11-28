import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../../components/Button';
import { Portrait } from '../../components/Portrait';
import { T } from '../../components/Text';
import { Chip, ErrorText, Field, Row, Screen, Stepper } from '../../components/ui';
import { GENDER_LABELS, SEEKING_LABELS } from '../../content/copy';
import { api, toNexoError } from '../../lib/api';
import { GENDERS, type Gender } from '../../lib/matching';
import { routeFor } from '../../lib/routing';
import { useSession } from '../../lib/session';
import { radius, space } from '../../theme/tokens';

export default function ProfileSetup() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [name, setName] = useState(me?.displayName ?? '');
  const [bio, setBio] = useState(me?.bio ?? '');
  const [gender, setGender] = useState<Gender | null>(me?.gender ?? null);
  const [seeking, setSeeking] = useState<Gender[]>(me?.seeking ?? []);
  const [minAge, setMinAge] = useState(me?.minAge ?? 18);
  const [maxAge, setMaxAge] = useState(Math.min(me?.maxAge ?? 60, 99));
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
      await api.saveProfile({ displayName: name.trim(), bio: bio.trim(), gender, seeking, minAge, maxAge, photoUri: photo });
      router.replace(routeFor(await refresh()));
    } catch (e) {
      setError(toNexoError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <T variant="label">Krok 2 z 5</T>
      <T variant="title" accessibilityRole="header">O Tobie</T>
      <Row>
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Wybierz zdjęcie" style={{ width: 96, height: 128, borderRadius: radius.md, overflow: 'hidden' }}>
          <Portrait uri={photo ?? me?.photoUrl ?? null} hue={330} style={{ flex: 1 }} />
        </Pressable>
        <View style={{ flex: 1, gap: space.xs }}>
          <T>Zdjęcie (opcjonalne)</T>
          <T variant="small">Widzą je tylko osoby, które Nexo Ci pokaże. Usuwamy z niego metadane, np. lokalizację.</T>
        </View>
      </Row>
      <Field label="Imię" value={name} onChangeText={setName} maxLength={40} autoComplete="given-name" />
      <Field label="Kilka słów o sobie" value={bio} onChangeText={setBio} maxLength={300} multiline hint={`${bio.length}/300`} />

      <T variant="label">Kim jesteś?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GENDERS.map((g) => <Chip key={g} label={GENDER_LABELS[g]} selected={gender === g} onPress={() => setGender(g)} />)}
      </View>

      <T variant="label">Kogo szukasz? (możesz wybrać kilka)</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {GENDERS.map((g) => <Chip key={g} label={SEEKING_LABELS[g]} selected={seeking.includes(g)} onPress={() => toggleSeeking(g)} />)}
      </View>
      <T variant="small">Pokażemy Ci tylko osoby, które szukają kogoś takiego jak Ty – i odwrotnie. Nikt nie trafi do kogoś, kto go nie szuka.</T>

      <Row>
        <Stepper label="Wiek od" value={minAge} min={18} max={maxAge} onChange={setMinAge} />
        <Stepper label="Wiek do" value={maxAge} min={minAge} max={99} onChange={setMaxAge} />
      </Row>

      <ErrorText>{error}</ErrorText>
      <Button title="Dalej" onPress={submit} loading={busy} disabled={!name.trim() || !gender || seeking.length === 0} />
    </Screen>
  );
}
