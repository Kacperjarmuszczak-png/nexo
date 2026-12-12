import { GHOST_DAYS, GOODBYES, GOODBYE_LEN } from '../../shared/goodbye.ts';
import { detectAbuse } from '../../shared/matching/index.ts';
import { PAIR_QUESTIONS, pairQuestionIndex } from '../../shared/pairQuestions.ts';
import { scamWarning } from '../../shared/scam.ts';
import { MODERATION_TERMS, REPORT_REASONS, isBlockedBetween, matchOf, photoUrl, requireUser, route } from '../core';
import { body, fail, json, randomToken, warsawDate } from '../lib';
import { sendPush } from '../matching';
import { type Ctx, type D1Database } from '../types';
import { notify } from '../webpush';
import { MEDIA_TYPES, feedbackPhotoUrl } from './feedback';

// ---------------------------------------------------------------------------
// Iskry i czat
// ---------------------------------------------------------------------------

route('GET', '/api/iskry', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  // Rozmowa schowana z listy po „Zakończ z szacunkiem” znika tylko u osoby, która ją schowała.
  const { results } = await db.prepare("SELECT * FROM matches WHERE ((user_a = ? AND hidden_a = 0) OR (user_b = ? AND hidden_b = 0)) AND status <> 'closed' ORDER BY created_at DESC").bind(uid, uid)
    .all<{ id: string; user_a: string; user_b: string; status: string; created_at: string; found_request_by: string | null; found_app: string | null; found_confirmed_at: string | null; read_a: number | null; read_b: number | null; ended_by: string | null; ended_at: string | null }>();
  const out = [];
  for (const m of results) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    const p = await db.prepare('SELECT display_name, photo_key, verified FROM profiles WHERE id = ?').bind(other).first<{ display_name: string | null; photo_key: string | null; verified: number | null }>();
    const score = await db.prepare('SELECT score FROM suggestions WHERE user_id = ? AND candidate_id = ?').bind(uid, other).first<{ score: number }>();
    out.push({ unread: await unreadIn(db, m, uid), quiet: m.ended_at ? null : await quietOf(ctx, m, uid), date: await datePlanOf(ctx, uid, m.id),
      ended: m.ended_at ? { byMe: m.ended_by === uid, at: m.ended_at } : null,
      matchId: m.id, otherId: other, name: p?.display_name ?? '—', photoUrl: await photoUrl(ctx, other, p?.photo_key ?? null), verified: !!p?.verified,
      // Pary sprzed rezygnacji z zasad rozmowy (status rules_pending) też są już otwarte.
      status: 'active', score: score?.score ?? null, foundRequestBy: m.found_request_by,
      foundApp: m.found_app ?? null, foundConfirmed: !!m.found_confirmed_at,
    });
  }
  return json(out);
});

/** Cicha rozmowa (8.12.2026): po tylu dniach bez wiadomości lista Czatów i rozmowa podpowiadają, a telefon raz przypomina. */
export const QUIET_DAYS = 2;
/** Dłuższej ciszy już nie przypominamy – para najwyraźniej skończyła rozmowę. */
export const QUIET_MAX_DAYS = 14;
/** „Idę na randkę”: tyle godzin po umówionej godzinie Nexo pyta „Wszystko OK?”. */
export const DATE_CHECK_HOURS = 3;

/** 'waiting' – druga osoba napisała ostatnia i czeka; 'silent' – nikt jeszcze nie napisał. Oba po QUIET_DAYS ciszy. */
export async function quietOf(ctx: Ctx, m: { id: string; created_at: string }, uid: string): Promise<'waiting' | 'silent' | null> {
  const last = await ctx.env.DB.prepare('SELECT sender_id, created_at FROM messages WHERE match_id = ? AND hidden = 0 ORDER BY id DESC LIMIT 1').bind(m.id).first<{ sender_id: string; created_at: string }>();
  const age = ctx.now.getTime() - Date.parse(last?.created_at ?? m.created_at);
  if (age < QUIET_DAYS * 864e5) return null;
  if (!last) return 'silent';
  return last.sender_id !== uid ? 'waiting' : null;
}

