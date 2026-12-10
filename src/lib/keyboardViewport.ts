import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { screenHeight } from './webViewportFix';

/**
 * Widoczna część ekranu przy klawiaturze (web, 10.12.2026 – z nagrań właściciela z iPhone'a: w rozmowie na /testy
 * Safari przesuwał stronę, wyspa uciekała nad ekran, a pod polem zostawał pas). Zwraca położenie i wysokość
 * `visualViewport`; `open` – klawiatura zajmuje ekran. Ekran rozmowy kładzie się wtedy w `position: fixed`
 * dokładnie na widocznej części – niezależnie od tego, jak przeglądarka przewinęła stronę.
 *
 * Czwarte nagranie: na iPhonie przy klawiaturze maleje też `innerHeight`, więc porównanie z nim nie wykrywało klawiatury –
 * teraz: pole tekstowe ma fokus, a widoczna część jest wyraźnie niższa od ekranu telefonu. Póki klawiatura jest otwarta,
 * strony nie da się przeciągać (Safari przesuwał ją pod klawiaturą – czarne pasy) – przewija się tylko lista wiadomości.
 */
const isTyping = () => {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
};

/** Czy element (albo jego rodzic) da się przewijać w pionie – tam przeciąganie zostaje. */
function scrollableAncestor(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    const s = getComputedStyle(el);
    if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true;
    el = el.parentElement;
  }
  return false;
}

export function useKeyboardViewport(): { open: boolean; top: number; height: number } {
  const [state, setState] = useState({ open: false, top: 0, height: 0 });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const update = () => {
      const open = isTyping() && (vv.height < screenHeight() - 200 || vv.height < window.innerHeight - 80);
      const top = Math.max(0, vv.offsetTop);
      setState((s) => (s.open === open && s.top === top && s.height === vv.height ? s : { open, top, height: vv.height }));
    };
    const later = () => { update(); setTimeout(update, 120); setTimeout(update, 400); };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', later);
    document.addEventListener('focusout', later);
    update();
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', later);
      document.removeEventListener('focusout', later);
    };
  }, []);
  // klawiatura otwarta: strona stoi, przewija się tylko to, co ma własne przewijanie (lista wiadomości, pole)
  useEffect(() => {
    if (!state.open || typeof document === 'undefined') return undefined;
    const block = (e: TouchEvent) => { if (!scrollableAncestor(e.target)) e.preventDefault(); };
    const html = document.documentElement.style;
    const prev = html.overscrollBehavior;
    html.overscrollBehavior = 'none';
    document.addEventListener('touchmove', block, { passive: false });
    return () => {
      document.removeEventListener('touchmove', block);
      html.overscrollBehavior = prev;
    };
  }, [state.open]);
  return state;
}
