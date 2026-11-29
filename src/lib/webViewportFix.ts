import { Platform } from 'react-native';

/**
 * iOS Safari (zwłaszcza aplikacja dodana do ekranu początkowego) przy pisaniu podsuwa całą stronę w górę,
 * żeby zrobić miejsce na klawiaturę – i po jej schowaniu często nie wraca. Wtedy górna pigułka chowa się
 * pod Dynamic Island, a dolny pasek „wisi” za wysoko. Tutaj przywracamy stronę na miejsce.
 */
function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/**
 * Pełna wysokość okna aplikacji. iOS w aplikacji z ekranu początkowego potrafi podać `innerHeight`
 * mniejszy o pasek statusu – wtedy pod dolnym paskiem zostaje pusty, ciemny pas. Jednostki `lvh`/`vh`
 * liczą się od pełnego okna (bez wychodzenia pod pasek statusu), więc bierzemy większą z wartości.
 */
function fullHeight(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:100vh;height:100lvh;';
  document.documentElement.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return Math.max(window.innerHeight, Math.round(h));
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
    } else if (isStandalone() && fullHeight() > window.innerHeight + 1) {
      // Aplikacja z ekranu początkowego dostała za mało wysokości → rozciągamy do samego dołu ekranu.
      body.top = '0px';
      body.bottom = 'auto';
      body.height = `${fullHeight()}px`;
    } else {
      body.top = body.height = body.bottom = '';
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
