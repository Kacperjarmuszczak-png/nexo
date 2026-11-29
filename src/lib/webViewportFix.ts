import { Platform } from 'react-native';

/**
 * iOS Safari (zwłaszcza aplikacja dodana do ekranu początkowego) przy pisaniu podsuwa całą stronę w górę,
 * żeby zrobić miejsce na klawiaturę – i po jej schowaniu często nie wraca. Wtedy górna pigułka chowa się
 * pod Dynamic Island, a dolny pasek „wisi” za wysoko. Tutaj przywracamy stronę na miejsce.
 */
export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** Wysokość ekranu w CSS px w bieżącej orientacji (iOS podaje screen zawsze dla pionu). */
export function screenHeight(): number {
  const portrait = window.matchMedia?.('(orientation: portrait)').matches ?? window.innerHeight >= window.innerWidth;
  const { width, height } = window.screen;
  return portrait ? Math.max(width, height) : Math.min(width, height);
}

/**
 * iOS 26: aplikacja z ekranu początkowego dostaje okno niższe o pasek statusu. CSS (100lvh na <html>,
 * patrz scripts/prepare-pages.py) zwykle to naprawia; gdyby <html> nadal był niższy niż ekran,
 * a różnica wygląda na ten błąd (do 120 px), ustawiamy wysokość <html> wprost.
 */
function stretchStandalone() {
  if (!isStandaloneApp()) return;
  const html = document.documentElement;
  html.style.height = '';
  const full = screenHeight();
  const current = html.getBoundingClientRect().height;
  const gap = full - current;
  if (gap > 1 && gap <= 120 && full - window.innerHeight > 1) html.style.height = `${full}px`;
}

export function installWebViewportFix(): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => undefined;

  const reset = () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
    if (document.body.scrollTop) document.body.scrollTop = 0;
  };
  const isTyping = () => {
    const el = document.activeElement;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
  };
  // Podczas pisania aplikacja zajmuje tylko widoczną część ekranu (nad klawiaturą),
  // więc pole wiadomości zostaje widoczne mimo zablokowanego przewijania strony.
  const fit = () => {
    const vv = window.visualViewport;
    const body = document.body.style;
    if (vv && isTyping() && vv.height < window.innerHeight - 1) {
      body.top = `${vv.offsetTop}px`;
      body.height = `${vv.height}px`;
      body.bottom = 'auto';
    } else {
      body.top = body.height = body.bottom = '';
      stretchStandalone();
    }
  };
  // Klawiatura schowana (pole straciło fokus) albo zmiana rozmiaru widoku bez pisania → wracamy na górę.
  const onFocusOut = () => setTimeout(() => { fit(); if (!isTyping()) reset(); }, 60);
  const onViewport = () => { fit(); if (!isTyping()) reset(); };

  document.addEventListener('focusout', onFocusOut);
  document.addEventListener('focusin', onViewport);
  window.visualViewport?.addEventListener('resize', onViewport);
  window.visualViewport?.addEventListener('scroll', onViewport);
  window.addEventListener('orientationchange', onViewport);
  window.addEventListener('pageshow', reset);
  window.addEventListener('resize', onViewport);
  fit();
  reset();
  return () => {
    document.removeEventListener('focusout', onFocusOut);
    document.removeEventListener('focusin', onViewport);
    window.visualViewport?.removeEventListener('resize', onViewport);
    window.visualViewport?.removeEventListener('scroll', onViewport);
    window.removeEventListener('orientationchange', onViewport);
    window.removeEventListener('pageshow', reset);
    window.removeEventListener('resize', onViewport);
  };
}
