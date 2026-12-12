import { Platform } from 'react-native';
import { api } from './api';
import type { ClientErrorInput } from './api/types';
import { APP_VERSION } from './feedback';

/**
 * Błędy z telefonów do panelu (10.12.2026): nieobsłużone wyjątki i odrzucone obietnice trafiają do `POST /api/blad`,
 * panel pokazuje je w karcie „Błędy z telefonów” zgrupowane po treści i ekranie. Bez danych z formularzy – tylko komunikat,
 * ekran, krótki opis urządzenia i wersja. Ten sam błąd z tego samego ekranu wysyłamy raz, najwyżej `MAX_PER_SESSION` naraz.
 */
const MAX_PER_SESSION = 10;
const sent = new Set<string>();
let currentScreen = '';

/** Ekran, na którym ktoś jest (ustawia `_layout` przy każdej zmianie). */
export function setErrorScreen(path: string) {
  currentScreen = path;
}

/**
 * Wersja iOS z user agenta. Od iOS 26 Safari podaje w „iPhone OS …” zamrożone 18_x (Apple robi tak dla zgodności stron),
 * więc iOS 27.3 wyglądał jak „iOS 18.7”. Prawdziwą wersję widać w „Version/27.3” (Safari ma od iOS 26 ten sam numer co system).
 * Inne przeglądarki na iPhonie (Chrome, Firefox) nie podają „Version/” – wtedy bez numeru, żeby nie pokazywać złego.
 */
function iosVersion(ua: string): string {
  const safari = ua.match(/Version\/(\d+)(?:\.(\d+))?/);
  if (safari && Number(safari[1]) >= 26) return safari[2] ? `${safari[1]}.${safari[2]}` : safari[1];
  const os = ua.match(/OS (\d+)[._](\d+)/);
  if (os && Number(os[1]) < 18) return `${os[1]}.${os[2]}`;
  return '';
}

/** Krótko o urządzeniu: system i przeglądarka, bez pełnego user agenta. */
export function shortDevice(ua?: string): string {
  if (Platform.OS !== 'web') return `${Platform.OS} ${String(Platform.Version ?? '')}`.trim();
  const s = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const os = /iPhone|iPad/.test(s) ? `${/iPad/.test(s) ? 'iPadOS' : 'iOS'} ${iosVersion(s)}`
    : /Android/.test(s) ? `Android ${(s.match(/Android (\d+)/) ?? [])[1] ?? ''}`
      : /Mac OS X/.test(s) ? 'macOS' : /Windows/.test(s) ? 'Windows' : 'inny system';
  const browser = /SamsungBrowser/.test(s) ? 'Samsung Internet' : /CriOS|Chrome/.test(s) ? 'Chrome'
    : /FxiOS|Firefox/.test(s) ? 'Firefox' : /Safari/.test(s) ? 'Safari' : 'przeglądarka';
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as unknown as { standalone?: boolean }).standalone);
  return `${os.trim()} · ${browser}${standalone ? ' · z ekranu' : ''}`;
}

function messageOf(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`.slice(0, 300);
  if (typeof err === 'string') return err.slice(0, 300);
  try { return JSON.stringify(err).slice(0, 300); } catch { return 'Nieznany błąd'; }
}

/** Zgłasza błąd do panelu (po cichu – zgłoszenie nigdy nie psuje aplikacji). */
export function reportError(kind: ClientErrorInput['kind'], err: unknown) {
  const message = messageOf(err);
  // Błędy sieci i przerwane wczytania to nie błędy aplikacji.
  if (!message || /NEXO_|AbortError|Failed to fetch|Load failed|NetworkError|ResizeObserver loop/.test(message)) return;
  const screen = currentScreen || (typeof location !== 'undefined' ? location.pathname : '');
  const key = `${kind}|${message}|${screen}`;
  if (sent.has(key) || sent.size >= MAX_PER_SESSION) return;
  sent.add(key);
  void api.reportClientError({ kind, message, screen, device: shortDevice(), version: APP_VERSION }).catch(() => undefined);
}

/** Podpina zgłaszanie nieobsłużonych błędów; zwraca funkcję odpinającą. */
export function installErrorReporting(): () => void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const onError = (e: ErrorEvent) => reportError('js', e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => reportError('promise', e.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } };
  const eu = g.ErrorUtils;
  if (!eu) return () => undefined;
  const prev = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    reportError('js', e);
    prev(e, fatal);
  });
  return () => eu.setGlobalHandler(prev);
}
