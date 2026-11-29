import { Platform } from 'react-native';

/**
 * iOS Safari (zwłaszcza aplikacja dodana do ekranu początkowego) przy pisaniu podsuwa całą stronę w górę,
 * żeby zrobić miejsce na klawiaturę – i po jej schowaniu często nie wraca. Wtedy górna pigułka chowa się
 * pod Dynamic Island, a dolny pasek „wisi” za wysoko. Tutaj przywracamy stronę na miejsce.
 */
function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** Pełna wysokość ekranu w bieżącej orientacji (iOS podaje wymiary ekranu zawsze dla pionu). */
function fullScreenHeight(): number {
  const portrait = window.matchMedia?.('(orientation: portrait)').matches ?? window.innerHeight >= window.innerWidth;
  const { width, height } = window.screen;
  const screenHeight = portrait ? Math.max(width, height) : Math.min(width, height);
  return Math.max(window.innerHeight, screenHeight);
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
    } else if (isStandalone()) {
      // Aplikacja z ekranu początkowego: iOS potrafi dać stronie mniej wysokości niż ma ekran
      // (pusty pas pod dolnym paskiem). Rozciągamy ją na pełną wysokość ekranu.
      const full = `${fullScreenHeight()}px`;
      body.top = '0px';
      body.bottom = 'auto';
      body.height = full;
      document.documentElement.style.height = full;
    } else {
      body.top = body.height = body.bottom = '';
      document.documentElement.style.height = '';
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
