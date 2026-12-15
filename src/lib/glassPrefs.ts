import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Jedno stałe „Liquid Glass” (15.12.2026, prośba właściciela: „zrób jedno stałe Liquid Glass bez możliwości konfiguracji, tylko suwak
 * tak jak jest w iPhone”) – zastąpiło suwaki i zestawy z 14.12.2026. Jak w iOS (Ekran i jasność → Liquid Glass) jest tylko wybór
 * (od 15.12.2026 po południu: Metal / Szkło). Reszta stała: brzeg 15 px, siła załamania 2,0, tęcza 0,20 (wybór właściciela z podglądu).
 * Przezroczyste – rozmycie środka 3 px; Przyciemnione – 10 px i ciemniejsze szkło (lepiej czytać napisy).
 * Zapis na tym urządzeniu (`nexo-szklo-v3`), tylko web (rozmycie – zmienna CSS `--nexo-glass-blur`, przyciemnienie – `--nexo-glass-dim`).
 */
export type GlassMode = 'metal' | 'clear';

export interface GlassPrefs { mode: GlassMode; real: boolean; blur: number; band: number; force: number; chroma: number; dim: number; hi: number }

const FIXED = { real: true, band: 15, force: 2.0, chroma: 0.2 };
// 15.12.2026 (nagranie właściciela „CSS gradient vs real metal” – „może spróbuj z liquid metal?”): domyślnie Metal – nieprzezroczysty chrom
// odbijający tło (`refraction.web.tsx`, uniform `metal`); „Szkło” = dawne przezroczyste szkło z soczewką. Przyciemnione z 15.12.2026 rano usunięte.
const MODES: Record<GlassMode, { blur: number; dim: number; hi: number }> = {
  metal: { blur: 10, dim: 0, hi: 0.06 },
  clear: { blur: 3, dim: 0, hi: 0.25 },
};

const KEY = 'nexo-szklo-v4';
const subs = new Set<(p: GlassPrefs) => void>();

const build = (mode: GlassMode): GlassPrefs => ({ mode, ...FIXED, ...MODES[mode] });

function load(): GlassPrefs {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return build('metal');
  try { return build(localStorage.getItem(KEY) === 'clear' ? 'clear' : 'metal'); } catch { return build('metal'); }
}

let current = load();
/** Rośnie przy każdej zmianie – szkła rysują się od nowa. */
let version = 0;

function apply() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const s = document.documentElement.style;
  s.setProperty('--nexo-glass-blur', `${current.blur}px`);
  s.setProperty('--nexo-glass-dim', `rgba(18,6,13,${current.dim})`);
  // ukośny blik bieli na szkle – na metalu prawie bez niego (inaczej chrom wygląda na wyblakły)
  s.setProperty('--nexo-glass-hi', `rgba(255,255,255,${current.hi})`);
  s.setProperty('--nexo-glass-lo', `rgba(255,255,255,${current.hi / 5})`);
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
