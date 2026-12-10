import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Widoczna część ekranu przy klawiaturze (web, 10.12.2026 – z nagrań właściciela z iPhone'a: w rozmowie na /testy
 * Safari przesuwał stronę, wyspa uciekała nad ekran, a pod polem zostawał pas). Zwraca położenie i wysokość
 * `visualViewport`; `open` – klawiatura zajmuje ekran. Ekran rozmowy kładzie się wtedy w `position: fixed`
 * dokładnie na widocznej części – niezależnie od tego, jak przeglądarka przewinęła stronę.
 */
export function useKeyboardViewport(): { open: boolean; top: number; height: number } {
  const [state, setState] = useState({ open: false, top: 0, height: 0 });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const update = () => {
      const open = vv.height < window.innerHeight - 80;
      setState((s) => (s.open === open && s.top === vv.offsetTop && s.height === vv.height ? s : { open, top: vv.offsetTop, height: vv.height }));
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    update();
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return state;
}
