import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * Nexo na laptopie (15.12.2026, opcja C z artefaktu „Nexo – na laptopie, wyspa obok ekranu”, strona „Dock + okna”):
 * na szerokim ekranie w przeglądarce dock na dole, pigułka ✎ u góry, karta 400 × 560 na środku i pływające okna
 * „Teraz”, „Rozmowa” i „Oczekujące”. Telefon i wąskie okno – bez zmian.
 */
export const DESKTOP_MIN_W = 1100;
export const DESKTOP_MIN_H = 700;

export function useDesktop(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_W && height >= DESKTOP_MIN_H;
}

/** Zakładki główne – na nich zamiast wyspy jest pigułka ✎ i dock. */
export const DESKTOP_MAIN = ['/discover', '/pending', '/sparks', '/me'];

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/* ---------- okna ---------- */

/** `ref` – np. id rozmowy w oknie „Rozmowa”. x/y < 0 = miejsce domyślne. */
export interface WinState { x: number; y: number; open: boolean; ref?: string }
const WIN_KEY = 'nexo-okna';
const winSubs = new Set<(s: Record<string, WinState>) => void>();
let wins: Record<string, WinState> | null = null;

function loadWins(): Record<string, WinState> {
  if (wins) return wins;
  try {
    wins = JSON.parse(storage()?.getItem(WIN_KEY) ?? '{}') ?? {};
  } catch {
    wins = {};
  }
  return wins!;
}

export function patchWindow(id: string, initial: WinState, patch: Partial<WinState>, save = true): void {
  wins = { ...loadWins(), [id]: { ...initial, ...loadWins()[id], ...patch } };
  winSubs.forEach((f) => f(wins!));
  if (save) {
    try {
      storage()?.setItem(WIN_KEY, JSON.stringify(wins));
    } catch {
      // tylko wygoda
    }
  }
}

/** Położenie i stan okna (pamiętane w tej przeglądarce). */
export function useWindowState(id: string, initial: WinState): [WinState, (patch: Partial<WinState>, save?: boolean) => void] {
  const [all, setAll] = useState(loadWins);
  useEffect(() => {
    winSubs.add(setAll);
    return () => { winSubs.delete(setAll); };
  }, []);
  return [{ ...initial, ...all[id] }, (patch, save = true) => patchWindow(id, initial, patch, save)];
}

/* ---------- pigułka ✎ ---------- */

/** Co może pokazać pigułka u góry (do 3, kolejność jak numerki). */
export const PILL_OPTIONS = ['typ', 'live', 'oczek', 'nowe', 'randka', 'odlicz'] as const;
export type PillOption = (typeof PILL_OPTIONS)[number];
export const PILL_MAX = 3;
const PILL_KEY = 'nexo-pigulka';
const PILL_DEFAULT: PillOption[] = ['typ', 'randka'];
const pillSubs = new Set<(p: PillOption[]) => void>();
let pill: PillOption[] | null = null;

function loadPill(): PillOption[] {
  if (pill) return pill;
  try {
    const raw = JSON.parse(storage()?.getItem(PILL_KEY) ?? 'null');
    const ok = Array.isArray(raw) ? raw.filter((k): k is PillOption => (PILL_OPTIONS as readonly string[]).includes(k)).slice(0, PILL_MAX) : [];
    pill = ok.length ? ok : PILL_DEFAULT;
  } catch {
    pill = PILL_DEFAULT;
  }
  return pill;
}

/** Dotknięcie opcji: wybrana – wypada (zostaje co najmniej jedna), nowa – dochodzi na koniec, przy 3 wypiera pierwszą. */
export function togglePill(k: PillOption): void {
  const cur = loadPill();
  let next = cur.includes(k) ? cur.filter((x) => x !== k) : cur.length >= PILL_MAX ? [...cur.slice(1), k] : [...cur, k];
  if (!next.length) next = [k];
  pill = next;
  pillSubs.forEach((f) => f(next));
  try {
    storage()?.setItem(PILL_KEY, JSON.stringify(next));
  } catch {
    // tylko wygoda
  }
}

export function usePill(): PillOption[] {
  const [p, setP] = useState(loadPill);
  useEffect(() => {
    pillSubs.add(setP);
    return () => { pillSubs.delete(setP); };
  }, []);
  return p;
}
