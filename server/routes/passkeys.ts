import { newSession, requireUser, route } from '../core';
import { body, clientIp, fail, json, randomToken, recordAttempt, tooMany } from '../lib';
import { CHALLENGE_MS, PASSKEY_ALGS, originOk, parseClientData, verifyAssertion } from '../passkey';
import { type Ctx } from '../types';
import { b64url, fromB64url } from '../webpush';

// ---------------------------------------------------------------------------
// Klucze dostępu (12.12.2026): odzyskanie konta bez kodu. Dodaje się je zalogowanym (Ustawienia → „Klucz dostępu”),
// logowanie na ekranie „Mam już konto”. Tabela passkeys (id = identyfikator klucza z przeglądarki, klucz publiczny SPKI),
// wyzwania w passkey_challenges (jednorazowe, CHALLENGE_MS). Nowy kod konta usuwa też klucze (ktoś mógł dodać swój).
// ---------------------------------------------------------------------------

/** Najwyżej tyle kluczy na konto (telefon, komputer, menedżer haseł…). */
export const PASSKEYS_MAX = 10;

const rpIdOf = (ctx: Ctx) => ctx.url.hostname;

async function newChallenge(ctx: Ctx, kind: 'add' | 'login', uid: string | null): Promise<string> {
  const db = ctx.env.DB;
  const challenge = randomToken();
  await db.batch([
    db.prepare('DELETE FROM passkey_challenges WHERE created_at < ?').bind(new Date(ctx.now.getTime() - CHALLENGE_MS).toISOString()),
    db.prepare('INSERT INTO passkey_challenges (challenge, kind, user_id, created_at) VALUES (?, ?, ?, ?)').bind(challenge, kind, uid, ctx.now.toISOString()),
  ]);
  return challenge;
}
/** Zużywa wyzwanie (tylko raz, tylko świeże, tego rodzaju i – przy dodawaniu – tej osoby). */
async function takeChallenge(ctx: Ctx, challenge: string, kind: 'add' | 'login', uid: string | null): Promise<boolean> {
  const r = await ctx.env.DB.prepare('DELETE FROM passkey_challenges WHERE challenge = ? AND kind = ? AND created_at >= ? AND (user_id IS ? OR ? IS NULL) RETURNING challenge')
    .bind(challenge, kind, new Date(ctx.now.getTime() - CHALLENGE_MS).toISOString(), uid, uid).first();
  return !!r;
}

route('GET', '/api/klucze-dostepu', async (ctx) => {
  const uid = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT id, device, created_at, last_used_at FROM passkeys WHERE user_id = ? ORDER BY created_at')
    .bind(uid).all<{ id: string; device: string | null; created_at: string; last_used_at: string | null }>();
  return json(results.map((r) => ({ id: r.id, device: r.device, createdAt: r.created_at, lastUsedAt: r.last_used_at })));
});

route('POST', '/api/klucze-dostepu/opcje', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const p = await db.prepare('SELECT display_name FROM profiles WHERE id = ?').bind(uid).first<{ display_name: string | null }>();
  const { results } = await db.prepare('SELECT id FROM passkeys WHERE user_id = ?').bind(uid).all<{ id: string }>();
  if (results.length >= PASSKEYS_MAX) fail('NEXO_PASSKEY_LIMIT');
  return json({
    challenge: await newChallenge(ctx, 'add', uid), rpId: rpIdOf(ctx),
    // uchwyt użytkownika: identyfikator konta (bez danych osobowych); nazwa w menedżerze haseł – imię albo „Nexo”
    userId: b64url(new TextEncoder().encode(uid)), name: p?.display_name ? `${p.display_name} · Nexo` : 'Nexo',
    exclude: results.map((r) => r.id), algs: PASSKEY_ALGS,
  });
});

