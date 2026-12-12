import { normalizeTesterNick } from '../../shared/testerNick.ts';
import { activeThreshold, requireUser, route, sessionUser } from '../core';
import { body, checkPassword, clientIp, fail, hashPassword, hmac, json, parseJson, randomToken, recordAttempt, tooMany, warsawDate } from '../lib';
import { type Ctx, type D1Database } from '../types';
import { notify } from '../webpush';
import { MEDIA_TYPES, feedbackPhotoUrl, mediaKind } from './feedback';

// ---------------------------------------------------------------------------
// Wspólny czat testerów (3.12.2026): wszyscy zapisani do testów i moderator w jednej rozmowie.
// Tester: nagłówek X-Tester-Token z zapisu albo z wejścia imieniem i hasłem.
// ---------------------------------------------------------------------------

export type GroupRow = { id: number; tester_id: number | null; sender: string; body: string; photo_key: string | null; photo_keys: string | null; created_at: string; author: string | null };
/** Klucze zdjęć wiadomości: od 6.12.2026 lista (`photo_keys`), wcześniej jedno zdjęcie (`photo_key`). */
export const groupPhotoKeys = (r: { photo_key: string | null; photo_keys: string | null }) => [...(r.photo_key ? [r.photo_key] : []), ...parseJson<string[]>(r.photo_keys, [])];
export const groupOut = async (ctx: Ctx, r: GroupRow, me: number | null) => ({
  id: r.id, from: r.sender, testerId: r.tester_id, author: r.sender === 'admin' ? 'Nexo' : r.author ?? 'Tester', mine: r.sender === 'admin' ? me === null : r.tester_id === me,
  body: r.body, photos: await Promise.all(groupPhotoKeys(r).map((k) => feedbackPhotoUrl(ctx, k))), accessCode: null, createdAt: r.created_at,
});
/** Ostatnie 300 wiadomości albo tylko nowsze niż `after`. me – tester, który patrzy (null = panel). */
export async function groupMessages(ctx: Ctx, after: number, me: number | null) {
  const db = ctx.env.DB;
  const sql = 'SELECT g.id, g.tester_id, g.sender, g.body, g.photo_key, g.photo_keys, g.created_at, t.name AS author FROM group_messages g LEFT JOIN testers t ON t.id = g.tester_id';
  const { results } = after > 0
    ? await db.prepare(`${sql} WHERE g.id > ? ORDER BY g.id LIMIT 500`).bind(after).all<GroupRow>()
    : await db.prepare(`SELECT * FROM (${sql} ORDER BY g.id DESC LIMIT 300) ORDER BY id`).all<GroupRow>();
  return Promise.all(results.map((r) => groupOut(ctx, r, me)));
}
/** Najwyżej tyle zdjęć w jednej wiadomości czatu testerów. */
export const GROUP_PHOTOS = 6;
/**
 * Zdjęcia na czacie testerów. 6.12.2026: najpierw wybór i podgląd (z podpisem) w aplikacji, potem wysyłka – każde zdjęcie
 * trafia osobno na serwer (`…/zdjecie` zwraca tylko klucz), a wiadomość z tekstem i listą kluczy idzie na końcu.
 * JPEG/PNG do 3 MB (aplikacja koduje je ponownie do JPEG – bez metadanych). Klucz z przedrostkiem osoby (`g/t<id>/`,
 * moderator `g/n/`) – do wiadomości można dołączyć tylko własne, jeszcze nieużyte pliki.
 */
