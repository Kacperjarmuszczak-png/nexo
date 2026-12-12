// Powiadomienia na telefon przez przeglądarkę (Web Push, 5.12.2026) – czat testerów (/testy) i panel (/admin).
// Service worker: public/sw.js. Na iPhonie działa tylko ze strony dodanej do ekranu początkowego (iOS 16.4+).
// Od 12.12.2026 także konto randkowe w wersji webowej (Ustawienia → „Powiadomienia”, miejsce `user`).
// Ta sama przeglądarka ma jedną subskrypcję dla wszystkich miejsc – to, gdzie jest włączona, pamięta localStorage.
import { Platform } from 'react-native';

export type PushPlace = 'tester' | 'admin' | 'user';
const PLACES: PushPlace[] = ['tester', 'admin', 'user'];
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
/** Samsung Internet (domyślna przeglądarka Samsungów) – inne menu i ustawienia niż Chrome (7.12.2026). */
export function samsungBrowser(): boolean {
  return typeof navigator !== 'undefined' && /SamsungBrowser/i.test(navigator.userAgent);
}

/**
 * Czeka, aż service worker zgłosi, że próbne powiadomienie dotarło do telefonu (`public/sw.js`, wiadomość `nexo-push`).
 * `null` = nic nie dotarło w `ms`.
 */
export function waitForPush(ms = 25000): Promise<{ shown: boolean; error?: string } | null> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const sw = navigator.serviceWorker;
    const done = (v: { shown: boolean; error?: string } | null) => {
      clearTimeout(timer);
      sw.removeEventListener('message', onMsg);
      resolve(v);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === 'nexo-push') done({ shown: !!e.data.shown, error: e.data.error });
    };
    const timer = setTimeout(() => done(null), ms);
    sw.addEventListener('message', onMsg);
  });
}

export function androidInBrowser(): boolean {
  if (!web()) return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  return /Android/i.test(navigator.userAgent) && !standalone;
}