route('POST', '/api/klucze-dostepu/dodaj', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ id?: string; clientDataJSON?: string; publicKey?: string; alg?: number; device?: string }>(ctx.request);
  const cd = parseClientData(String(b.clientDataJSON ?? ''));
  if (!cd || cd.type !== 'webauthn.create' || !originOk(cd.origin, rpIdOf(ctx))) fail('NEXO_PASSKEY_INVALID');
  if (!(await takeChallenge(ctx, cd!.challenge, 'add', uid))) fail('NEXO_PASSKEY_EXPIRED');
  const id = String(b.id ?? '');
  const alg = Number(b.alg);
  const pk = String(b.publicKey ?? '');
  try {
    if (!id || id.length > 1400 || fromB64url(id).length < 16 || !PASSKEY_ALGS.includes(alg) || pk.length > 1200 || fromB64url(pk).length < 32) fail('NEXO_PASSKEY_INVALID');
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('NEXO_')) throw e;
    fail('NEXO_PASSKEY_INVALID');
  }
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(uid).first<{ n: number }>())?.n ?? 0;
  if (count >= PASSKEYS_MAX) fail('NEXO_PASSKEY_LIMIT');
  const r = await db.prepare('INSERT INTO passkeys (id, user_id, public_key, alg, sign_count, device, created_at) VALUES (?, ?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING')
    .bind(id, uid, pk, alg, String(b.device ?? '').slice(0, 60) || null, ctx.now.toISOString()).run();
  if (!r.meta?.changes) fail('NEXO_PASSKEY_INVALID');
  return json({ ok: true });
});

route('POST', '/api/klucze-dostepu/usun', async (ctx) => {
  const uid = await requireUser(ctx);
  await ctx.env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?').bind(String((await body<{ id?: string }>(ctx.request)).id ?? ''), uid).run();
  return json({ ok: true });
});

// Logowanie kluczem – bez konta w zapytaniu (klucz sam mówi, czyj jest). Te same limity prób co przy kodzie.
route('POST', '/api/klucze-dostepu/wyzwanie', async (ctx) => {
  if (await tooMany(ctx.env.DB, clientIp(ctx.request), 'logowanie', 8, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  return json({ challenge: await newChallenge(ctx, 'login', null), rpId: rpIdOf(ctx) });
});

route('POST', '/api/klucze-dostepu/wejdz', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'logowanie', 8, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  const b = await body<{ id?: string; clientDataJSON?: string; authenticatorData?: string; signature?: string }>(ctx.request);
  const bad = async (code: string): Promise<never> => {
    await recordAttempt(db, ip, 'logowanie', ctx.now);
    return fail(code, 401);
  };
  const cd = parseClientData(String(b.clientDataJSON ?? ''));
  if (!cd || cd.type !== 'webauthn.get' || !originOk(cd.origin, rpIdOf(ctx))) return bad('NEXO_PASSKEY_INVALID');
  if (!(await takeChallenge(ctx, cd!.challenge, 'login', null))) return bad('NEXO_PASSKEY_EXPIRED');
  const key = await db.prepare('SELECT p.user_id, p.public_key, p.alg, p.sign_count FROM passkeys p JOIN profiles u ON u.id = p.user_id WHERE p.id = ?')
    .bind(String(b.id ?? '')).first<{ user_id: string; public_key: string; alg: number; sign_count: number }>();
  if (!key) return bad('NEXO_PASSKEY_UNKNOWN');
  const count = await verifyAssertion({
    publicKey: key!.public_key, alg: key!.alg, rpId: rpIdOf(ctx),
    authenticatorData: String(b.authenticatorData ?? ''), clientDataJSON: String(b.clientDataJSON ?? ''), signature: String(b.signature ?? ''),
  });
  if (count === null) return bad('NEXO_PASSKEY_INVALID');
  // licznik, który się cofa, to znak skopiowanego klucza (0 = uwierzytelniacz go nie prowadzi)
  if (count! > 0 && count! <= key!.sign_count) return bad('NEXO_PASSKEY_INVALID');
  await db.prepare('UPDATE passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?').bind(count, ctx.now.toISOString(), String(b.id)).run();
  return json({ token: await newSession(ctx, key!.user_id) });
});
