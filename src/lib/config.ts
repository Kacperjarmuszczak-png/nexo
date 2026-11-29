/**
 * Tryb pracy aplikacji:
 * - demo (domyślnie, do pracy lokalnej i testów): wszystko w pamięci przeglądarki, bez serwera,
 * - EXPO_PUBLIC_DEMO_MODE=0: prawdziwe API na Cloudflare (server/app.ts) pod EXPO_PUBLIC_API_URL
 *   (pusty = ta sama domena co strona, tak buduje się wersja na Cloudflare Pages).
 */
export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE !== '0';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
/** Wersja dokumentów prawnych, na które użytkownik wyraża zgodę. */
export const LEGAL_VERSION = 'szkic-2026-11';
