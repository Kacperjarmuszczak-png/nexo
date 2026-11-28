export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Tryb demo: wszystko w pamięci, bez backendu (do oglądania UI). Włącza się też, gdy brak konfiguracji Supabase. */
export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE === '1' || !SUPABASE_URL || !SUPABASE_ANON_KEY;
/** Wersja dokumentów prawnych, na które użytkownik wyraża zgodę. */
export const LEGAL_VERSION = 'szkic-2026-11';
