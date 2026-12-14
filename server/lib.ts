// Wspólne narzędzia API (odpowiedzi, kryptografia, czas, limity prób).
import type { Ctx, D1Database } from './types';

/** Błąd z kodem NEXO_* – aplikacja tłumaczy go na polski komunikat (src/lib/api/errors.ts). */
export class ApiError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}
export const fail = (code: string, status = 400): never => {
  throw new ApiError(code, status);
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function body<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}

// --- kryptografia (WebCrypto – działa w Cloudflare i w Node) ---
const enc = new TextEncoder();
const dec = new TextDecoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

export async function hmac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/** Porównanie bez wycieku czasu (hasło panelu). */
export async function equal(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0 && a.length > 0 && b.length > 0;
}

export function randomToken(): string {
  return b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Kod konta: NEXO-XXXX-XXXX-XXXX (litery i cyfry, których nie da się pomylić; ok. 59 bitów losowości). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newAccountCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g++) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    groups.push([...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''));
  }
  return `NEXO-${groups.join('-')}`;
}
/** Hasło tymczasowe testera ustawiane w panelu (8 znaków bez łatwych do pomylenia liter i cyfr). */
export function newTempPassword(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('').toLowerCase();
}
/** Kod dostępu do założenia konta: DOST-XXXX-XXXX (ok. 40 bitów; jednorazowy, z limitem prób). */
export function newAccessCode(): string {
  const part = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  return `DOST-${part()}-${part()}`;
}
export function normalizeAccessCode(input: string): string {
  // „NEXO-” przed kodem (pomylone z kodem konta albo dopisane przy kopiowaniu) też przechodzi
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(NEXO)?DOST/, '');
  return raw.length === 8 ? `DOST-${raw.slice(0, 4)}-${raw.slice(4)}` : '';
}

/** Wpisany kod → postać kanoniczna (wielkie litery, bez spacji; myślniki dowolnie). */
export function normalizeCode(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NEXO/, '');
  if (raw.length !== 12) return '';
  return `NEXO-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

/**
 * Hasło testera: PBKDF2-SHA256 z solą i „pieprzem” (CODE_PEPPER – sam wyciek bazy nie wystarczy do łamania).
 * 10 000 iteracji: mieści się w limicie czasu procesora Cloudflare, pieprz zastępuje resztę.
 * Zapis: „pbkdf2:<iteracje>:<sól hex>:<skrót hex>”.
 */
const PW_ITER = 10000;
async function pbkdf2(pepper: string, password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(`${pepper}:${password}`), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}
export async function hashPassword(pepper: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return ['pbkdf2', PW_ITER, hex(salt.buffer), await pbkdf2(pepper, password, salt, PW_ITER)].join(':');
}
export async function checkPassword(pepper: string, password: string, stored: string | null): Promise<boolean> {
  const [kind, iter, saltHex, hash] = (stored ?? '').split(':');
  if (kind !== 'pbkdf2' || !saltHex || !hash) return false;
  const salt = Uint8Array.from((saltHex.match(/../g) ?? []).map((h) => parseInt(h, 16)));
  return equal(await pbkdf2(pepper, password, salt, Number(iter)), hash);
}

/** Szyfrowanie danych wrażliwych (AES-GCM, klucz wyprowadzony z ATTR_KEY). */
async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`nexo-attr:${secret}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encrypt(secret: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(text));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}
export async function decrypt(secret: string, payload: string): Promise<string> {
  const [iv, data] = payload.split('.');
  const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(secret), unb64(data));
  return dec.decode(out);
}

// --- czas (Polska) ---
function warsawParts(d: Date) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}
/** Dzisiejsza data w Polsce (RRRR-MM-DD). */
export const warsawDate = (d: Date) => warsawParts(d).date;
/** Początek bieżącej doby w Polsce jako ISO (UTC) – do limitu wiadomości. */
export function warsawDayStartIso(d: Date): string {
  const { hour, minute } = warsawParts(d);
  const start = new Date(d.getTime() - (hour * 60 + minute) * 60000);
  start.setUTCSeconds(0, 0);
  return start.toISOString();
}
/** Wiek w pełnych latach według daty w Polsce. */
export function ageOn(birthdate: string, now: Date): number {
  const [y, m, d] = birthdate.split('-').map(Number);
  const [ty, tm, td] = warsawDate(now).split('-').map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

// --- limity prób (np. logowanie, hasło panelu) ---
export const clientIp = (request: Request) => request.headers.get('CF-Connecting-IP') || 'lokalnie';

export async function tooMany(db: D1Database, ip: string, kind: string, max: number, seconds: number, now: Date): Promise<boolean> {
  const since = Math.floor(now.getTime() / 1000) - seconds;
  const row = await db.prepare('SELECT COUNT(*) AS n FROM proby WHERE ip = ? AND rodzaj = ? AND czas > ?').bind(ip, kind, since).first<{ n: number }>();
  return (row?.n ?? 0) >= max;
}
export async function recordAttempt(db: D1Database, ip: string, kind: string, now: Date): Promise<void> {
  await db.prepare('INSERT INTO proby (ip, rodzaj, czas) VALUES (?, ?, ?)').bind(ip, kind, Math.floor(now.getTime() / 1000)).run();
}

export const iso = (ctx: Pick<Ctx, 'now'>) => ctx.now.toISOString();
export const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};