let reg: Promise<ServiceWorkerRegistration> | null = null;
/** Rejestracja service workera – raz, już przy wejściu na ekran (jak na stronie fotograficznej), żeby dotknięcie „Włącz” nie czekało. */
export function registration() {
  reg ??= navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((e) => {
    reg = null; // następne dotknięcie spróbuje od nowa
    throw e;
  });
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

/** Etap włączania – karta pokazuje pod przyciskiem, na co czeka (6.12.2026, Samsung S24 Ultra: samo kółko bez końca). */
export type PushStep = 'permission' | 'worker' | 'subscribe' | 'save';

class Timeout extends Error {}
/** Obietnica z limitem czasu – żadna przeglądarka nie zostawi już samego kręcącego się kółka. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Timeout()), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** Pytanie o zgodę – też w starszej formie z wywołaniem zwrotnym (dawne Samsung Internet / Chrome). */
function askPermission(): Promise<NotificationPermission> {
  return new Promise((resolve, reject) => {
    try {
      const r = Notification.requestPermission((v) => resolve(v));
      if (r && typeof r.then === 'function') r.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}

/** Czeka, aż service worker będzie aktywny (zamiast navigator.serviceWorker.ready, które potrafi czekać w nieskończoność). */
function activeWorker(r: ServiceWorkerRegistration): Promise<void> {
  if (r.active) return Promise.resolve();
  const w = r.installing ?? r.waiting;
  if (!w) return navigator.serviceWorker.ready.then(() => undefined);
  return new Promise((resolve, reject) => {
    w.addEventListener('statechange', () => {
      if (w.state === 'activated' || r.active) resolve();
      else if (w.state === 'redundant') reject(new Error('worker redundant'));
    });
  });
}

const BLOCKED = /Android/i.test(typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ? 'Powiadomienia są zablokowane dla tej strony. Dotknij kłódki (albo ikony ustawień) obok adresu strony → Uprawnienia → Powiadomienia → Zezwól. Jeśli to nie pomoże: Ustawienia telefonu → Aplikacje → Chrome (albo Samsung Internet) → Powiadomienia → włącz. Potem spróbuj jeszcze raz.'
  : 'Brak zgody na powiadomienia. Włącz je w ustawieniach telefonu dla tej strony (Ustawienia → Powiadomienia) i spróbuj jeszcze raz.';

const NO_PROMPT = 'Telefon nie pokazał pytania o zgodę. Dotknij kłódki (albo dzwonka) obok adresu strony → Powiadomienia → Zezwól i dotknij „Włącz powiadomienia” jeszcze raz. W Chrome sprawdź też: ⋮ → Ustawienia → Powiadomienia – czy nie jest włączone „Ciche powiadomienia”.';

/** Komunikat dla błędu przeglądarki – z nazwą błędu, żeby zgłoszenie testera mówiło, co się stało. */
function explain(step: PushStep, e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof Timeout) {
    if (step === 'permission') return NO_PROMPT;
    if (step === 'worker') return 'Przeglądarka nie uruchomiła obsługi powiadomień. Zamknij kartę z Nexo, otwórz stronę od nowa i spróbuj jeszcze raz. Na Androidzie najpewniej działa w Chrome (nie w przeglądarce wbudowanej w Messengera czy Instagrama).';
    if (step === 'subscribe') return 'Usługa powiadomień telefonu nie odpowiada. Sprawdź internet i spróbuj jeszcze raz. Jeśli się powtarza – otwórz stronę w Chrome (na Androidzie powiadomienia idą przez usługi Google).';
    return 'Nie udało się zapisać urządzenia – sprawdź internet i spróbuj jeszcze raz.';
  }
  if (/NEXO_/.test(msg)) throw e; // błąd serwera – karta pokaże go po ludzku
  // Chrome na Androidzie bez zgody systemu dla samej przeglądarki: „Registration failed - permission denied”
  if (name === 'NotAllowedError' || /permission denied/i.test(msg)) return BLOCKED;
  if (step === 'subscribe') return `Telefon nie dał adresu powiadomień (${name || 'błąd'}: ${msg}). Spróbuj w Chrome – w niektórych przeglądarkach i telefonach bez usług Google powiadomienia nie działają.`;
  return `Nie udało się włączyć powiadomień (${name || 'błąd'}: ${msg}).`;
}

/**
 * Włącza powiadomienia (pyta o zgodę – wywoływać prosto z dotknięcia przycisku). Zwraca komunikat błędu albo null.
 * Każdy etap ma limit czasu i własny komunikat (6.12.2026): ciche pytanie o zgodę w Chrome na Androidzie, service worker,
 * który się nie uruchomił, albo usługa push bez odpowiedzi kończą się podpowiedzią zamiast kółka bez końca.
 */
export async function enablePush(place: PushPlace, serverKey: string, save: Save, onStep?: (step: PushStep) => void): Promise<string | null> {
  let step: PushStep = 'permission';
  const go = (s: PushStep) => { step = s; onStep?.(s); };
  try {
    go('permission');
    if (Notification.permission === 'denied') return BLOCKED;
    // rejestracja rusza równolegle z pytaniem o zgodę – samo pytanie musi być pierwsze (gest dotknięcia)
    const regP = registration();
    regP.catch(() => undefined);
    const permission = Notification.permission === 'granted' ? 'granted' : await within(askPermission(), 25_000);
    if (permission !== 'granted') return permission === 'denied' ? BLOCKED : 'Nie wybrano zgody na powiadomienia. Dotknij „Włącz powiadomienia” jeszcze raz i wybierz „Zezwól”.';
    go('worker');
    const r = await within(regP, 15_000);
    await within(activeWorker(r), 15_000);
    go('subscribe');
    const key = keyBytes(serverKey);
    let sub = await within(r.pushManager.getSubscription(), 10_000);
    if (sub && !sameKey(sub, key)) {
      // subskrypcja z dawnym kluczem serwera – nowy podpis by jej nie pasował
      await within(sub.unsubscribe(), 10_000).catch(() => undefined);
      sub = null;
    }
    sub ??= await within(r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), 30_000);
    go('save');
    await within(save(sub.toJSON()), 20_000);
    localStorage.setItem(flag(place), '1');
    return null;
  } catch (e) {
    return explain(step, e);
  }
}

function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const k = sub.options?.applicationServerKey;
  if (!k) return true; // przeglądarka nie mówi – zostawiamy
  const a = new Uint8Array(k);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

/** Czy w tym miejscu włączono powiadomienia na tym urządzeniu (bez sprawdzania subskrypcji). */
export const pushFlag = (place: PushPlace) => web() && typeof localStorage !== 'undefined' && localStorage.getItem(flag(place)) === '1';

/** Wyłącza powiadomienia w tym miejscu (subskrypcja zostaje, jeśli inne miejsce jej używa). */
export async function disablePush(place: PushPlace, save: Save): Promise<void> {
  if (!pushFlag(place)) return;
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) await save(null, sub.endpoint);
  localStorage.removeItem(flag(place));
  if (sub && !PLACES.some((p) => p !== place && pushFlag(p))) await sub.unsubscribe().catch(() => undefined);
}