/** Ostatni plan „Idę na randkę” bez odpowiedzi na „Wszystko OK?” (do 7 dni po spotkaniu). ask = już pora zapytać. */
export async function datePlanOf(ctx: Ctx, uid: string, matchId: string) {
  const r = await ctx.env.DB.prepare('SELECT id, place, at FROM date_plans WHERE user_id = ? AND match_id = ? AND answer IS NULL ORDER BY id DESC LIMIT 1').bind(uid, matchId).first<{ id: number; place: string; at: string }>();
  if (!r) return null;
  const since = ctx.now.getTime() - Date.parse(r.at);
  if (since > 7 * 864e5) return null;
  return { id: String(r.id), place: r.place, at: r.at, ask: since >= DATE_CHECK_HOURS * 36e5 };
}

/**
 * Nieprzeczytane w rozmowie: wiadomości drugiej osoby po ostatnio przeczytanej. Nowa para, której jeszcze
 * nie otwarto i w której nikt nie napisał, liczy się jako 1 (tak jak dawna kropka przy „Czaty”).
 */
export async function unreadIn(db: D1Database, m: { id: string; user_a: string; read_a: number | null; read_b: number | null }, uid: string): Promise<number> {
  const read = m.user_a === uid ? m.read_a : m.read_b;
  const row = await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE match_id = ? AND sender_id <> ? AND hidden = 0 AND id > ?')
    .bind(m.id, uid, read ?? 0).first<{ n: number }>();
  const n = row?.n ?? 0;
  if (n > 0 || read !== null) return n;
  return (await db.prepare('SELECT 1 FROM messages WHERE match_id = ? AND hidden = 0 LIMIT 1').bind(m.id).first()) ? 0 : 1;
}

route('POST', '/api/przeczytane', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const col = m.user_a === uid ? 'read_a' : 'read_b';
  await db.prepare(`UPDATE matches SET ${col} = (SELECT COALESCE(MAX(id), 0) FROM messages WHERE match_id = ?) WHERE id = ?`).bind(m.id, m.id).run();
  return json({ ok: true });
});

/** „pisze…” (10.12.2026): aplikacja zgłasza pisanie najwyżej co kilka sekund, druga strona widzi je przez TYPING_MS. */
export const TYPING_MS = 6000;
route('POST', '/api/pisze', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, (await body<{ matchId?: string }>(ctx.request)).matchId);
  await ctx.env.DB.prepare(`UPDATE matches SET ${m.user_a === uid ? 'typing_a' : 'typing_b'} = ? WHERE id = ?`).bind(ctx.now.toISOString(), m.id).run();
  return json({ ok: true });
});
/**
 * Wyspa na żywo (10.12.2026): co się teraz dzieje – ktoś pisze (w dowolnej rozmowie), najbliższa randka z „Idę na randkę”
 * (do 7 dni przed, potem pytanie „Jak poszło?”) i ile osób czeka w Oczekujących. Aplikacja odpytuje co kilka sekund.
 */
route('GET', '/api/na-zywo', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const since = new Date(ctx.now.getTime() - TYPING_MS).toISOString();
  const typing = await db.prepare(
    `SELECT m.id AS match_id, p.display_name FROM matches m JOIN profiles p ON p.id = CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END
     WHERE (m.user_a = ? OR m.user_b = ?) AND m.status <> 'closed' AND m.ended_at IS NULL
       AND CASE WHEN m.user_a = ? THEN m.typing_b ELSE m.typing_a END >= ? LIMIT 1`,
  ).bind(uid, uid, uid, uid, since).first<{ match_id: string; display_name: string | null }>();
  const plan = await db.prepare(
    `SELECT d.match_id, d.place, d.at, p.display_name FROM date_plans d JOIN matches m ON m.id = d.match_id
       JOIN profiles p ON p.id = CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END
     WHERE d.user_id = ? AND d.answer IS NULL AND d.at <= ? AND d.at >= ? ORDER BY d.at LIMIT 1`,
  ).bind(uid, uid, new Date(ctx.now.getTime() + 7 * 864e5).toISOString(), new Date(ctx.now.getTime() - 7 * 864e5).toISOString())
    .first<{ match_id: string; place: string; at: string; display_name: string | null }>();
  const pending = (await db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND kind = 'daily' AND status = 'pending'").bind(uid).first<{ n: number }>())?.n ?? 0;
  return json({
    typing: typing ? { matchId: typing.match_id, name: typing.display_name ?? '—' } : null,
    date: plan ? { matchId: plan.match_id, name: plan.display_name ?? '—', place: plan.place, at: plan.at, ask: ctx.now.getTime() - Date.parse(plan.at) >= DATE_CHECK_HOURS * 36e5 } : null,
    pending,
  });
});