export async function saveGroupPhoto(ctx: Ctx, owner: string): Promise<string> {
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const ip = clientIp(ctx.request);
  if (await tooMany(ctx.env.DB, ip, 'czat-zdjecie', 120, 3600, ctx.now)) fail('NEXO_LIMIT', 429);
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? mediaKind(new Uint8Array(data, 0, 12)) : null;
  if ((ext !== 'jpg' && ext !== 'png') || data.byteLength > 3 * 1024 * 1024) fail('NEXO_INVALID_PHOTO');
  await recordAttempt(ctx.env.DB, ip, 'czat-zdjecie', ctx.now);
  const key = `g/${owner}/${warsawDate(ctx.now)}-${randomToken().slice(0, 16)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  return key;
}
/** Treść i zdjęcia nowej wiadomości: tekst może być pusty, gdy są zdjęcia; klucze tylko własne i nieużyte. */
export async function groupMessageInput(ctx: Ctx, owner: string): Promise<{ text: string; keys: string[] }> {
  const b = await body<{ body?: string; photos?: unknown }>(ctx.request);
  const text = String(b.body ?? '').trim();
  const keys = Array.isArray(b.photos) ? [...new Set(b.photos.map(String))] : [];
  if (keys.length > GROUP_PHOTOS) fail('NEXO_TOO_MANY_FILES');
  if (text.length > 2000 || (!text && !keys.length)) fail('NEXO_INVALID_MESSAGE');
  for (const k of keys) {
    if (!new RegExp(`^g/${owner}/[\\w-]+\\.(jpg|png)$`).test(k)) fail('NEXO_INVALID_PHOTO');
    if (await ctx.env.DB.prepare('SELECT 1 FROM group_messages WHERE photo_key = ? OR photo_keys LIKE ? UNION ALL SELECT 1 FROM private_messages WHERE photo_keys LIKE ?')
      .bind(k, `%"${k}"%`, `%"${k}"%`).first()) fail('NEXO_INVALID_PHOTO');
  }
  return { text, keys };
}
export const photoNote = (keys: string[]) => (keys.length === 1 ? '📷 Zdjęcie' : `📷 Zdjęcia (${keys.length})`);
/** Usuwa pliki zdjęć z czatu (przy usuwaniu wiadomości albo osoby z zapisu). */
export async function dropGroupPhotos(ctx: Ctx, where: string, arg: number) {
  const { results } = await ctx.env.DB.prepare(`SELECT photo_key, photo_keys FROM group_messages WHERE ${where} AND (photo_key IS NOT NULL OR photo_keys IS NOT NULL)`).bind(arg).all<{ photo_key: string | null; photo_keys: string | null }>();
  const keys = results.flatMap(groupPhotoKeys);
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
}
/** Czy osoba z zapisów ma konto w aplikacji (konto założone z przepustką albo dawnym kodem dla niej). */
export async function testerHasAccount(db: D1Database, testerId: number): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 FROM profiles WHERE tester_id = ? UNION SELECT 1 FROM access_codes WHERE tester_id = ? AND used_at IS NOT NULL').bind(testerId, testerId).first());
}

export async function requireTester(ctx: Ctx) {
  const id = await testerFromToken(ctx);
  const row = id ? await ctx.env.DB.prepare('SELECT id, name, status, password_hash, muted FROM testers WHERE id = ?').bind(id).first<{ id: number; name: string; status: string; password_hash: string | null; muted: number }>() : null;
  if (!row) fail('NEXO_TESTER_UNKNOWN', 401);
  // panel: kiedy tester ostatnio był na stronie (/testy odpytuje czat co 5 s – zapis najwyżej co 2 minuty)
  ctx.waitUntil(ctx.env.DB.prepare('UPDATE testers SET last_active_at = ? WHERE id = ? AND (last_active_at IS NULL OR last_active_at < ?)')
    .bind(ctx.now.toISOString(), row!.id, activeThreshold(ctx)).run().catch(() => undefined));
  return row!;
}
/** Tester z przepustki: z zapisu na tym urządzeniu (testers.token_hash) albo z logowania hasłem (tester_sessions). */
export async function testerFromToken(ctx: Ctx): Promise<number | null> {
  const token = ctx.request.headers.get('X-Tester-Token') ?? '';
  if (!token) return null;
  const h = await hmac(ctx.env.CODE_PEPPER, `t:${token}`);
  const a = await ctx.env.DB.prepare('SELECT id FROM testers WHERE token_hash = ?').bind(h).first<{ id: number }>();
  if (a) return a.id;
  const b = await ctx.env.DB.prepare('SELECT tester_id AS id FROM tester_sessions WHERE token_hash = ?').bind(h).first<{ id: number }>();
  return b?.id ?? null;
}
route('GET', '/api/tester/czat', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  // zalogowana w aplikacji osoba z przepustką testera → połącz konto z zapisem (widać w panelu)
  const uid = await sessionUser(ctx);
  if (uid) await db.prepare('UPDATE profiles SET tester_id = ? WHERE id = ? AND tester_id IS NULL').bind(me.id, uid).run();
  return json({ name: me.name, hasPassword: !!me.password_hash, muted: !!me.muted, joined: await testerHasAccount(db, me.id), messages: await groupMessages(ctx, Number(ctx.url.searchParams.get('po') ?? 0) || 0, me.id),
    ...(await privateState(db, me.id)) });
});
// Wejście do czatu nickiem i hasłem (inne urządzenie). Bez blokady po złych hasłach (prośba właściciela 4.12.2026).
route('POST', '/api/tester/wejdz', async (ctx) => {
  const db = ctx.env.DB;
  const b = await body<{ name?: string; password?: string }>(ctx.request);
  // nick wpisany dowolnie („martak 24”, „MARTAK24”) → postać z zapisu; stare zapisy (samo imię) – bez wielkości liter i spacji.
  // Porównanie w JS, bo lower() w SQLite nie zmienia polskich liter (Ł, Ś…).
  const key = (v: string) => (normalizeTesterNick(v) ?? v).replace(/\s+/g, '').toLocaleLowerCase('pl');
  const login = key(String(b.name ?? ''));
  const { results } = await db.prepare('SELECT id, name, password_hash FROM testers').all<{ id: number; name: string; password_hash: string | null }>();
  const same = results.filter((r) => key(r.name) === login);
  // hasło jak przy zapisie; spacja dopisana przez klawiaturę na końcu też przechodzi
  const raw = String(b.password ?? '');
  let found: number | null = null;
  for (const r of same) {
    if (await checkPassword(ctx.env.CODE_PEPPER, raw, r.password_hash) || (raw.trim() !== raw && await checkPassword(ctx.env.CODE_PEPPER, raw.trim(), r.password_hash))) found = r.id;
  }
  if (found === null) {
    // dokładniejszy powód: nie ma takiego nicku / zapis bez hasła / złe hasło
    if (!same.length) fail('NEXO_TESTER_NICK_UNKNOWN', 401);
    if (same.every((r) => !r.password_hash)) fail('NEXO_TESTER_NO_PASSWORD', 401);
    fail('NEXO_TESTER_LOGIN', 401);
  }
  return json({ token: await testerSession(ctx, found!) });
});
export async function testerSession(ctx: Ctx, testerId: number): Promise<string> {
  const token = randomToken();
  await ctx.env.DB.prepare('INSERT INTO tester_sessions (token_hash, tester_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `t:${token}`), testerId, ctx.now.toISOString()).run();
  return token;
}
// Wejście do czatu testerów kontem z aplikacji (4.12.2026): konto połączone z zapisem (profiles.tester_id) nie potrzebuje hasła.
route('POST', '/api/tester/z-konta', async (ctx) => {
  const uid = await requireUser(ctx);
  const row = await ctx.env.DB.prepare('SELECT p.tester_id FROM profiles p JOIN testers t ON t.id = p.tester_id WHERE p.id = ?').bind(uid).first<{ tester_id: number }>();
  if (!row) fail('NEXO_TESTER_NO_LINK', 404);
  return json({ token: await testerSession(ctx, row!.tester_id) });
});
// Ustawienie / zmiana hasła z poziomu czatu (np. osoby zapisane przed hasłami).
route('POST', '/api/tester/haslo', async (ctx) => {
  const me = await requireTester(ctx);
  const password = String((await body<{ password?: string }>(ctx.request)).password ?? '');
  if (password.length < 6 || password.length > 100) fail('NEXO_PASSWORD_SHORT');
  await ctx.env.DB.prepare('UPDATE testers SET password_hash = ? WHERE id = ?').bind(await hashPassword(ctx.env.CODE_PEPPER, password), me.id).run();
  return json({ ok: true });
});

route('POST', '/api/tester/czat', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  if (me.muted) fail('NEXO_TESTER_MUTED', 403);
  const { text, keys } = await groupMessageInput(ctx, `t${me.id}`);
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM group_messages WHERE tester_id = ? AND created_at > ?").bind(me.id, new Date(ctx.now.getTime() - 3600e3).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) fail('NEXO_LIMIT', 429);
  await db.prepare("INSERT INTO group_messages (tester_id, sender, body, photo_keys, created_at) VALUES (?, 'tester', ?, ?, ?)")
    .bind(me.id, text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  ctx.waitUntil(notify(ctx, 'admin', { title: `Czat testerów · ${me.name}`, body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});
// Tester usuwa własną wiadomość (5.12.2026) – znika u wszystkich, razem ze zdjęciem. Cudzej nie usunie (404).
route('POST', '/api/tester/czat/usun', async (ctx) => {
  const me = await requireTester(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  const own = await ctx.env.DB.prepare("SELECT 1 FROM group_messages WHERE id = ? AND tester_id = ? AND sender = 'tester'").bind(id, me.id).first();
  if (!own) fail('NEXO_NOT_FOUND', 404);
  await dropGroupPhotos(ctx, 'id = ?', id);
  await ctx.env.DB.prepare('DELETE FROM group_messages WHERE id = ?').bind(id).run();
  return json({ ok: true });
});
// Plik zdjęcia do wiadomości (6.12.2026): tylko zapis, wiadomość wysyła potem `POST /api/tester/czat` z kluczami.
route('POST', '/api/tester/czat/zdjecie', async (ctx) => {
  const me = await requireTester(ctx);
  // ?prywatne=1 – zdjęcie do rozmowy prywatnej z moderatorem: wyciszenie dotyczy tylko wspólnego czatu
  if (me.muted && ctx.url.searchParams.get('prywatne') !== '1') fail('NEXO_TESTER_MUTED', 403);
  return json({ key: await saveGroupPhoto(ctx, `t${me.id}`) });
});

// ---------------------------------------------------------------------------
// Prywatne rozmowy z testerami (7.12.2026): moderator pisze do jednej osoby, tylko ona to widzi i może odpisać.
// Obok wspólnego czatu; wyciszenie na wspólnym czacie nie blokuje rozmowy prywatnej. Zdjęcia jak na czacie
// (te same pliki `g/t<id>/…` i `g/n/…`, każdy klucz tylko raz). Przeczytane: testers.private_read (tester)
// i testers.private_admin_read (moderator) – numer ostatniej przeczytanej wiadomości.
// ---------------------------------------------------------------------------

export type PrivateRow = { id: number; tester_id: number; sender: string; body: string; photo_keys: string | null; created_at: string };
export const privateOut = async (ctx: Ctx, r: PrivateRow, name: string, viewer: 'tester' | 'admin') => ({
  id: r.id, from: r.sender, testerId: r.tester_id, author: r.sender === 'admin' ? 'Nexo' : name, mine: r.sender === viewer,
  body: r.body, photos: await Promise.all(parseJson<string[]>(r.photo_keys, []).map((k) => feedbackPhotoUrl(ctx, k))), accessCode: null, createdAt: r.created_at,
});
export async function privateMessages(ctx: Ctx, testerId: number, name: string, viewer: 'tester' | 'admin', after: number) {
  const { results } = await ctx.env.DB.prepare(
    'SELECT * FROM (SELECT id, tester_id, sender, body, photo_keys, created_at FROM private_messages WHERE tester_id = ? AND id > ? ORDER BY id DESC LIMIT 300) ORDER BY id',
  ).bind(testerId, after).all<PrivateRow>();
  return Promise.all(results.map((r) => privateOut(ctx, r, name, viewer)));
}
/** Dla testera: ile wiadomości od moderatora jeszcze nie przeczytał i czy rozmowa w ogóle jest. */
export async function privateState(db: D1Database, testerId: number) {
  const r = await db.prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN p.sender = 'admin' AND p.id > t.private_read THEN 1 ELSE 0 END) AS unread
    FROM private_messages p JOIN testers t ON t.id = p.tester_id WHERE p.tester_id = ?`).bind(testerId).first<{ total: number; unread: number | null }>();
  return { privateCount: Number(r?.total ?? 0), privateUnread: Number(r?.unread ?? 0) };
}
export async function sendPrivate(ctx: Ctx, testerId: number, sender: 'tester' | 'admin', owner: string) {
  const { text, keys } = await groupMessageInput(ctx, owner);
  const res = await ctx.env.DB.prepare('INSERT INTO private_messages (tester_id, sender, body, photo_keys, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(testerId, sender, text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  // własna wiadomość = rozmowa przeczytana do niej
  const id = Number(res.meta?.last_row_id ?? 0);
  if (id) await ctx.env.DB.prepare(`UPDATE testers SET ${sender === 'tester' ? 'private_read' : 'private_admin_read'} = MAX(${sender === 'tester' ? 'private_read' : 'private_admin_read'}, ?) WHERE id = ?`).bind(id, testerId).run();
  return { text, keys };
}
export async function dropPrivatePhotos(ctx: Ctx, where: string, arg: number) {
  const { results } = await ctx.env.DB.prepare(`SELECT photo_keys FROM private_messages WHERE ${where} AND photo_keys IS NOT NULL`).bind(arg).all<{ photo_keys: string | null }>();
  const keys = results.flatMap((r) => parseJson<string[]>(r.photo_keys, []));
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
}

route('GET', '/api/tester/prywatne', async (ctx) => {
  const me = await requireTester(ctx);
  return json({ messages: await privateMessages(ctx, me.id, me.name, 'tester', Number(ctx.url.searchParams.get('po') ?? 0) || 0), ...(await privateState(ctx.env.DB, me.id)) });
});
route('POST', '/api/tester/prywatne', async (ctx) => {
  const me = await requireTester(ctx);
  const db = ctx.env.DB;
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM private_messages WHERE tester_id = ? AND sender = 'tester' AND created_at > ?").bind(me.id, new Date(ctx.now.getTime() - 3600e3).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) fail('NEXO_LIMIT', 429);
  const { text, keys } = await sendPrivate(ctx, me.id, 'tester', `t${me.id}`);
  ctx.waitUntil(notify(ctx, 'admin', { title: `Prywatnie · ${me.name}`, body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/tester/prywatne/przeczytane', async (ctx) => {
  const me = await requireTester(ctx);
  await ctx.env.DB.prepare('UPDATE testers SET private_read = MAX(private_read, (SELECT COALESCE(MAX(id), 0) FROM private_messages WHERE tester_id = ?)) WHERE id = ?').bind(me.id, me.id).run();
  return json({ ok: true });
});
route('POST', '/api/tester/prywatne/usun', async (ctx) => {
  const me = await requireTester(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  if (!(await ctx.env.DB.prepare("SELECT 1 FROM private_messages WHERE id = ? AND tester_id = ? AND sender = 'tester'").bind(id, me.id).first())) fail('NEXO_NOT_FOUND', 404);
  await dropPrivatePhotos(ctx, 'id = ?', id);
  await ctx.env.DB.prepare('DELETE FROM private_messages WHERE id = ?').bind(id).run();
  return json({ ok: true });
});
