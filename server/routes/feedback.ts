import { normalizeTesterNick } from '../../shared/testerNick.ts';
import { EMAIL_RE, route, sessionUser } from '../core';
import { body, checkPassword, clientIp, fail, hashPassword, hmac, json, parseJson, randomToken, recordAttempt, tooMany } from '../lib';
import { type Ctx } from '../types';
import { notify } from '../webpush';
import { testerFromToken } from './testers';

// ---------------------------------------------------------------------------
// Zgłoszenia problemów i nabór testerów (bez logowania)
// ---------------------------------------------------------------------------

export const FEEDBACK_KINDS = ['blad', 'pomysl', 'pytanie', 'konto', 'inne'];
route('POST', '/api/zgloszenie', async (ctx) => {
  const db = ctx.env.DB;
  const uid = await sessionUser(ctx);
  const ip = clientIp(ctx.request);
  // Zgłoszenia tylko od testerów: osoba zapisana do testów (przepustka z zapisu) albo zalogowana w aplikacji.
  const testerId = await testerFromToken(ctx);
  const tester = testerId ? { id: testerId } : null;
  if (!uid && !tester) fail('NEXO_TESTER_REQUIRED', 403);
  if (await tooMany(db, ip, 'zgloszenie', 10, 86400, ctx.now)) fail('NEXO_FEEDBACK_LIMIT', 429);
  const b = await body<{ kind?: string; message?: string; contactEmail?: string; platform?: string; appVersion?: string; files?: number }>(ctx.request);
  const message = String(b.message ?? '').trim();
  // 3.12.2026: zgłoszenie wymaga opisu; błąd – także co najmniej jednego zdjęcia albo nagrania (dosyłane zaraz potem).
  // Pomysły, pytania i reszta mogą być bez plików.
  if (message.length < 10) fail('NEXO_FEEDBACK_EMPTY');
  const kind = FEEDBACK_KINDS.includes(String(b.kind)) ? String(b.kind) : 'inne';
  if (kind === 'blad' && !(Number(b.files) >= 1)) fail('NEXO_FEEDBACK_MEDIA');
  const contact = String(b.contactEmail ?? '').trim().toLowerCase();
  if (contact && !EMAIL_RE.test(contact)) fail('NEXO_INVALID_EMAIL');
  await recordAttempt(db, ip, 'zgloszenie', ctx.now);
  const res = await db.prepare('INSERT INTO feedback (user_id, tester_id, kind, message, contact_email, platform, app_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(uid, tester?.id ?? null, kind, message.slice(0, 2000), contact.slice(0, 200) || null, String(b.platform ?? '').slice(0, 40) || null, String(b.appVersion ?? '').slice(0, 40) || null, ctx.now.toISOString()).run();
  const id = res.meta?.last_row_id ?? 0;
  const KIND_TITLE: Record<string, string> = { blad: 'Nowy błąd', pomysl: 'Nowy pomysł', pytanie: 'Nowe pytanie', konto: 'Zgłoszenie: konto', inne: 'Nowe zgłoszenie' };
  ctx.waitUntil(notify(ctx, 'admin', { title: KIND_TITLE[kind], body: message, url: '/admin' }).catch(() => undefined));
  // przepustka do dołączenia zrzutów ekranu do tego zgłoszenia (bez logowania)
  return json({ ok: true, id, uploadToken: (await hmac(ctx.env.CODE_PEPPER, `f:${id}`)).slice(0, 32) });
});

/**
 * Zdjęcie albo nagranie do zgłoszenia: sam plik w treści, najwyżej 3 na zgłoszenie, do godziny od wysłania.
 * Rodzaj rozpoznajemy po pierwszych bajtach: JPEG / PNG (do 3 MB), MP4 / MOV / WebM (do 50 MB).
 */
export const FEEDBACK_PHOTOS = 3;
export const MEDIA_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', weba: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
export function mediaKind(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') return String.fromCharCode(b[8], b[9]) === 'qt' ? 'mov' : 'mp4';
  return null;
}
route('POST', '/api/zgloszenie/:id/zdjecie', async (ctx, [rawId]) => {
  const db = ctx.env.DB;
  const id = Number(rawId);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  if (ctx.url.searchParams.get('t') !== (await hmac(ctx.env.CODE_PEPPER, `f:${id}`)).slice(0, 32)) fail('NEXO_NOT_FOUND', 404);
  const fb = await db.prepare('SELECT photos, created_at FROM feedback WHERE id = ?').bind(id).first<{ photos: string | null; created_at: string }>();
  if (!fb || ctx.now.getTime() - Date.parse(fb.created_at) > 3600e3) fail('NEXO_NOT_FOUND', 404);
  const photos = parseJson<string[]>(fb!.photos, []);
  if (photos.length >= FEEDBACK_PHOTOS) fail('NEXO_TOO_MANY_FILES');
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? mediaKind(new Uint8Array(data, 0, 12)) : null;
  const video = ext === 'mp4' || ext === 'mov' || ext === 'webm';
  if (!ext || data.byteLength > (video ? 50 : 3) * 1024 * 1024) fail('NEXO_INVALID_MEDIA');
  const key = `f/${id}/${randomToken().slice(0, 12)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  await db.prepare('UPDATE feedback SET photos = ? WHERE id = ?').bind(JSON.stringify([...photos, key]), id).run();
  return json({ ok: true });
});

/** Podpisany adres pliku zgłoszenia (do podglądu w panelu; ważny 1–2 godziny). */
export async function feedbackPhotoUrl(ctx: Ctx, key: string): Promise<string> {
  const exp = Math.ceil(ctx.now.getTime() / 3600000) * 3600 + 3600;
  const sig = (await hmac(ctx.env.CODE_PEPPER, `fz:${key}|${exp}`)).slice(0, 32);
  return `/api/zgloszenie-zdjecie?k=${encodeURIComponent(key)}&e=${exp}&s=${sig}`;
}
route('GET', '/api/zgloszenie-zdjecie', async (ctx) => {
  const k = ctx.url.searchParams.get('k') ?? '', e = Number(ctx.url.searchParams.get('e')), s = ctx.url.searchParams.get('s') ?? '';
  // f/ – pliki zgłoszeń, g/ – zdjęcia z czatu testerów (5.12.2026), a/ – wiadomości głosowe (8.12.2026)
  if (!ctx.env.ZDJECIA || !(k.startsWith('f/') || k.startsWith('g/') || k.startsWith('a/')) || !(e * 1000 > ctx.now.getTime())) return new Response('', { status: 404 });
  if ((await hmac(ctx.env.CODE_PEPPER, `fz:${k}|${e}`)).slice(0, 32) !== s) return new Response('', { status: 403 });
  const type = MEDIA_TYPES[k.split('.').pop() ?? ''] ?? 'image/jpeg';
  // „Pobierz” w panelu (7.12.2026): &pobierz=1 – przeglądarka zapisuje plik zamiast go otwierać
  const save: Record<string, string> = ctx.url.searchParams.get('pobierz') === '1'
    ? { 'Content-Disposition': `attachment; filename="nexo-${k.startsWith('f/') ? 'zgloszenie' : 'czat'}-${k.split('/').slice(1).join('-').replace(/[^\w.-]/g, '')}"` } : {};
  // Nagrania: Safari odtwarza wideo tylko z obsługą fragmentów (Range).
  const m = /^bytes=(\d+)-(\d*)$/.exec(ctx.request.headers.get('Range') ?? '');
  if (m) {
    const offset = Number(m[1]);
    const end = m[2] ? Number(m[2]) : undefined;
    const obj = await ctx.env.ZDJECIA.get(k, { range: { offset, length: end !== undefined ? end - offset + 1 : undefined } });
    if (!obj) return new Response('', { status: 404 });
    const size = obj.size ?? 0;
    const last = Math.min(end ?? size - 1, size - 1);
    return new Response(obj.body as BodyInit, { status: 206, headers: {
      'Content-Type': type, 'Content-Range': `bytes ${offset}-${last}/${size}`, 'Content-Length': String(last - offset + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', ...save,
    } });
  }
  const obj = await ctx.env.ZDJECIA.get(k);
  if (!obj) return new Response('', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', ...save } });
});

/**
 * Błędy z telefonów (10.12.2026): aplikacja, /testy i panel zgłaszają tu wyjątki JS i błędy serwera, które zobaczyły.
 * Bez logowania (błąd może być przy wejściu), najwyżej ERRORS_PER_HOUR z jednego adresu; nic poza opisem błędu,
 * ekranem, przeglądarką i wersją – bez treści wiadomości i danych z formularzy.
 */
export const ERRORS_PER_HOUR = 30;
export const ERRORS_KEEP_DAYS = 30;
export const ERROR_KINDS = ['js', 'promise', 'api', 'render'];
route('POST', '/api/blad', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'blad', ERRORS_PER_HOUR, 3600, ctx.now)) return json({ ok: false });
  await recordAttempt(db, ip, 'blad', ctx.now);
  const b = await body<{ kind?: string; message?: string; screen?: string; device?: string; version?: string }>(ctx.request);
  const message = String(b.message ?? '').trim().slice(0, 600);
  if (!message) return json({ ok: false });
  const kind = ERROR_KINDS.includes(String(b.kind)) ? String(b.kind) : 'js';
  await db.prepare('INSERT INTO client_errors (kind, message, screen, device, version, user_id, tester_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(kind, message, String(b.screen ?? '').slice(0, 120) || null, String(b.device ?? '').slice(0, 160) || null, String(b.version ?? '').slice(0, 40) || null,
      await sessionUser(ctx), await testerFromToken(ctx), ctx.now.toISOString()).run();
  return json({ ok: true });
});

route('POST', '/api/testy', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  const b = await body<{ name?: string; platform?: string; device?: string; city?: string; motivation?: string; consent?: boolean; password?: string }>(ctx.request);
  if (!b.consent) fail('NEXO_CONSENT_REQUIRED');
  const raw = String(b.name ?? '').trim();
  if (!raw) fail('NEXO_NAME_REQUIRED');
  // nick: imię + pierwsza litera nazwiska + wiek, np. WiktoriaN20
  const name = normalizeTesterNick(raw);
  if (!name) fail('NEXO_NICK_FORMAT');
  if (!['ios', 'android', 'web'].includes(String(b.platform))) fail('NEXO_INVALID_PLATFORM');
  // model telefonu (iPhone / Android) albo nazwa przeglądarki – wymagane
  if (!String(b.device ?? '').trim()) fail('NEXO_DEVICE_REQUIRED');
  // hasło – do wejścia imieniem i hasłem na innym urządzeniu
  const password = String(b.password ?? '');
  if (password.length < 6 || password.length > 100) fail('NEXO_PASSWORD_SHORT');
  const { results: same } = await db.prepare('SELECT password_hash FROM testers WHERE lower(name) = lower(?)').bind(name).all<{ password_hash: string | null }>();
  for (const x of same) if (await checkPassword(ctx.env.CODE_PEPPER, password, x.password_hash)) fail('NEXO_TESTER_EXISTS');
  // bez e-maila nie wykryjemy powtórek – chroni limit zapisów z jednego adresu
  if (await tooMany(db, ip, 'testy', 5, 3600, ctx.now)) fail('NEXO_SIGNUP_LIMIT', 429);
  await recordAttempt(db, ip, 'testy', ctx.now);
  const s = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n) || null;
  // przepustka do czatu z Tobą (zapamiętana tylko na urządzeniu testera; w bazie HMAC)
  const token = randomToken();
  const res = await db.prepare('INSERT INTO testers (name, platform, device, city, motivation, token_hash, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(name, b.platform, s(b.device, 80), s(b.city, 60), s(b.motivation, 1000), await hmac(ctx.env.CODE_PEPPER, `t:${token}`), await hashPassword(ctx.env.CODE_PEPPER, password), ctx.now.toISOString()).run();
  void res;
  ctx.waitUntil(notify(ctx, 'admin', { title: 'Nowy zapis do testów', body: `${name} · ${b.platform === 'ios' ? 'iPhone' : b.platform === 'android' ? 'Android' : 'przeglądarka'}`, url: '/admin' }).catch(() => undefined));
  return json({ ok: true, token });
});