/** Stan rozmowy: do której wiadomości druga osoba przeczytała (dla „Przeczytane”) i czy właśnie pisze. */
route('GET', '/api/rozmowa-stan', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  const r = await ctx.env.DB.prepare('SELECT read_a, read_b, typing_a, typing_b FROM matches WHERE id = ?').bind(m.id).first<{ read_a: number | null; read_b: number | null; typing_a: string | null; typing_b: string | null }>();
  const mineA = m.user_a === uid;
  const read = mineA ? r?.read_b : r?.read_a;
  const typing = mineA ? r?.typing_b : r?.typing_a;
  return json({ readUpTo: read ? String(read) : null, typing: !!typing && ctx.now.getTime() - Date.parse(typing) < TYPING_MS });
});

route('GET', '/api/wiadomosci', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  const after = Number(ctx.url.searchParams.get('po') ?? 0) || 0;
  const db = ctx.env.DB;
  const { results } = await db.prepare('SELECT id, match_id, sender_id, body, kind, audio_key, audio_ms, warn, created_at FROM messages WHERE match_id = ? AND id > ? AND hidden = 0 ORDER BY id LIMIT 500')
    .bind(m.id, after).all<{ id: number; match_id: string; sender_id: string; body: string; kind: string | null; audio_key: string | null; audio_ms: number | null; warn: string | null; created_at: string }>();
  // Reakcje (8.12.2026): ile osób dało dane emoji i czy ja (rozmowa ma 2 osoby, więc najwyżej 2 na wiadomość).
  const { results: rx } = await db.prepare('SELECT r.message_id, r.user_id, r.emoji FROM message_reactions r JOIN messages x ON x.id = r.message_id WHERE x.match_id = ? AND x.id > ? ORDER BY r.created_at')
    .bind(m.id, after).all<{ message_id: number; user_id: string; emoji: string }>();
  const reactions = new Map<number, { emoji: string; count: number; mine: boolean }[]>();
  for (const r of rx) {
    const list = reactions.get(r.message_id) ?? [];
    const hit = list.find((x) => x.emoji === r.emoji);
    if (hit) { hit.count += 1; hit.mine ||= r.user_id === uid; } else list.push({ emoji: r.emoji, count: 1, mine: r.user_id === uid });
    reactions.set(r.message_id, list);
  }
  // Stała kolejność, jak na pasku reakcji w aplikacji.
  for (const list of reactions.values()) list.sort((x, y) => REACTIONS.indexOf(x.emoji) - REACTIONS.indexOf(y.emoji));
  const out = [];
  for (const r of results) {
    out.push({
      id: String(r.id), matchId: r.match_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at,
      kind: r.kind === 'voice' ? 'voice' : r.kind === 'goodbye' ? 'goodbye' : 'text',
      ...(r.audio_key ? { audioUrl: await feedbackPhotoUrl(ctx, r.audio_key), audioMs: r.audio_ms ?? 0 } : {}),
      // Ostrzeżenie widzi tylko odbiorca.
      warn: r.sender_id !== uid ? r.warn ?? null : null,
      reactions: reactions.get(r.id) ?? [],
    });
  }
  return json(out);
});

