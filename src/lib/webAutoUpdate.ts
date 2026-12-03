import { Platform } from 'react-native';

/**
 * Aplikacja dodana do ekranu początkowego iPhone'a potrafi długo trzymać starą wersję.
 * Przy starcie, przy powrocie do aplikacji i co 10 minut sprawdzamy index.html (bez pamięci podręcznej):
 * jeśli wskazuje inny plik aplikacji niż ten, który działa, przeładowujemy stronę – ale dopiero na zakładce głównej.
 */
const ENTRY = /\/_expo\/static\/js\/web\/entry-[a-f0-9]+\.js/;
/** Przeładowanie tylko na zakładce głównej – nie w trakcie czatu, profilu czy ustawień (nie gubimy miejsca ani wpisanego tekstu). */
const SAFE = /^\/(discover|pending|sparks|me|results)?$/;

function reloadWhenIdle() {
  const go = () => {
    if (!SAFE.test(window.location.pathname)) return false;
    window.location.reload();
    return true;
  };
  if (go()) return;
  // Czekamy, aż osoba wróci do zakładki (sprawdzamy co 2 s, bez przeładowania w trakcie).
  const timer = setInterval(() => {
    if (go()) clearInterval(timer);
  }, 2000);
}
const CHECK_EVERY_MS = 10 * 60 * 1000;

export function installWebAutoUpdate(): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return () => undefined;
  const script = Array.from(document.scripts).find((s) => ENTRY.test(s.src));
  if (!script) return () => undefined; // tryb deweloperski – nie ma czego porównywać
  const current = ENTRY.exec(script.src)![0];
  const base = script.src.slice(0, script.src.indexOf('/_expo/'));

  let busy = false;
  const check = async () => {
    if (busy || document.visibilityState !== 'visible') return;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return; // nie przerywamy pisania
    busy = true;
    try {
      const res = await fetch(`${base}/index.html?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const latest = ENTRY.exec(await res.text())?.[0];
      if (!latest || latest === current) return;
      // Jedno przeładowanie na daną nową wersję (gdyby serwer jeszcze podawał starą – bez pętli).
      const key = 'nexo-reloaded-for';
      try {
        if (sessionStorage.getItem(key) === latest) return;
        sessionStorage.setItem(key, latest);
      } catch {
        // brak sessionStorage – i tak przeładowujemy raz w tej sesji
      }
      reloadWhenIdle();
    } catch {
      // brak sieci – spróbujemy później
    } finally {
      busy = false;
    }
  };

  const onVisible = () => void check();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  const timer = setInterval(check, CHECK_EVERY_MS);
  void check();
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
    clearInterval(timer);
  };
}
