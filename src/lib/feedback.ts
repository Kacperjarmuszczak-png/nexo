import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { FeedbackKind, FeedbackStatus, TesterPlatform, TesterStatus } from './api';

export const FEEDBACK_KINDS: { id: FeedbackKind; label: string }[] = [
  { id: 'blad', label: 'Błąd' },
  { id: 'konto', label: 'Konto / logowanie' },
  { id: 'pomysl', label: 'Pomysł' },
  { id: 'pytanie', label: 'Pytanie' },
  { id: 'inne', label: 'Inne' },
];
/** Zdjęcie albo nagranie wymagane tylko przy błędzie (3.12.2026); pomysły, pytania itd. mogą być bez plików. */
export const mediaRequired = (kind: FeedbackKind) => kind === 'blad';

export const FEEDBACK_KIND_LABEL = Object.fromEntries(FEEDBACK_KINDS.map((k) => [k.id, k.label])) as Record<FeedbackKind, string>;

export const FEEDBACK_STATUSES: { id: FeedbackStatus; label: string }[] = [
  { id: 'nowe', label: 'Nowe' },
  { id: 'w_toku', label: 'W toku' },
  { id: 'zamkniete', label: 'Zamknięte' },
];

export const TESTER_PLATFORMS: { id: TesterPlatform; label: string }[] = [
  { id: 'ios', label: 'iPhone' },
  { id: 'android', label: 'Android' },
  { id: 'web', label: 'Przeglądarka' },
];

/** Pole urządzenia zależne od platformy (wymagane przy zapisie do testów). */
export const DEVICE_FIELD: Record<TesterPlatform, { label: string; placeholder: string }> = {
  ios: { label: 'Model iPhone’a', placeholder: 'np. iPhone 13' },
  android: { label: 'Model telefonu', placeholder: 'np. Samsung Galaxy S23' },
  web: { label: 'Nazwa przeglądarki', placeholder: 'np. Chrome, Safari, Firefox' },
};

export const TESTER_STATUSES: { id: TesterStatus; label: string }[] = [
  { id: 'nowy', label: 'Nowy' },
  { id: 'zaproszony', label: 'Zaproszony' },
  { id: 'aktywny', label: 'Aktywny' },
  { id: 'odrzucony', label: 'Odrzucony' },
];

export const APP_VERSION = Constants.expoConfig?.version ?? '';
export const PLATFORM = Platform.OS;

/** „2 godz. temu”, „3 dni temu” – krótko, do list w panelu. */
export function timeAgo(iso: string, nowMs = Date.now()): string {
  const min = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'przed chwilą';
  if (min < 60) return `${min} min temu`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} godz. temu`;
  const d = Math.round(h / 24);
  return d === 1 ? 'wczoraj' : `${d} dni temu`;
}

/** Lista testerów jako CSV (np. do arkusza albo zaproszeń w TestFlight / Google Play). */
export function testersCsv(rows: { name: string; platform: string; device: string | null; city: string | null; status: string; createdAt: string }[]): string {
  const esc = (v: string | null) => `"${(v ?? '').replace(/"/g, '""')}"`;
  const head = 'imie,platforma,urzadzenie,miasto,status,zapis';
  return [head, ...rows.map((r) => [r.name, r.platform, r.device, r.city, r.status, r.createdAt.slice(0, 10)].map(esc).join(','))].join('\n');
}