/** Reakcje na wiadomości (8.12.2026). Jedna na osobę – to samo emoji drugi raz albo null ją zdejmuje. */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
route('POST', '/api/reakcja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; messageId?: string; emoji?: string | null }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const id = Number(b.messageId);
  if (!(await db.prepare('SELECT 1 FROM messages WHERE id = ? AND match_id = ? AND hidden = 0').bind(id, m.id).first())) fail('NEXO_NOT_FOUND', 404);
  const emoji = b.emoji == null ? null : String(b.emoji);
  if (emoji !== null && !REACTIONS.includes(emoji)) fail('NEXO_INVALID_MESSAGE');
  const cur = await db.prepare('SELECT emoji FROM message_reactions WHERE message_id = ? AND user_id = ?').bind(id, uid).first<{ emoji: string }>();
  if (emoji === null || cur?.emoji === emoji) await db.prepare('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?').bind(id, uid).run();
  else await db.prepare('INSERT INTO message_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = excluded.emoji, created_at = excluded.created_at')
    .bind(id, uid, emoji, ctx.now.toISOString()).run();
  return json({ ok: true });
});

/** Wiadomość głosowa (8.12.2026): nagranie z przeglądarki (WebM/Ogg/MP4), do 2 MB i 2 minut; plik w R2 `a/<para>/…`. */
export const VOICE_MAX_BYTES = 2 * 1024 * 1024;
export const VOICE_MAX_MS = 120_000;
export function audioKind(b: Uint8Array): string | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'weba';
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) === 'OggS') return 'ogg';
  if (String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') return 'm4a';
  return null;
}
route('POST', '/api/wiadomosci/glos', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  if (!(await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND status = 'active'").bind(uid).first())) fail('NEXO_ACCOUNT_NOT_ACTIVE');
  if (await isBlockedBetween(db, m.user_a, m.user_b)) fail('NEXO_BLOCKED');
  const ms = Math.round(Number(ctx.url.searchParams.get('ms')));
  const data = await ctx.request.arrayBuffer();
  const ext = data.byteLength >= 100 ? audioKind(new Uint8Array(data, 0, 12)) : null;
  if (!ext || data.byteLength > VOICE_MAX_BYTES || !(ms > 300 && ms <= VOICE_MAX_MS + 2000)) fail('NEXO_INVALID_VOICE');
  const key = `a/${m.id}/${randomToken().slice(0, 16)}.${ext}`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: MEDIA_TYPES[ext!] } });
  await db.prepare("INSERT INTO messages (match_id, sender_id, body, hidden, kind, audio_key, audio_ms, created_at) VALUES (?, ?, '', 0, 'voice', ?, ?, ?)")
    .bind(m.id, uid, key, Math.min(ms, VOICE_MAX_MS), ctx.now.toISOString()).run();
  const other = m.user_a === uid ? m.user_b : m.user_a;
  ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Nowa wiadomość głosowa.', { screen: 'spark', matchId: m.id }));
  return json({ ok: true });
});

/** Pytanie dnia (8.12.2026): odpowiedź drugiej osoby tylko dla kogoś, kto już odpowiedział. */
export async function pairQuestionFor(ctx: Ctx, m: { id: string }, uid: string) {
  const day = warsawDate(ctx.now);
  const index = pairQuestionIndex(m.id, day);
  const { results } = await ctx.env.DB.prepare('SELECT user_id, answer FROM pair_answers WHERE match_id = ? AND day = ?').bind(m.id, day).all<{ user_id: string; answer: number }>();
  const mine = results.find((r) => r.user_id === uid)?.answer ?? null;
  const theirs = results.find((r) => r.user_id !== uid);
  return { day, index, mine, theirs: mine !== null ? theirs?.answer ?? null : null, theyAnswered: !!theirs };
}
route('GET', '/api/pytanie-dnia', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, ctx.url.searchParams.get('match'));
  return json(await pairQuestionFor(ctx, m, uid));
});
route('POST', '/api/pytanie-dnia', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; answer?: number }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  if (m.status === 'closed') fail('NEXO_CHAT_CLOSED');
  const day = warsawDate(ctx.now);
  const index = pairQuestionIndex(m.id, day);
  const answer = Number(b.answer);
  if (!Number.isInteger(answer) || answer < 0 || answer >= PAIR_QUESTIONS[index].options.length) fail('NEXO_INVALID_MESSAGE');
  // Odpowiedzi się nie zmienia – inaczej można by podejrzeć i dopasować się do drugiej osoby.
  const res = await db.prepare('INSERT INTO pair_answers (match_id, day, user_id, question, answer, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(m.id, day, uid, index, answer, ctx.now.toISOString()).run();
  const out = await pairQuestionFor(ctx, m, uid);
  if (res.meta?.changes && !out.theyAnswered) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Pytanie dnia czeka na Twoją odpowiedź.', { screen: 'spark', matchId: m.id }));
  }
  return json(out);
});

