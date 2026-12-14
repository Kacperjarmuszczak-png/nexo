import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * Nexo na laptopie (14.12.2026, opcja C z artefaktu „Nexo – na laptopie, wyspa obok ekranu”): na szerokim ekranie w przeglądarce
 * zamiast paska zakładek dock na dole, a obok aplikacji pływające okno „Teraz” (Twój typ, na żywo, rozmowy), które można
 * przeciągać, przyciągać do krawędzi i chować do docka. Telefon i wąskie okno – bez zmian.
 */
export const DESKTOP_MIN_W = 1100;
export const DESKTOP_MIN_H = 640;

/** Aplikacja w ramce okna rozmowy / Oczekujących (`?okno=1`) – bez paska zakładek i bez własnych okien. */
export function inAppWindow(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return window.self !== window.top || new URLSearchParams(window.location.search).has('okno');
  } catch {
    return true;
  }
}

export function useDesktop(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_W && height >= DESKTOP_MIN_H && !inAppWindow();
}

/** `ref` – adres ekranu w oknie z aplikacją, `name` – podpis (np. imię w rozmowie). */
export interface WinState { x: number; y: number; open: boolean; ref?: string; name?: string }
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
  return [{ ...initial, ...all[id] }, (patch, save = true) => patchWindow(id, initial, patch, save)];
}

function patchWindow(id: string, initial: WinState, patch: Partial<WinState>, save: boolean) {
  wins = { ...load(), [id]: { ...initial, ...load()[id], ...patch } };
  subs.forEach((f) => f(wins!));
  if (save) {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(wins));
    } catch {
      // tylko wygoda
    }
  }
}

/** Otwiera okno z ekranem aplikacji (rozmowa, Oczekujące) – w tym samym miejscu, w którym ktoś je zostawił. */
export function openAppWindow(id: string, what: { ref: string; name?: string }): void {
  patchWindow(id, { x: -1, y: -1, open: false }, { ...what, open: true }, true);
}
