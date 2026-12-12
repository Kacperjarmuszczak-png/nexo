// Klucze dostępu w przeglądarce (12.12.2026): Face ID / odcisk palca / blokada ekranu zamiast kodu konta.
// Serwer: server/passkey.ts i server/routes/passkeys.ts. W aplikacji natywnej i w demo – niedostępne.
import { Platform } from 'react-native';
import { shortDevice } from './errorReport';

export interface PasskeyCreateOptions { challenge: string; rpId: string; userId: string; name: string; exclude: string[]; algs: number[] }
export interface PasskeyRegistration { id: string; clientDataJSON: string; publicKey: string; alg: number; device: string }
export interface PasskeyAssertion { id: string; clientDataJSON: string; authenticatorData: string; signature: string }

const toB64url = (buf: ArrayBuffer) => {
  let s = '';
  for (const c of new Uint8Array(buf)) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export function passkeySupported(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function' && !!navigator.credentials;
}

/** Przerwane przez osobę (zamknięte okienko Face ID) – bez czerwonego komunikatu. */
export class PasskeyCancelled extends Error {}

function rethrow(e: unknown): never {
  if (e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError')) throw new PasskeyCancelled();
  if (e instanceof DOMException && e.name === 'InvalidStateError') throw new Error('NEXO_PASSKEY_EXISTS');
  throw e instanceof Error ? e : new Error(String(e));
}

export async function createPasskey(o: PasskeyCreateOptions): Promise<PasskeyRegistration> {
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        challenge: fromB64url(o.challenge),
        rp: { id: o.rpId, name: 'Nexo' },
        user: { id: fromB64url(o.userId), name: o.name, displayName: o.name },
        pubKeyCredParams: o.algs.map((alg) => ({ type: 'public-key' as const, alg })),
        excludeCredentials: o.exclude.map((id) => ({ type: 'public-key' as const, id: fromB64url(id) })),
        // klucz zapisany w telefonie / menedżerze haseł – logowanie bez wpisywania czegokolwiek
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
        attestation: 'none',
        timeout: 120_000,
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    rethrow(e);
  }
  const r = cred?.response as AuthenticatorAttestationResponse | undefined;
  const pk = r?.getPublicKey?.();
  const alg = r?.getPublicKeyAlgorithm?.();
  if (!cred || !r || !pk || alg === undefined) throw new Error('NEXO_PASSKEY_UNSUPPORTED');
  return { id: toB64url(cred.rawId), clientDataJSON: toB64url(r.clientDataJSON), publicKey: toB64url(pk), alg, device: shortDevice() };
}

export async function getPasskey(o: { challenge: string; rpId: string }): Promise<PasskeyAssertion> {
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: { challenge: fromB64url(o.challenge), rpId: o.rpId, userVerification: 'preferred', timeout: 120_000 },
    })) as PublicKeyCredential | null;
  } catch (e) {
    rethrow(e);
  }
  const r = cred?.response as AuthenticatorAssertionResponse | undefined;
  if (!cred || !r) throw new PasskeyCancelled();
  return { id: toB64url(cred.rawId), clientDataJSON: toB64url(r.clientDataJSON), authenticatorData: toB64url(r.authenticatorData), signature: toB64url(r.signature) };
}