/**
 * „Idę na randkę” (8.12.2026): miejsce i godzina spotkania (aplikacja daje to też do wysłania znajomej osobie),
 * DATE_CHECK_HOURS później Nexo pyta „Wszystko OK?”. Plan widzi tylko osoba, która go zapisała.
 */
route('POST', '/api/randka', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; place?: string; at?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const place = String(b.place ?? '').trim().slice(0, 200);
  const at = Date.parse(String(b.at ?? ''));
  if (!place || !Number.isFinite(at) || at < ctx.now.getTime() - 36e5 || at > ctx.now.getTime() + 60 * 864e5) fail('NEXO_INVALID_DATE_PLAN');
  await db.batch([
    db.prepare('DELETE FROM date_plans WHERE user_id = ? AND match_id = ? AND answer IS NULL').bind(uid, m.id),
    db.prepare('INSERT INTO date_plans (user_id, match_id, place, at, created_at) VALUES (?, ?, ?, ?, ?)').bind(uid, m.id, place, new Date(at).toISOString(), ctx.now.toISOString()),
  ]);
  return json(await datePlanOf(ctx, uid, m.id));
});
route('POST', '/api/randka/odpowiedz', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ id?: string; ok?: boolean; cancel?: boolean }>(ctx.request);
  const plan = await db.prepare('SELECT id, match_id FROM date_plans WHERE id = ? AND user_id = ? AND answer IS NULL').bind(Number(b.id), uid).first<{ id: number; match_id: string }>();
  if (!plan) fail('NEXO_NOT_FOUND', 404);
  const answer = b.cancel ? 'odwolana' : b.ok ? 'ok' : 'pomoc';
  await db.prepare('UPDATE date_plans SET answer = ?, answered_at = ? WHERE id = ?').bind(answer, ctx.now.toISOString(), plan!.id).run();
  if (answer === 'pomoc') {
    ctx.waitUntil(notify(ctx, 'admin', { title: 'Po randce: prośba o pomoc', body: 'Ktoś po spotkaniu odpowiedział, że nie wszystko jest OK. Sprawdź zgłoszenia.', url: '/admin' }).catch(() => undefined));
  }
  return json({ ok: true });
});

