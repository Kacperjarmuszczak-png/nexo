// Powiadomienia na telefon przez przeglądarkę (Web Push, 5.12.2026) – czat testerów (/testy) i panel (/admin).
// Service worker: public/sw.js. Na iPhonie działa tylko ze strony dodanej do ekranu początkowego (iOS 16.4+).
// Ta sama przeglądarka ma jedną subskrypcję dla obu miejsc – to, gdzie jest włączona, pamięta localStorage.
import { Platform } from 'react-native';

export type PushPlace = 'tester' | 'admin';
export type PushSupport = 'ok' | 'ios-install' | 'unsupported';
type Save = (subscription: PushSubscriptionJSON | null, endpoint?: string) => Promise<void>;

const flag = (place: PushPlace) => `nexo-push-${place}`;
const web = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

export function pushSupport(): PushSupport {
  if (!web()) return 'unsupported';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (ios && !standalone) return 'ios-install';
  return ok ? 'ok' : 'unsupported';
}

/** Android poza aplikacją z ekranu głównego – karta podpowiada, jak dodać ikonę (powiadomienia i tak działają w Chrome). */
export function androidInBrowser(): boolean {
  if (!web()) return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  return /Android/i.test(navigator.userAgent) && !standalone;
}

let reg: Promise<ServiceWorkerRegistration> | null = null;
/** Rejestracja service workera – raz, już przy wejściu na ekran (jak na stronie fotograficznej), żeby dotknięcie „Włącz” nie czekało. */
export function registration() {
  reg ??= navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return reg;
}

/** Czy powiadomienia są włączone w tym miejscu na tym urządzeniu. Przy okazji odświeża zapis na serwerze. */
export async function pushEnabled(place: PushPlace, save: Save): Promise<boolean> {
  if (pushSupport() !== 'ok' || localStorage.getItem(flag(place)) !== '1' || Notification.permission !== 'granted') return false;
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub) {
    localStorage.removeItem(flag(place));
    return false;
  }
  await save(sub.toJSON()).catch(() => undefined);
  return true;
}

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Włącza powiadomienia (pyta o zgodę – wywoływać prosto z dotknięcia przycisku). Zwraca komunikat błędu albo null. */
export async function enablePush(place: PushPlace, serverKey: string, save: Save): Promise<string | null> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'Brak zgody na powiadomienia. Włącz je w ustawieniach telefonu dla tej strony (Ustawienia → Powiadomienia) i spróbuj jeszcze raz.';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(serverKey) }));
  await save(sub.toJSON());
  localStorage.setItem(flag(place), '1');
  return null;
}

/** Wyłącza powiadomienia w tym miejscu (subskrypcja zostaje, jeśli drugie miejsce jej używa). */
export async function disablePush(place: PushPlace, save: Save): Promise<void> {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) await save(null, sub.endpoint);
  localStorage.removeItem(flag(place));
  const other: PushPlace = place === 'tester' ? 'admin' : 'tester';
  if (sub && localStorage.getItem(flag(other)) !== '1') await sub.unsubscribe().catch(() => undefined);
}
