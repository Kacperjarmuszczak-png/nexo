// Klucze dostępu (passkey, WebAuthn – 12.12.2026): logowanie Face ID / odciskiem palca / blokadą ekranu zamiast kodu konta.
// Bez zewnętrznych bibliotek: przeglądarka podaje klucz publiczny w SPKI (getPublicKey), więc bez CBOR i atestacji („none”).
// Logowanie sprawdza podpis nad authenticatorData || SHA-256(clientDataJSON), wyzwanie (jednorazowe, 5 min),
// pochodzenie strony i skrót rpId. Obsługiwane algorytmy: ES256 (-7), RS256 (-257), Ed25519 (-8).
import { fromB64url } from './webpush';

type Bytes = Uint8Array<ArrayBuffer>;
export const PASSKEY_ALGS = [-7, -257, -8];
export const CHALLENGE_MS = 5 * 60_000;

const sha256 = async (b: Bytes): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest('SHA-256', b));

export interface ClientData { type: string; challenge: string; origin: string }
export function parseClientData(b64: string): ClientData | null {
  try {
    const d = JSON.parse(new TextDecoder().decode(fromB64url(b64))) as Partial<ClientData>;
    return typeof d.type === 'string' && typeof d.challenge === 'string' && typeof d.origin === 'string' ? (d as ClientData) : null;
  } catch {
    return null;
  }
}

/** Strona, z której przyszło wywołanie, musi być na tym samym hoście co rpId (https, lokalnie też http). */
export function originOk(origin: string, rpId: string): boolean {
  try {
    const u = new URL(origin);
    return u.hostname === rpId && (u.protocol === 'https:' || u.hostname === 'localhost');
  } catch {
    return false;
  }
}

/** Podpis ECDSA z uwierzytelniacza jest w DER – WebCrypto chce r || s po 32 bajty. */
export function derToRaw(der: Bytes): Bytes {
  if (der[0] !== 0x30) return der;
  let o = 2;
  if (der[1] & 0x80) o = 2 + (der[1] & 0x7f);
  const part = (): Bytes => {
    if (der[o] !== 0x02) throw new Error('DER');
    const len = der[o + 1];
    let v = der.slice(o + 2, o + 2 + len);
    o += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = part(), s = part();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

/**
 * Sprawdza logowanie kluczem: rpId (skrót w authenticatorData), obecność użytkownika (flaga UP) i podpis.
 * Zwraca licznik podpisów z uwierzytelniacza (0, gdy go nie prowadzi – np. iCloud Keychain).
 */
export async function verifyAssertion(opts: {
  publicKey: string; alg: number; rpId: string; authenticatorData: string; clientDataJSON: string; signature: string;
}): Promise<number | null> {
  try {
    const auth = fromB64url(opts.authenticatorData);
    if (auth.length < 37) return null;
    const rpHash = await sha256(new TextEncoder().encode(opts.rpId) as Bytes);
    if (!rpHash.every((b, i) => b === auth[i])) return null;
    if (!(auth[32] & 0x01)) return null;
    const signed = new Uint8Array(auth.length + 32);
    signed.set(auth, 0);
    signed.set(await sha256(fromB64url(opts.clientDataJSON)), auth.length);
    const spki = fromB64url(opts.publicKey);
    let sig = fromB64url(opts.signature);
    let ok = false;
    if (opts.alg === -7) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      sig = derToRaw(sig);
      ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, signed);
    } else if (opts.alg === -257) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, signed);
    } else if (opts.alg === -8) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'Ed25519' }, false, ['verify']);
      ok = await crypto.subtle.verify('Ed25519', key, sig, signed);
    }
    if (!ok) return null;
    return new DataView(auth.buffer, auth.byteOffset + 33, 4).getUint32(0);
  } catch {
    return null;
  }
}
