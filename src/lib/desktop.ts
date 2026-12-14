import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * Nexo na laptopie (14.12.2026, opcja C z artefaktu „Nexo – na laptopie, wyspa obok ekranu”): na szerokim ekranie w przeglądarce
 * zamiast paska zakładek dock na dole, a obok aplikacji pływające okno „Teraz” (Twój typ, na żywo, rozmowy), które można
 * przeciągać, przyciągać do krawędzi i chować do docka. Telefon i wąskie okno – bez zmian.
 */
export const DESKTOP_MIN_W = 1100;
export const DESKTOP_MIN_H = 640;

export function useDesktop(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_W && height >= DESKTOP_MIN_H;
}

export interface WinState { x: number; y: number; open: boolean }
const KEY = 'nexo-okna';
const subs = new Set<(s: Record<string, WinState>) => void>();
let wins: Record<string, WinState> | null = null;

function load(): Record<string, WinState> {
  if (wins) return wins;
  try {
    wins = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {};
  } catch {
    wins = {};
  }
  return wins!;
}

/** Położenie i stan okna (pamiętane w tej przeglądarce). `x`/`y` < 0 = domyślne miejsce. */
export function useWindowState(id: string, initial: WinState): [WinState, (patch: Partial<WinState>, save?: boolean) => void] {
  const [all, setAll] = useState(load);
  useEffect(() => {
    subs.add(setAll);
    return () => { subs.delete(setAll); };
  }, []);
  const set = (patch: Partial<WinState>, save = true) => {
    wins = { ...load(), [id]: { ...initial, ...load()[id], ...patch } };
    subs.forEach((f) => f(wins!));
    if (save) {
      try {
        globalThis.localStorage?.setItem(KEY, JSON.stringify(wins));
      } catch {
        // tylko wygoda
      }
    }
  };
  return [{ ...initial, ...all[id] }, set];
}
