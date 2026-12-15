import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Jedno stałe „Liquid Glass” (15.12.2026, prośba właściciela: „zrób jedno stałe Liquid Glass bez możliwości konfiguracji, tylko suwak
 * tak jak jest w iPhone”) – zastąpiło suwaki i zestawy z 14.12.2026. Jak w iOS (Ekran i jasność → Liquid Glass) jest tylko wybór
 * Przezroczyste / Przyciemnione. Reszta stała: brzeg 15 px, siła załamania 2,0, tęcza 0,20 (wybór właściciela z podglądu).
 * Przezroczyste – rozmycie środka 3 px; Przyciemnione – 10 px i ciemniejsze szkło (lepiej czytać napisy).
 * Zapis na tym urządzeniu (`nexo-szklo-v3`), tylko web (rozmycie – zmienna CSS `--nexo-glass-blur`, przyciemnienie – `--nexo-glass-dim`).
 */
export type GlassMode = 'clear' | 'tinted';

export interface GlassPrefs { mode: GlassMode; real: boolean; blur: number; css: number; band: number; force: number; chroma: number; dim: number; hi: number; sat: number }

const FIXED = { real: true, band: 22, force: 0.8, chroma: 0.2 };
// blur – ostrość środka w WebGL (prawdziwe szkło nad tłem i zdjęciami); css – rozmycie `backdrop-filter`, gdy pod szkłem jest coś,
// czego scena nie zna (napisy, listy – wtedy przezroczyste szkło byłoby nieczytelne); hi/lo – biała mgiełka `GlassTint` (na nagraniu jej nie ma)
const MODES: Record<GlassMode, { blur: number; css: number; dim: number; hi: number; sat: number }> = {
  // 15.12.2026 wieczorem (nagranie „CSS blur vs real glass”, po próbie z metalem): środek bez rozmycia – jak na nagraniu, całe szkło dzieje się przy brzegu
  clear: { blur: 0, css: 6, dim: 0, hi: 0.07, sat: 115 },
  tinted: { blur: 10, css: 10, dim: 0.38, hi: 0.25, sat: 180 },
};

const KEY = 'nexo-szklo-v3';
const subs = new Set<(p: GlassPrefs) => void>();

const build = (mode: GlassMode): GlassPrefs => ({ mode, ...FIXED, ...MODES[mode] });

function load(): GlassPrefs {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return build('clear');
  try { return build(localStorage.getItem(KEY) === 'tinted' ? 'tinted' : 'clear'); } catch { return build('clear'); }
}

let current = load();
/** Rośnie przy każdej zmianie – szkła rysują się od nowa. */
let version = 0;

function apply() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const s = document.documentElement.style;
  s.setProperty('--nexo-glass-blur', `${current.css}px`);
  s.setProperty('--nexo-glass-sat', `${current.sat}%`);
  s.setProperty('--nexo-glass-hi', `rgba(255,255,255,${current.hi})`);
  s.setProperty('--nexo-glass-lo', `rgba(255,255,255,${current.hi / 5})`);
  s.setProperty('--nexo-glass-dim', `rgba(18,6,13,${current.dim})`);
}
apply();

export function glassPrefs(): GlassPrefs { return current; }
export function glassVersion(): number { return version; }

export function setGlassMode(mode: GlassMode) {
  current = build(mode);
  version += 1;
  apply();
  try { if (Platform.OS === 'web') localStorage.setItem(KEY, mode); } catch { /* bez pamięci – tylko do odświeżenia */ }
  subs.forEach((f) => f(current));
}

export function useGlassPrefs(): GlassPrefs {
  const [p, setP] = useState(current);
  useEffect(() => { subs.add(setP); setP(current); return () => { subs.delete(setP); }; }, []);
  return p;
}