route('POST', '/api/wiadomosci', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; body?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const text = String(b.body ?? '').trim();
  if (text.length < 1 || text.length > 2000) fail('NEXO_INVALID_MESSAGE');
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  if (!(await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND status = 'active'").bind(uid).first())) fail('NEXO_ACCOUNT_NOT_ACTIVE');
  if (await isBlockedBetween(db, m.user_a, m.user_b)) fail('NEXO_BLOCKED');
  const abuse = detectAbuse(text, MODERATION_TERMS);
  const res = await db.prepare('INSERT INTO messages (match_id, sender_id, body, hidden, warn, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(m.id, uid, text, abuse.flagged ? 1 : 0, scamWarning(text), ctx.now.toISOString()).run();
  // Wysłana wiadomość kończy „pisze…”.
  await db.prepare(`UPDATE matches SET ${m.user_a === uid ? 'typing_a' : 'typing_b'} = NULL WHERE id = ?`).bind(m.id).run();
  if (abuse.flagged) {
    // Zero tolerancji: wiadomość jest ukryta, konto zawieszone do decyzji moderatora.
    await db.batch([
      db.prepare("UPDATE profiles SET status = 'suspended' WHERE id = ? AND status <> 'banned'").bind(uid),
      db.prepare("INSERT INTO moderation_queue (user_id, source, message_id, matched_terms, created_at) VALUES (?, 'auto', ?, ?, ?)").bind(uid, res.meta?.last_row_id ?? null, JSON.stringify(abuse.matched), ctx.now.toISOString()),
    ]);
  } else {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Nowa wiadomość.', { screen: 'spark', matchId: m.id }));
  }
  return json({ ok: true });
});

// „Zakończ z szacunkiem” (10.12.2026): życzliwe pożegnanie (gotowe albo własne) i rozmowa zamknięta u obu osób.
// Para widzi pożegnanie, ale nie może już pisać; każda strona może potem schować rozmowę z listy.
route('POST', '/api/zakoncz-rozmowe', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; preset?: number; text?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  if (m.status === 'closed' || m.ended_at) fail('NEXO_CHAT_CLOSED');
  const own = String(b.text ?? '').trim();
  const text = own || GOODBYES[Number(b.preset)] || fail('NEXO_INVALID_MESSAGE');
  if (text.length > GOODBYE_LEN || detectAbuse(text, MODERATION_TERMS).flagged) fail('NEXO_INVALID_MESSAGE');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare("INSERT INTO messages (match_id, sender_id, body, kind, hidden, created_at) VALUES (?, ?, ?, 'goodbye', 0, ?)").bind(m.id, uid, text, t),
    db.prepare(`UPDATE matches SET ended_by = ?, ended_at = ?, ${m.user_a === uid ? 'typing_a' : 'typing_b'} = NULL WHERE id = ?`).bind(uid, t, m.id),
  ]);
  const other = m.user_a === uid ? m.user_b : m.user_a;
  ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Ktoś zakończył z Tobą rozmowę – z szacunkiem, kilkoma miłymi słowami.', { screen: 'spark', matchId: m.id }));
  return json({ ok: true });
});
route('POST', '/api/schowaj-rozmowe', async (ctx) => {
  const uid = await requireUser(ctx);
  const m = await matchOf(ctx, uid, (await body<{ matchId?: string }>(ctx.request)).matchId);
  if (!m.ended_at) fail('NEXO_INVALID_ACTION');
  await ctx.env.DB.prepare(`UPDATE matches SET ${m.user_a === uid ? 'hidden_a' : 'hidden_b'} = 1 WHERE id = ?`).bind(m.id).run();
  return json({ ok: true });
});

/**
 * „Nie znika bez słowa” (10.12.2026): co najmniej 2 rozmowy, w których ktoś pisał, i żadnej, w której druga osoba
 * czeka dłużej niż GHOST_DAYS bez odpowiedzi ani zakończenia.
 */
export async function respectfulOf(db: D1Database, id: string, now: Date): Promise<boolean> {
  const talked = (await db.prepare('SELECT COUNT(DISTINCT match_id) AS n FROM messages WHERE sender_id = ? AND hidden = 0').bind(id).first<{ n: number }>())?.n ?? 0;
  if (talked < 2) return false;
  const since = new Date(now.getTime() - GHOST_DAYS * 864e5).toISOString();
  const ghosted = await db.prepare(
    `SELECT 1 FROM matches m WHERE (m.user_a = ? OR m.user_b = ?) AND m.status <> 'closed' AND m.ended_at IS NULL
       AND (SELECT x.sender_id FROM messages x WHERE x.match_id = m.id AND x.hidden = 0 ORDER BY x.id DESC LIMIT 1) <> ?
       AND (SELECT x.created_at FROM messages x WHERE x.match_id = m.id AND x.hidden = 0 ORDER BY x.id DESC LIMIT 1) < ? LIMIT 1`,
  ).bind(id, id, id, since).first();
  return !ghosted;
}

