// Powiadomienia na telefon przez przeglądarkę (Web Push, 5.12.2026) – dla testerów (/testy) i właściciela (/admin).
// Treść szyfrowana kluczem subskrypcji (aes128gcm, RFC 8291), podpis serwera VAPID (RFC 8292) – bez zewnętrznych bibliotek.
// Klucze VAPID tworzą się same przy pierwszym użyciu i leżą w ustawieniach (`vapid`) – bez nowych sekretów w Cloudflare.
// Service worker (public/sw.js) pokazuje powiadomienie i po dotknięciu otwiera `url`.
import type { Ctx, D1Database } from './types';

export type PushKind = 'tester' | 'admin' | 'user';
export interface PushMessage { title: string; body: string; url: string }
export interface PushSubscriptionIn { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }

const te = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
export const b64url = (bytes: ArrayBuffer | Uint8Array) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const c of u) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64url = (s: string): Bytes => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const hmac = async (key: Bytes, data: Bytes): Promise<Bytes> =>
  new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
const enc = (o: unknown) => b64url(te.encode(JSON.stringify(o)));

interface VapidKeys { publicKey: string; privateJwk: JsonWebKey }

/** Para kluczy VAPID (ECDSA P-256): z ustawień albo nowa, zapisana przy pierwszym użyciu. */
export async function vapidKeys(db: D1Database): Promise<VapidKeys> {
  const row = await db.prepare("SELECT wartosc FROM ustawienia WHERE klucz = 'vapid'").first<{ wartosc: string }>();
  if (row) return JSON.parse(row.wartosc) as VapidKeys;
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const keys: VapidKeys = {
    publicKey: b64url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
    privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey,
  };
  // dwa równoległe pierwsze zapytania: zostaje para zapisana jako pierwsza
  await db.prepare("INSERT INTO ustawienia (klucz, wartosc) VALUES ('vapid', ?) ON CONFLICT (klucz) DO NOTHING").bind(JSON.stringify(keys)).run();
  const saved = await db.prepare("SELECT wartosc FROM ustawienia WHERE klucz = 'vapid'").first<{ wartosc: string }>();
  return saved ? (JSON.parse(saved.wartosc) as VapidKeys) : keys;
}

/** Nagłówek Authorization dla usługi push (RFC 8292): JWT ES256 na adres usługi, ważny 12 h. */
export async function vapidAuth(endpoint: string, keys: VapidKeys, now: Date): Promise<string> {
  const aud = new URL(endpoint).origin;
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: 'https://nexo-1sr.pages.dev' })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${keys.publicKey}`;
}

/** Szyfrowanie treści dla jednej subskrypcji (RFC 8291, aes128gcm, jeden rekord). */
export async function encryptPayload(p256dh: string, auth: string, plaintext: Bytes): Promise<Bytes> {
  const uaPublic = fromB64url(p256dh);
  const authSecret = fromB64url(auth);
  const eph = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', eph.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as EcdhKeyDeriveParams, eph.privateKey, 256));
  const one = new Uint8Array([1]);
  const ikm = await hmac(await hmac(authSecret, shared), concat(te.encode('WebPush: info\0'), uaPublic, asPublic, one));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode('Content-Encoding: aes128gcm\0'), one))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode('Content-Encoding: nonce\0'), one))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

/** Subskrypcja musi wskazywać znaną usługę push (Apple, Google, Mozilla, Microsoft) – nie wysyłamy nigdzie indziej. */
export function validSubscription(s: PushSubscriptionIn | null | undefined): { endpoint: string; p256dh: string; auth: string } | null {
  const endpoint = s?.endpoint, p256dh = s?.keys?.p256dh, auth = s?.keys?.auth;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || !/(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/.test(u.hostname)) return null;
    if (fromB64url(p256dh).length !== 65 || fromB64url(auth).length !== 16) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

export interface PushResult { service: string; status: number; info: string }

/**
 * Wysyła powiadomienie do wszystkich subskrypcji danego rodzaju. Testerzy: `exceptTester` pomija jedną osobę,
 * `onlyTester` – tylko jej urządzenia (próbne powiadomienie). Wygasłe subskrypcje (404/410) usuwa.
 * Zwraca odpowiedź usługi push dla każdego urządzenia (opis błędu – jak dziennik na stronie fotograficznej).
 * Bez nagłówka Topic: Apple go odrzucał (400 BadWebPushTopic) – lekcja ze strony fotograficznej.
 */
export async function notify(ctx: Ctx, kind: PushKind, msg: PushMessage, opts: { exceptTester?: number; onlyTester?: number } = {}): Promise<PushResult[]> {
  const { results } = await ctx.env.DB.prepare('SELECT endpoint, tester_id, p256dh, auth FROM web_push WHERE kind = ?').bind(kind)
    .all<{ endpoint: string; tester_id: number | null; p256dh: string; auth: string }>();
  const targets = results.filter((r) => r.tester_id !== opts.exceptTester && (opts.onlyTester === undefined || r.tester_id === opts.onlyTester));
  return pushTo(ctx, kind, targets.map((r) => ({ ...r, msg })));
}

/**
 * Konta randkowe (12.12.2026): powiadomienia w wersji webowej (dotąd tylko Expo w aplikacji natywnej).
 * `msgFor` dostaje język osoby – teksty jak w powiadomieniach Expo (PUSH_ES).
 */
export async function notifyUsers(ctx: Ctx, userIds: string[], msgFor: (lang: string | null, userId: string) => PushMessage): Promise<PushResult[]> {
  if (!userIds.length) return [];
  const { results } = await ctx.env.DB.prepare(`SELECT w.endpoint, w.user_id, w.p256dh, w.auth, p.lang FROM web_push w LEFT JOIN profiles p ON p.id = w.user_id
    WHERE w.kind = 'user' AND w.user_id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds)
    .all<{ endpoint: string; user_id: string; p256dh: string; auth: string; lang: string | null }>();
  return pushTo(ctx, 'user', results.map((r) => ({ ...r, msg: msgFor(r.lang, r.user_id) })));
}

async function pushTo(ctx: Ctx, kind: PushKind, targets: { endpoint: string; p256dh: string; auth: string; msg: PushMessage }[]): Promise<PushResult[]> {
  if (!targets.length) return [];
  const db = ctx.env.DB;
  const keys = await vapidKeys(db);
  return Promise.all(targets.map(async (r): Promise<PushResult> => {
    const service = new URL(r.endpoint).hostname;
    const payload = te.encode(JSON.stringify({ title: r.msg.title.slice(0, 80), body: r.msg.body.slice(0, 180), url: r.msg.url }));
    try {
      const res = await fetch(r.endpoint, {
        method: 'POST',
        headers: {
          Authorization: await vapidAuth(r.endpoint, keys, ctx.now),
          'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high',
        },
        body: await encryptPayload(r.p256dh, r.auth, payload),
      });
      if (res.status === 404 || res.status === 410) await db.prepare('DELETE FROM web_push WHERE endpoint = ? AND kind = ?').bind(r.endpoint, kind).run();
      const info = res.ok ? 'przyjęte do dostarczenia' : ((await res.text().catch(() => '')).slice(0, 200) || res.statusText || 'błąd');
      return { service, status: res.status, info };
    } catch (e) {
      // usługa push chwilowo niedostępna – jedno urządzenie nie blokuje pozostałych
      return { service, status: 0, info: String(e instanceof Error ? e.message : e).slice(0, 200) };
    }
  }));
}
