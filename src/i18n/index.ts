import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { secureStorage } from '../lib/secureStorage';
import { ES } from './es';

/**
 * Języki aplikacji (3.12.2026): polski (domyślny, tekst źródłowy) i hiszpański.
 * Kluczem tłumaczenia jest sam polski tekst: `t('Odkrywaj')` → „Descubrir”. Brak tłumaczenia = tekst polski.
 * Zmienne w nawiasach klamrowych: `t('Ty i {name}', { name })`. Panel, zapisy do testów i zgłoszenia zostają po polsku.
 */
export type Lang = 'pl' | 'es';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'pl', label: 'Polski' },
  { id: 'es', label: 'Español' },
];

const KEY = 'nexo-jezyk';
const subs = new Set<() => void>();

function deviceLang(): Lang {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    const nav = typeof navigator !== 'undefined' ? (navigator as { language?: string }).language ?? '' : '';
    return /^es\b/i.test(nav || loc) ? 'es' : 'pl';
  } catch {
    return 'pl';
  }
}

function storedWeb(): Lang | null {
  try {
    const v = Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return v === 'pl' || v === 'es' ? v : null;
  } catch {
    return null;
  }
}

let lang: Lang = storedWeb() ?? deviceLang();

/** Na telefonie zapisany wybór czytamy asynchronicznie przy starcie (na webie od razu, z localStorage). */
export async function loadLang(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const v = await secureStorage.getItem(KEY);
    if ((v === 'pl' || v === 'es') && v !== lang) {
      lang = v;
      subs.forEach((f) => f());
    }
  } catch {
    // bez pamięci – zostaje język urządzenia
  }
}

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang): void {
  if (next === lang) return;
  lang = next;
  try {
    if (Platform.OS === 'web') localStorage.setItem(KEY, next);
    else void secureStorage.setItem(KEY, next).catch(() => undefined);
  } catch {
    // bez pamięci – wybór działa do zamknięcia aplikacji
  }
  subs.forEach((f) => f());
}

/** Bieżący język; komponent przerysowuje się po zmianie. */
export function useLang(): Lang {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getLang, getLang);
}

/** Tłumaczy polski tekst na bieżący język i podstawia zmienne `{nazwa}`. */
export function t(pl: string, vars?: Record<string, string | number>): string {
  let s = lang === 'es' ? ES[pl] ?? pl : pl;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Wybór wariantu zależnie od języka – do odmian i składni, których nie da się zapisać jednym kluczem. */
export function pick<T>(v: { pl: T; es: T }): T {
  return v[lang];
}