route('POST', '/api/zglos', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string; matchId?: string | null; reason?: string; details?: string }>(ctx.request);
  const target = String(b.userId ?? '');
  if (!target || target === uid || !REPORT_REASONS.includes(String(b.reason))) fail('NEXO_INVALID_REPORT');
  const knows = await db.prepare('SELECT 1 FROM suggestions WHERE (user_id = ? AND candidate_id = ?) OR (user_id = ? AND candidate_id = ?)').bind(uid, target, target, uid).first()
    || await db.prepare('SELECT 1 FROM matches WHERE user_a = ? AND user_b = ?').bind(uid < target ? uid : target, uid < target ? target : uid).first();
  if (!knows) fail('NEXO_INVALID_REPORT');
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > ?').bind(uid, new Date(ctx.now.getTime() - 864e5).toISOString()).first<{ n: number }>();
  const flags = await db.prepare('SELECT false_reports AS n FROM profile_private WHERE user_id = ?').bind(uid).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 5 || (flags?.n ?? 0) >= 3) fail('NEXO_REPORT_LIMIT');
  const t = ctx.now.toISOString();
  const res = await db.prepare('INSERT INTO reports (reporter_id, reported_id, match_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(uid, target, b.matchId ?? null, b.reason, String(b.details ?? '').trim().slice(0, 1000) || null, t).run();
  const [a, bb] = uid < target ? [uid, target] : [target, uid];
  await db.batch([
    db.prepare("UPDATE profiles SET status = 'suspended' WHERE id = ? AND status <> 'banned'").bind(target),
    db.prepare("INSERT INTO moderation_queue (user_id, source, report_id, created_at) VALUES (?, 'report', ?, ?)").bind(target, res.meta?.last_row_id ?? null, t),
    db.prepare('INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, target, t),
    db.prepare("UPDATE matches SET status = 'closed' WHERE user_a = ? AND user_b = ?").bind(a, bb),
  ]);
  // 12.12.2026: zgłoszenie z profilu (bez rozmowy) też działa; „osoba niepełnoletnia” – osobne powiadomienie i góra listy w panelu
  const minor = b.reason === 'osoba_niepelnoletnia';
  ctx.waitUntil(notify(ctx, 'admin', minor
    ? { title: 'Pilne: osoba niepełnoletnia?', body: 'Ktoś zgłosił konto, które może należeć do osoby poniżej 18 lat – konto wstrzymane, sprawdź je najpierw.', url: '/admin' }
    : { title: 'Zgłoszona osoba', body: 'Ktoś zgłosił osobę w aplikacji – konto wstrzymane do decyzji.', url: '/admin' }).catch(() => undefined));
  return json({ ok: true });
});

route('POST', '/api/blokuj', async (ctx) => {
  const uid = await requireUser(ctx);
  const target = String((await body<{ userId?: string }>(ctx.request)).userId ?? '');
  if (!target || target === uid) fail('NEXO_INVALID_REPORT');
  const [a, b] = uid < target ? [uid, target] : [target, uid];
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, target, ctx.now.toISOString()),
    ctx.env.DB.prepare("UPDATE matches SET status = 'closed' WHERE user_a = ? AND user_b = ?").bind(a, b),
  ]);
  return json({ ok: true });
});

export const FOUND_APPS = ['instagram', 'messenger', 'inna'];

// „Znaleźliśmy się”: jedna osoba proponuje przejście na inną aplikację (Instagram, Messenger…), druga potwierdza.
// Konta zostają – kontaktami para wymienia się sama w czacie.
route('POST', '/api/znalezlismy', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ matchId?: string; action?: string; app?: string }>(ctx.request);
  const m = await matchOf(ctx, uid, b.matchId);
  const other = m.user_a === uid ? m.user_b : m.user_a;
  if (b.action === 'propose') {
    const app = FOUND_APPS.includes(String(b.app)) ? String(b.app) : fail('NEXO_INVALID_ACTION');
    const r = await db.prepare("UPDATE matches SET found_request_by = ?, found_app = ? WHERE id = ? AND status <> 'closed' AND found_request_by IS NULL AND found_confirmed_at IS NULL")
      .bind(uid, app, m.id).run();
    if (r.meta?.changes) ctx.waitUntil(sendPush(ctx, [other], 'Nexo', 'Ktoś proponuje przejście na inną aplikację. Potwierdź w rozmowie.', { screen: 'spark', matchId: m.id }));
  } else if (b.action === 'cancel') {
    await db.prepare('UPDATE matches SET found_request_by = NULL, found_app = NULL, found_confirmed_at = NULL WHERE id = ?').bind(m.id).run();
  } else if (b.action === 'confirm') {
    if (m.status === 'closed' || m.found_request_by !== other) fail('NEXO_NOT_REQUESTED', 409);
    await db.prepare('UPDATE matches SET found_confirmed_at = ? WHERE id = ?').bind(ctx.now.toISOString(), m.id).run();
  } else fail('NEXO_INVALID_ACTION');
  return json({ ok: true });
});
