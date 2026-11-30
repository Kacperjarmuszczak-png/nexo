/**
 * Ostatni ekran (web). iPhone zamyka aplikację z ekranu początkowego, gdy jest w tle (np. przejście do Messengera),
 * i przy powrocie uruchamia ją od strony startowej – bez tego wracała do Odkrywaj zamiast do czatu czy profilu.
 * Zapisujemy bieżący adres; przy ponownym starcie (w ciągu kilku godzin) wracamy tam.
 */
const KEY = 'nexo-ostatni-ekran';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** Tylko ekrany zalogowanej osoby – bez startu, logowania, rejestracji i stron otwieranych z linku. */
const RESTORABLE = /^\/(discover|pending|sparks|me|results|spark\/[^/]+|similarity\/[^/]+|menu\/(gust|boundaries|settings))$/;

export function rememberScreen(path: string) {
  if (!RESTORABLE.test(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // bez pamięci przeglądarki – po prostu nie wracamy
  }
}

/** Ekran do przywrócenia po ponownym uruchomieniu (raz na uruchomienie aplikacji). */
let used = false;
export function screenToRestore(): string | null {
  if (used) return null;
  used = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw) as { path?: string; at?: number };
    if (!path || !at || Date.now() - at > MAX_AGE_MS || !RESTORABLE.test(path)) return null;
    return path;
  } catch {
    return null;
  }
}

export function forgetScreen() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // bez znaczenia
  }
}
