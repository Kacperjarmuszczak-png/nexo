import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Własne „Liquid Glass” (14.12.2026, prośba właściciela: „zostaw te opcje dla własnej personalizacji w zakładce Liquid Glass możliwej
 * do dodania do wyspy”). Suwaki z artefaktu „Nexo – prawdziwe szkło, podgląd i projekt”: rozmycie środka, szerokość brzegu, siła
 * załamania, rozszczepienie kolorów i włącznik prawdziwego szkła. Zapis na tym urządzeniu (`nexo-szklo`), tylko web
 * (rozmycie – zmienna CSS `--nexo-glass-blur`, brzeg – `refraction.web.tsx`). Domyślne = wybór właściciela.
 */
export interface GlassPrefs { real: boolean; blur: number; band: number; force: number; chroma: number }

// Rozmycie środka 3 px (14.12.2026, ze zrzutu właściciela – „ma być takie jak na propozycjach”, było 10): całe szkło jest soczewką,
// przez środek widać tło jak przez taflę, a nie mleczną szybę.
export const GLASS_DEFAULTS: GlassPrefs = { real: true, blur: 3, band: 15, force: 2.0, chroma: 0.2 };

export const GLASS_LIMITS = {
  blur: { min: 0, max: 24, step: 1 },
  band: { min: 6, max: 32, step: 1 },
  force: { min: 0.5, max: 4, step: 0.1 },
  chroma: { min: 0, max: 0.6, step: 0.02 },
} as const;

/** Gotowe zestawy – nazwy tłumaczone przy wyświetlaniu. */
export const GLASS_PRESETS: { name: string; prefs: GlassPrefs }[] = [
  { name: 'Nexo', prefs: GLASS_DEFAULTS },
  { name: 'Przejrzyste', prefs: { real: true, blur: 0, band: 18, force: 2.6, chroma: 0.3 } },
  { name: 'Mleczne', prefs: { real: true, blur: 20, band: 12, force: 1.5, chroma: 0.12 } },
  { name: 'Mocne', prefs: { real: true, blur: 6, band: 24, force: 3.2, chroma: 0.44 } },
  { name: 'Samo rozmycie', prefs: { real: false, blur: 20, band: 15, force: 2.0, chroma: 0.2 } },
];

// v2 (14.12.2026): nowe szkło – dawne ustawienia (z rozmyciem 10 px) wracają raz do domyślnych
const KEY = 'nexo-szklo-v2';
const subs = new Set<(p: GlassPrefs) => void>();

function clamp(v: unknown, k: keyof typeof GLASS_LIMITS): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : GLASS_DEFAULTS[k];
  return Math.min(GLASS_LIMITS[k].max, Math.max(GLASS_LIMITS[k].min, n));
}

/** Czyści dowolne dane (z pamięci urządzenia). */
export function cleanGlass(raw: unknown): GlassPrefs {
  const r = raw && typeof raw === 'object' ? (raw as Partial<Record<keyof GlassPrefs, unknown>>) : {};
  return {
    real: typeof r.real === 'boolean' ? r.real : GLASS_DEFAULTS.real,
    blur: clamp(r.blur, 'blur'), band: clamp(r.band, 'band'), force: clamp(r.force, 'force'), chroma: clamp(r.chroma, 'chroma'),
  };
}

function load(): GlassPrefs {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return GLASS_DEFAULTS;
  try { return cleanGlass(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return GLASS_DEFAULTS; }
}

let current = load();
/** Rośnie przy każdej zmianie – szkła rysują brzeg od nowa. */
let version = 0;

function apply() {
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.style.setProperty('--nexo-glass-blur', `${current.blur}px`);
}
apply();

export function glassPrefs(): GlassPrefs { return current; }
export function glassVersion(): number { return version; }

export function setGlassPrefs(next: Partial<GlassPrefs>) {
  current = cleanGlass({ ...current, ...next });
  version += 1;
  apply();
  try { if (Platform.OS === 'web') localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* bez pamięci – tylko do odświeżenia */ }
  subs.forEach((f) => f(current));
}

export function useGlassPrefs(): GlassPrefs {
  const [p, setP] = useState(current);
  useEffect(() => { subs.add(setP); setP(current); return () => { subs.delete(setP); }; }, []);
  return p;
}
