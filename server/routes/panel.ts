import { allPhotoKeys, photoUrl, registrationOpen, route, setSetting, setting, siteOffline } from '../core';
import { ageOn, body, clientIp, equal, fail, hashPassword, json, newAccessCode, newTempPassword, parseJson, recordAttempt, tooMany, warsawDate, warsawDayStartIso } from '../lib';
import { graceOn } from '../matching';
import { type Ctx } from '../types';
import { notify } from '../webpush';
import { feedbackPhotoUrl } from './feedback';
import { savePhotoKeys } from './account';
import { dropGroupPhotos, dropPrivatePhotos, groupMessageInput, groupMessages, photoNote, privateMessages, saveGroupPhoto, sendPrivate } from './testers';

// ---------------------------------------------------------------------------
// Panel moderatora (/admin) – hasło ADMIN_KEY w nagłówku X-Admin-Key, jak panel fotografa.
// 5 błędnych haseł z jednego adresu = 15 minut blokady.
// ---------------------------------------------------------------------------

export async function requireAdmin(ctx: Ctx) {
  if (!ctx.env.ADMIN_KEY) fail('NEXO_PANEL_OFF', 503);
  const ip = clientIp(ctx.request);
  if (await tooMany(ctx.env.DB, ip, 'panel', 5, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  if (!(await equal(ctx.request.headers.get('X-Admin-Key') ?? '', ctx.env.ADMIN_KEY!))) {
    await recordAttempt(ctx.env.DB, ip, 'panel', ctx.now);
    fail('NEXO_ADMIN_PASSWORD', 401);
  }
}

route('GET', '/api/panel/sprawdz', async (ctx) => {
  await requireAdmin(ctx);
  return json({ ok: true });
});

route('GET', '/api/panel/moderacja', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(
    `SELECT q.*, p.display_name AS user_name, p.status AS user_status, r.reason, r.details, rp.display_name AS reporter_name, m.body AS message
     FROM moderation_queue q LEFT JOIN profiles p ON p.id = q.user_id LEFT JOIN reports r ON r.id = q.report_id
     LEFT JOIN profiles rp ON rp.id = r.reporter_id LEFT JOIN messages m ON m.id = q.message_id
     ORDER BY (q.status = 'open') DESC, (q.status = 'open' AND r.reason = 'osoba_niepelnoletnia') DESC, q.created_at DESC LIMIT 300`,
  ).all<Record<string, string | number | null>>();
  return json(results.map((r) => ({
    id: r.id, source: r.source, status: r.status, createdAt: r.created_at, reviewedAt: r.reviewed_at, notes: r.notes,
    userId: r.user_id, userName: r.user_name, userStatus: r.user_status, reason: r.reason, details: r.details, reporterName: r.reporter_name,
    matchedTerms: parseJson(r.matched_terms as string | null, null), message: r.message,
  })));
});

route('POST', '/api/panel/moderacja', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const b = await body<{ id?: number; decision?: string; notes?: string; flagReporter?: boolean }>(ctx.request);
  if (b.decision !== 'cleared' && b.decision !== 'banned') fail('NEXO_INVALID_DECISION');
  const item = await db.prepare("SELECT * FROM moderation_queue WHERE id = ? AND status = 'open'").bind(Number(b.id)).first<{ id: number; user_id: string; report_id: number | null }>();
  if (!item) fail('NEXO_QUEUE_ITEM_NOT_OPEN');
  await db.prepare('UPDATE moderation_queue SET status = ?, reviewed_at = ?, notes = ? WHERE id = ?').bind(b.decision, ctx.now.toISOString(), String(b.notes ?? '').trim() || null, item!.id).run();
  if (b.decision === 'banned') {
    await db.prepare("UPDATE profiles SET status = 'banned' WHERE id = ?").bind(item!.user_id).run();
  } else if (!(await db.prepare("SELECT 1 FROM moderation_queue WHERE user_id = ? AND status = 'open'").bind(item!.user_id).first())) {
    await db.prepare("UPDATE profiles SET status = 'active' WHERE id = ? AND status = 'suspended'").bind(item!.user_id).run();
  }
  if (b.decision === 'cleared' && b.flagReporter && item!.report_id) {
    await db.prepare('UPDATE profile_private SET false_reports = false_reports + 1 WHERE user_id = (SELECT reporter_id FROM reports WHERE id = ?)').bind(item!.report_id).run();
  }
  return json({ ok: true });
});

route('GET', '/api/panel/problemy', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT f.*, t.name AS tester_name FROM feedback f LEFT JOIN testers t ON t.id = f.tester_id ORDER BY f.created_at DESC LIMIT 500').all<Record<string, string | number | null>>();
  const out = [];
  for (const r of results) {
    const keys = parseJson<string[]>(r.photos as string | null, []);
    out.push({
      id: r.id, kind: r.kind, message: r.message, contactEmail: r.contact_email, platform: r.platform, appVersion: r.app_version,
      fromUser: !!r.user_id, testerName: r.tester_name ?? null, status: r.status, notes: r.admin_notes, createdAt: r.created_at,
      photos: await Promise.all(keys.map((k) => feedbackPhotoUrl(ctx, k))),
    });
  }
  return json(out);
});
route('POST', '/api/panel/problemy', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; status?: string; notes?: string }>(ctx.request);
  if (!['nowe', 'w_toku', 'zamkniete'].includes(String(b.status))) fail('NEXO_INVALID_STATUS');
  const r = await ctx.env.DB.prepare('UPDATE feedback SET status = ?, admin_notes = ? WHERE id = ?').bind(b.status, String(b.notes ?? '').trim().slice(0, 2000) || null, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND');
  return json({ ok: true });
});

route('GET', '/api/panel/testerzy', async (ctx) => {
  await requireAdmin(ctx);
  // 5.12.2026: do „Zarządzania testerami” – ostatnia aktywność (strona /testy albo aplikacja), konto, liczba wiadomości i zgłoszeń
  const { results } = await ctx.env.DB.prepare(`SELECT t.id, t.name, t.platform, t.device, t.city, t.motivation, t.status, t.admin_notes, t.created_at, t.muted,
       t.last_active_at, t.password_hash IS NOT NULL AS has_password,
       (SELECT p.display_name FROM profiles p WHERE p.tester_id = t.id ORDER BY p.created_at LIMIT 1) AS account_name,
       (SELECT p.id FROM profiles p WHERE p.tester_id = t.id ORDER BY p.created_at LIMIT 1) AS account_id,
       (SELECT MAX(p.last_active_at) FROM profiles p WHERE p.tester_id = t.id) AS account_active,
       (SELECT COUNT(*) FROM profiles p WHERE p.tester_id = t.id) AS accounts,
       (SELECT COUNT(*) FROM access_codes c WHERE c.tester_id = t.id AND c.used_at IS NOT NULL) AS joined,
       (SELECT COUNT(*) FROM group_messages g WHERE g.tester_id = t.id) AS chat_messages,
       (SELECT COUNT(*) FROM feedback f WHERE f.tester_id = t.id) AS reports,
       (SELECT COUNT(*) FROM private_messages pm WHERE pm.tester_id = t.id AND pm.sender = 'tester' AND pm.id > t.private_admin_read) AS private_unread
     FROM testers t ORDER BY t.created_at DESC LIMIT 2000`).all<Record<string, string | number | null>>();
  const later = (a: string | number | null, b: string | number | null) => (a && b ? (String(a) > String(b) ? a : b) : a ?? b ?? null);
  return json(results.map((r) => ({
    id: r.id, name: r.name, platform: r.platform, device: r.device, city: r.city, motivation: r.motivation,
    status: r.status, notes: r.admin_notes, createdAt: r.created_at,
    joined: Number(r.accounts) > 0 || Number(r.joined) > 0, accountName: r.account_name ?? null, accountId: r.account_id ?? null, muted: !!r.muted,
    lastActive: later(r.last_active_at, r.account_active), lastActiveTesty: r.last_active_at ?? null, lastActiveApp: r.account_active ?? null,
    hasPassword: !!r.has_password, chatMessages: Number(r.chat_messages), reports: Number(r.reports), privateUnread: Number(r.private_unread ?? 0),
  })));
});
route('POST', '/api/panel/testerzy', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; status?: string; notes?: string }>(ctx.request);
  if (!['nowy', 'zaproszony', 'aktywny', 'odrzucony'].includes(String(b.status))) fail('NEXO_INVALID_STATUS');
  const r = await ctx.env.DB.prepare('UPDATE testers SET status = ?, admin_notes = ? WHERE id = ?').bind(b.status, String(b.notes ?? '').trim().slice(0, 2000) || null, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND');
  return json({ ok: true });
});

// Profile na Nexo (5.12.2026): podgląd wszystkich kont w panelu – zdjęcie, imię, wiek, miasto, opis, zainteresowania,
// stan konta, kiedy ostatnio aktywne i liczby (decyzje, dopasowania, wiadomości, zgłoszenia). Bez płci i tego,
// kogo ktoś szuka (zaszyfrowane dane szczególne, RODO art. 9 – panel ich nie odszyfrowuje).
route('GET', '/api/panel/profile', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT p.id, p.display_name, p.bio, p.city, p.photo_key, p.status, p.onboarding_step, p.verified,
       p.created_at, p.last_seen, p.last_active_at, p.joined_via, p.lang, t.name AS tester_name, pp.birthdate, q.tags,
       (SELECT COUNT(*) FROM decisions d WHERE d.actor_id = p.id AND d.decision = 'approve') AS yes_count,
       (SELECT COUNT(*) FROM decisions d WHERE d.actor_id = p.id AND d.decision <> 'approve') AS no_count,
       (SELECT COUNT(*) FROM matches m WHERE m.user_a = p.id OR m.user_b = p.id) AS matches,
       (SELECT COUNT(*) FROM messages ms WHERE ms.sender_id = p.id) AS messages,
       (SELECT COUNT(*) FROM reports r WHERE r.reported_id = p.id) AS reported
     FROM profiles p LEFT JOIN testers t ON t.id = p.tester_id LEFT JOIN profile_private pp ON pp.user_id = p.id
     LEFT JOIN quiz_responses q ON q.user_id = p.id
     ORDER BY COALESCE(p.last_active_at, p.created_at) DESC LIMIT 1000`).all<Record<string, string | number | null>>();
  const out = [];
  for (const r of results) {
    out.push({
      id: r.id, name: r.display_name ?? null, bio: r.bio ?? null, city: r.city ?? null, age: r.birthdate ? ageOn(String(r.birthdate), ctx.now) : null,
      photoUrl: await photoUrl(ctx, String(r.id), (r.photo_key as string | null) ?? null), status: r.status, step: r.onboarding_step, verified: !!r.verified,
      createdAt: r.created_at, lastActive: r.last_active_at ?? r.last_seen ?? null, joinedVia: r.joined_via ?? null, testerName: r.tester_name ?? null,
      lang: r.lang ?? 'pl', tags: parseJson<string[]>(r.tags as string | null, []),
      yes: Number(r.yes_count), no: Number(r.no_count), matches: Number(r.matches), messages: Number(r.messages), reported: Number(r.reported),
    });
  }
  return json(out);
});

// Usunięcie osoby z zapisu do testów (3.12.2026): zapis, przepustki, wiadomości na czatach. Konto w aplikacji zostaje
// (tylko traci powiązanie z zapisem), zgłoszenia błędów zostają bez imienia.
route('POST', '/api/panel/testerzy/usun', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  if (!(await db.prepare('SELECT 1 FROM testers WHERE id = ?').bind(id).first())) fail('NEXO_NOT_FOUND', 404);
  await dropGroupPhotos(ctx, 'tester_id = ?', id);
  await dropPrivatePhotos(ctx, 'tester_id = ?', id);
  await db.batch([
    db.prepare('DELETE FROM group_messages WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM private_messages WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM tester_sessions WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM web_push WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE profiles SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE feedback SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('UPDATE access_codes SET tester_id = NULL WHERE tester_id = ?').bind(id),
    db.prepare('DELETE FROM testers WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
});

// Usunięcie WSZYSTKICH kont (np. po testach przed startem). Zostają zapisy testerów i zgłoszenia problemów.
export const WIPE_CONFIRM = 'USUŃ WSZYSTKIE KONTA';
route('POST', '/api/panel/usun-wszystkie-konta', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  if ((await body<{ confirm?: string }>(ctx.request)).confirm !== WIPE_CONFIRM) fail('NEXO_CONFIRM_REQUIRED');
  const { results: rows } = await db.prepare('SELECT photo_key, photo_keys FROM profiles WHERE photo_key IS NOT NULL OR photo_keys IS NOT NULL').all<{ photo_key: string | null; photo_keys: string | null }>();
  const { results: selfies } = await db.prepare('SELECT selfie_key FROM verifications WHERE selfie_key IS NOT NULL').all<{ selfie_key: string }>();
  const results = [...rows.flatMap(allPhotoKeys), ...selfies.map((s) => s.selfie_key)];
  if (ctx.env.ZDJECIA) for (let i = 0; i < results.length; i += 500) await ctx.env.ZDJECIA.delete(results.slice(i, i + 500)).catch(() => undefined);
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())?.n ?? 0;
  await db.batch([
    ...['sessions', 'profile_private', 'sensitive_attributes', 'consents', 'quiz_responses', 'training_swipes', 'preference_models',
      'suggestions', 'decisions', 'messages', 'matches', 'blocks', 'reports', 'moderation_queue', 'push_tokens', 'looks', 'verifications', 'profiles']
      .map((tbl) => db.prepare(`DELETE FROM ${tbl}`)),
    db.prepare("DELETE FROM web_push WHERE kind = 'user'"),
    db.prepare('DELETE FROM photo_reviews'), db.prepare('DELETE FROM passkeys'),
    db.prepare('UPDATE feedback SET user_id = NULL'),
  ]);
  return json({ deleted: count });
});

// Zamknięte testy: przełącznik rejestracji.
route('POST', '/api/panel/rejestracja', async (ctx) => {
  await requireAdmin(ctx);
  const { open } = await body<{ open?: boolean }>(ctx.request);
  await setSetting(ctx.env.DB, 'rejestracja', open ? 'otwarta' : 'zamknieta');
  return json({ open: !!open });
});

// Wyłączenie strony: aplikacja, nabór i API dla użytkowników odpowiadają NEXO_OFFLINE; panel działa dalej.
route('POST', '/api/panel/strona', async (ctx) => {
  await requireAdmin(ctx);
  const { offline } = await body<{ offline?: boolean }>(ctx.request);
  await setSetting(ctx.env.DB, 'strona', offline ? 'wylaczona' : 'wlaczona');
  return json({ offline: !!offline });
});

// Wspólny kod testerów (3.12.2026): jeden kod dla wszystkich, wielokrotny, widoczny w panelu. Konta nim założone
// mają joined_via = 'wspolny'. „Nowy kod” unieważnia poprzedni (konta zostają).
export async function testerCode(ctx: Ctx, renew = false): Promise<string> {
  let code = renew ? null : await setting(ctx.env.DB, 'kod_testow');
  if (!code) {
    code = newAccessCode();
    await setSetting(ctx.env.DB, 'kod_testow', code);
  }
  return code;
}
export async function testerCodeOut(ctx: Ctx, code: string) {
  const db = ctx.env.DB;
  const { results } = await db.prepare(`SELECT p.id, p.display_name, p.status, p.created_at, t.name AS tester_name FROM profiles p
     LEFT JOIN testers t ON t.id = p.tester_id WHERE p.joined_via = 'wspolny' ORDER BY p.created_at DESC LIMIT 1000`)
    .all<{ id: string; display_name: string | null; status: string; created_at: string; tester_name: string | null }>();
  const total = (await db.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())?.n ?? 0;
  return {
    code, total, count: results.length,
    accounts: results.map((r) => ({ id: r.id, name: r.display_name, status: r.status, createdAt: r.created_at, testerName: r.tester_name })),
  };
}
route('GET', '/api/panel/kod-testow', async (ctx) => {
  await requireAdmin(ctx);
  return json(await testerCodeOut(ctx, await testerCode(ctx)));
});
route('POST', '/api/panel/kod-testow', async (ctx) => {
  await requireAdmin(ctx);
  return json(await testerCodeOut(ctx, await testerCode(ctx, true)));
});


// Wspólny czat testerów – strona panelu (moderator pisze jako „Nexo”).
route('GET', '/api/panel/grupa', async (ctx) => {
  await requireAdmin(ctx);
  return json(await groupMessages(ctx, Number(ctx.url.searchParams.get('po') ?? 0) || 0, null));
});
route('POST', '/api/panel/grupa', async (ctx) => {
  await requireAdmin(ctx);
  const { text, keys } = await groupMessageInput(ctx, 'n');
  await ctx.env.DB.prepare("INSERT INTO group_messages (tester_id, sender, body, photo_keys, created_at) VALUES (NULL, 'admin', ?, ?, ?)")
    .bind(text, keys.length ? JSON.stringify(keys) : null, ctx.now.toISOString()).run();
  ctx.waitUntil(notify(ctx, 'tester', { title: 'Nexo · czat testerów', body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/testy' }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/panel/grupa/zdjecie', async (ctx) => {
  await requireAdmin(ctx);
  return json({ key: await saveGroupPhoto(ctx, 'n') });
});

// Prywatne rozmowy – strona panelu (7.12.2026). Lista: osoby, z którymi jest rozmowa, od najnowszej wiadomości.
route('GET', '/api/panel/prywatne', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT t.id, t.name, COUNT(p.id) AS total,
      SUM(CASE WHEN p.sender = 'tester' AND p.id > t.private_admin_read THEN 1 ELSE 0 END) AS unread, MAX(p.id) AS last_id
    FROM private_messages p JOIN testers t ON t.id = p.tester_id GROUP BY t.id ORDER BY last_id DESC`).all<{ id: number; name: string; total: number; unread: number | null; last_id: number }>();
  const out = [];
  for (const r of results) {
    const last = await ctx.env.DB.prepare('SELECT sender, body, photo_keys, created_at FROM private_messages WHERE id = ?').bind(r.last_id).first<{ sender: string; body: string; photo_keys: string | null; created_at: string }>();
    const photos = parseJson<string[]>(last?.photo_keys ?? null, []).length;
    out.push({ testerId: r.id, name: r.name, total: Number(r.total), unread: Number(r.unread ?? 0),
      last: last ? { from: last.sender, body: last.body || (photos ? photoNote(new Array(photos).fill('')) : ''), createdAt: last.created_at } : null });
  }
  return json(out);
});
export async function panelTester(ctx: Ctx, id: number) {
  const t = await ctx.env.DB.prepare('SELECT id, name FROM testers WHERE id = ?').bind(id).first<{ id: number; name: string }>();
  if (!t) fail('NEXO_NOT_FOUND', 404);
  return t!;
}
route('GET', '/api/panel/prywatne/rozmowa', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number(ctx.url.searchParams.get('tester')));
  return json(await privateMessages(ctx, t.id, t.name, 'admin', Number(ctx.url.searchParams.get('po') ?? 0) || 0));
});
route('POST', '/api/panel/prywatne', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number(ctx.url.searchParams.get('tester')));
  const { text, keys } = await sendPrivate(ctx, t.id, 'admin', 'n');
  ctx.waitUntil(notify(ctx, 'tester', { title: 'Nexo · wiadomość prywatna', body: [keys.length ? photoNote(keys) : '', text].filter(Boolean).join(' · '), url: '/testy' }, { onlyTester: t.id }).catch(() => undefined));
  return json({ ok: true });
});
route('POST', '/api/panel/prywatne/przeczytane', async (ctx) => {
  await requireAdmin(ctx);
  const t = await panelTester(ctx, Number((await body<{ testerId?: number }>(ctx.request)).testerId));
  await ctx.env.DB.prepare('UPDATE testers SET private_admin_read = MAX(private_admin_read, (SELECT COALESCE(MAX(id), 0) FROM private_messages WHERE tester_id = ?)) WHERE id = ?').bind(t.id, t.id).run();
  return json({ ok: true });
});
route('POST', '/api/panel/prywatne/usun', async (ctx) => {
  await requireAdmin(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  await dropPrivatePhotos(ctx, 'id = ?', id);
  const r = await ctx.env.DB.prepare('DELETE FROM private_messages WHERE id = ?').bind(id).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true });
});

// Moderacja wspólnego czatu (3.12.2026): usunięcie wiadomości i wyciszenie osoby (nadal czyta, nie może pisać).
route('POST', '/api/panel/grupa/usun', async (ctx) => {
  await requireAdmin(ctx);
  const id = Number((await body<{ id?: number }>(ctx.request)).id);
  await dropGroupPhotos(ctx, 'id = ?', id);
  const r = await ctx.env.DB.prepare('DELETE FROM group_messages WHERE id = ?').bind(id).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true });
});
// Nowe hasło testera (4.12.2026) – moderator przekazuje je osobie, która zapomniała swojego; stare wejścia zostają.
route('POST', '/api/panel/testerzy/haslo', async (ctx) => {
  await requireAdmin(ctx);
  const password = newTempPassword();
  const r = await ctx.env.DB.prepare('UPDATE testers SET password_hash = ? WHERE id = ?').bind(await hashPassword(ctx.env.CODE_PEPPER, password), Number((await body<{ id?: number }>(ctx.request)).id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ password });
});
route('POST', '/api/panel/testerzy/wycisz', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ id?: number; muted?: boolean }>(ctx.request);
  const r = await ctx.env.DB.prepare('UPDATE testers SET muted = ? WHERE id = ?').bind(b.muted ? 1 : 0, Number(b.id)).run();
  if (!r.meta?.changes) fail('NEXO_NOT_FOUND', 404);
  return json({ ok: true, muted: !!b.muted });
});

// Weryfikacja selfie w panelu: selfie obok zdjęcia profilu; „Potwierdź” daje znaczek, „Odrzuć” – osoba może spróbować ponownie.
route('GET', '/api/panel/weryfikacje', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(
    `SELECT v.user_id, v.selfie_key, v.created_at, p.display_name, p.photo_key FROM verifications v JOIN profiles p ON p.id = v.user_id
     WHERE v.status = 'pending' ORDER BY v.created_at`,
  ).all<{ user_id: string; selfie_key: string | null; created_at: string; display_name: string | null; photo_key: string | null }>();
  const out = [];
  for (const r of results) {
    out.push({ userId: r.user_id, name: r.display_name, createdAt: r.created_at, photoUrl: await photoUrl(ctx, r.user_id, r.photo_key), selfieUrl: await photoUrl(ctx, r.user_id, r.selfie_key) });
  }
  return json(out);
});
route('POST', '/api/panel/weryfikacje', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const b = await body<{ userId?: string; approve?: boolean }>(ctx.request);
  const uid = String(b.userId ?? '');
  const v = await db.prepare("SELECT selfie_key FROM verifications WHERE user_id = ? AND status = 'pending'").bind(uid).first<{ selfie_key: string | null }>();
  if (!v) fail('NEXO_NOT_FOUND', 404);
  await db.batch([
    db.prepare('UPDATE verifications SET status = ?, selfie_key = NULL, reviewed_at = ? WHERE user_id = ?').bind(b.approve ? 'approved' : 'rejected', ctx.now.toISOString(), uid),
    db.prepare('UPDATE profiles SET verified = ? WHERE id = ?').bind(b.approve ? 1 : 0, uid),
  ]);
  if (v!.selfie_key && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(v!.selfie_key).catch(() => undefined);
  return json({ ok: true });
});

// Licznik „Dziś” (4.12.2026): ile osób weszło do aplikacji, decyzji, dopasowań, wiadomości i nowych kont – dziś i wczoraj (doba w Polsce).
route('GET', '/api/panel/dzis', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const todayStart = warsawDayStartIso(ctx.now);
  const yesterdayStart = warsawDayStartIso(new Date(Date.parse(todayStart) - 3600000));
  const count = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
  const day = async (from: string, to: string, date: string) => ({
    osoby: await count('SELECT COUNT(*) AS n FROM profiles WHERE last_seen = ?', date),
    decyzje: await count('SELECT COUNT(*) AS n FROM decisions WHERE created_at >= ? AND created_at < ?', from, to),
    dopasowania: await count('SELECT COUNT(*) AS n FROM matches WHERE created_at >= ? AND created_at < ?', from, to),
    wiadomosci: await count('SELECT COUNT(*) AS n FROM messages WHERE created_at >= ? AND created_at < ?', from, to),
    noweKonta: await count('SELECT COUNT(*) AS n FROM profiles WHERE created_at >= ? AND created_at < ?', from, to),
  });
  return json({
    dzis: await day(todayStart, '9999', warsawDate(ctx.now)),
    wczoraj: await day(yesterdayStart, todayStart, warsawDate(new Date(yesterdayStart))),
    wszystkieKonta: await count("SELECT COUNT(*) AS n FROM profiles WHERE status = 'active'"),
  });
});

// Błędy z telefonów (10.12.2026): pogrupowane po treści i ekranie – ile razy, u ilu osób, kiedy ostatnio, na czym.
route('GET', '/api/panel/bledy', async (ctx) => {
  await requireAdmin(ctx);
  const { results } = await ctx.env.DB.prepare(`SELECT kind, message, screen, COUNT(*) AS n,
      COUNT(DISTINCT COALESCE(user_id, 't' || tester_id, device)) AS people, MAX(created_at) AS last, MIN(created_at) AS first,
      (SELECT device FROM client_errors c2 WHERE c2.message = c.message AND COALESCE(c2.screen, '') = COALESCE(c.screen, '') ORDER BY id DESC LIMIT 1) AS device,
      (SELECT version FROM client_errors c3 WHERE c3.message = c.message AND COALESCE(c3.screen, '') = COALESCE(c.screen, '') ORDER BY id DESC LIMIT 1) AS version
    FROM client_errors c GROUP BY kind, message, screen ORDER BY last DESC LIMIT 100`)
    .all<{ kind: string; message: string; screen: string | null; n: number; people: number; last: string; first: string; device: string | null; version: string | null }>();
  return json(results.map((r) => ({ kind: r.kind, message: r.message, screen: r.screen, count: r.n, people: r.people, last: r.last, first: r.first, device: r.device, version: r.version })));
});
route('POST', '/api/panel/bledy/wyczysc', async (ctx) => {
  await requireAdmin(ctx);
  const b = await body<{ message?: string; screen?: string | null }>(ctx.request);
  if (b.message) await ctx.env.DB.prepare("DELETE FROM client_errors WHERE message = ? AND COALESCE(screen, '') = ?").bind(String(b.message), String(b.screen ?? '')).run();
  else await ctx.env.DB.prepare('DELETE FROM client_errors').run();
  return json({ ok: true });
});

/**
 * Lejek (10.12.2026): ile kont doszło do każdego kroku – od założenia przez quiz i pierwszą decyzję po pierwszą wiadomość.
 * Wszystkie konta w bazie (usunięte wypadają); obok: aktywne w ostatnich 7 dniach.
 */
route('GET', '/api/panel/lejek', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<{ n: number }>())?.n ?? 0;
  return json({
    steps: [
      { key: 'konto', label: 'Założone konto', n: await count('SELECT COUNT(*) AS n FROM profiles') },
      { key: 'wiek', label: 'Wiek i zgody', n: await count('SELECT COUNT(*) AS n FROM profile_private pp JOIN profiles p ON p.id = pp.user_id') },
      { key: 'profil', label: 'Profil (imię, płeć, kogo szuka)', n: await count('SELECT COUNT(*) AS n FROM sensitive_attributes s JOIN profiles p ON p.id = s.user_id') },
      { key: 'quiz', label: 'Quiz', n: await count('SELECT COUNT(*) AS n FROM quiz_responses q JOIN profiles p ON p.id = q.user_id') },
      { key: 'aktywne', label: 'Koniec rejestracji', n: await count("SELECT COUNT(*) AS n FROM profiles WHERE onboarding_step = 'done'") },
      { key: 'decyzja', label: 'Pierwsza decyzja (tak/nie)', n: await count('SELECT COUNT(DISTINCT d.actor_id) AS n FROM decisions d JOIN profiles p ON p.id = d.actor_id') },
      { key: 'dopasowanie', label: 'Pierwsze dopasowanie', n: await count('SELECT COUNT(*) AS n FROM profiles p WHERE EXISTS (SELECT 1 FROM matches m WHERE m.user_a = p.id OR m.user_b = p.id)') },
      { key: 'wiadomosc', label: 'Pierwsza wiadomość', n: await count('SELECT COUNT(DISTINCT x.sender_id) AS n FROM messages x JOIN profiles p ON p.id = x.sender_id') },
    ],
    aktywni7: await count('SELECT COUNT(*) AS n FROM profiles WHERE last_seen >= ?', warsawDate(new Date(ctx.now.getTime() - 6 * 864e5))),
    przerwa: await count('SELECT COUNT(*) AS n FROM profiles WHERE on_break = 1'),
  });
});

// Lista przed premierą (4.12.2026): stan rzeczy do włączenia i do przejrzenia przed 1.04.2027.
// ---------------------------------------------------------------------------
// Nowe zdjęcia (12.12.2026): każde nowe zdjęcie profilu do przejrzenia. „W porządku” zdejmuje je z listy,
// „Usuń zdjęcie” usuwa je z profilu (główne – następne zostaje głównym, znaczek „Zweryfikowane” znika),
// „Usuń i zablokuj konto” dodatkowo blokuje konto (jak „Zablokuj konto” w Zgłoszonych osobach).
// ---------------------------------------------------------------------------
route('GET', '/api/panel/zdjecia-nowe', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const { results } = await db.prepare(
    `SELECT r.photo_key, r.user_id, r.created_at, p.display_name, p.photo_key AS main, p.photo_keys, p.status, p.verified FROM photo_reviews r
     LEFT JOIN profiles p ON p.id = r.user_id ORDER BY r.created_at LIMIT 200`,
  ).all<{ photo_key: string; user_id: string; created_at: string; display_name: string | null; main: string | null; photo_keys: string | null; status: string | null; verified: number | null }>();
  const out = [];
  for (const r of results) {
    const keys = allPhotoKeys({ photo_key: r.main, photo_keys: r.photo_keys });
    // osoba sama usunęła zdjęcie albo konto – nie ma czego przeglądać
    if (!keys.includes(r.photo_key)) {
      await db.prepare('DELETE FROM photo_reviews WHERE photo_key = ?').bind(r.photo_key).run();
      continue;
    }
    out.push({
      key: r.photo_key, userId: r.user_id, name: r.display_name, createdAt: r.created_at, main: keys[0] === r.photo_key,
      status: r.status, verified: !!r.verified, url: await photoUrl(ctx, r.user_id, r.photo_key),
      // reszta zdjęć tej osoby – łatwiej rozpoznać cudze zdjęcie
      others: (await Promise.all(keys.filter((k) => k !== r.photo_key).map((k) => photoUrl(ctx, r.user_id, k)))).filter(Boolean),
    });
  }
  return json(out);
});
route('POST', '/api/panel/zdjecia-nowe', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const b = await body<{ key?: string; action?: string }>(ctx.request);
  const key = String(b.key ?? '');
  if (!['ok', 'remove', 'ban'].includes(String(b.action))) fail('NEXO_INVALID_DECISION');
  const row = await db.prepare('SELECT user_id FROM photo_reviews WHERE photo_key = ?').bind(key).first<{ user_id: string }>();
  if (!row) fail('NEXO_NOT_FOUND', 404);
  await db.prepare('DELETE FROM photo_reviews WHERE photo_key = ?').bind(key).run();
  if (b.action === 'ok') return json({ ok: true });
  const uid = row!.user_id;
  const p = await db.prepare('SELECT photo_key, photo_keys FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; photo_keys: string | null }>();
  if (p) {
    const keys = allPhotoKeys(p);
    const next = keys.filter((k) => k !== key);
    await savePhotoKeys(ctx, uid, next, next[0] !== keys[0]);
  }
  if (ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(key).catch(() => undefined);
  if (b.action === 'ban') await db.prepare("UPDATE profiles SET status = 'banned' WHERE id = ?").bind(uid).run();
  return json({ ok: true });
});

route('GET', '/api/panel/premiera', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;
  return json({
    stronaWlaczona: !(await siteOffline(db)),
    rejestracjaOtwarta: await registrationOpen(db),
    karencja: await graceOn(ctx),
    zgloszoneOsoby: await count("SELECT COUNT(*) AS n FROM moderation_queue WHERE status = 'open'"),
    weryfikacje: await count("SELECT COUNT(*) AS n FROM verifications WHERE status = 'pending'"),
    noweZdjecia: await count('SELECT COUNT(*) AS n FROM photo_reviews'),
    przyklad: (await setting(db, 'przyklad')) !== 'wylaczony',
    noweBledy: await count("SELECT COUNT(*) AS n FROM feedback WHERE status = 'nowe'"),
    blokady: await count(`SELECT COUNT(*) AS n FROM proby WHERE rodzaj IN ${LOCK_KINDS} AND czas > ${Math.floor(ctx.now.getTime() / 1000) - 3600}`),
  });
});
// Zdejmij blokady logowania (14.12.2026, prośba właściciela – tester zablokowany na 15 min po złych kodach):
// czyści zapisane złe próby logowania, kodów dostępu i zakładania kont ze wszystkich adresów.
const LOCK_KINDS = "('logowanie', 'kod-dostepu', 'nowe-konto')";
route('POST', '/api/panel/blokady/zdejmij', async (ctx) => {
  await requireAdmin(ctx);
  const res = await ctx.env.DB.prepare(`DELETE FROM proby WHERE rodzaj IN ${LOCK_KINDS}`).run();
  return json({ ok: true, usuniete: res.meta?.changes ?? 0 });
});
// Profil przykładowy „Szymon” (12.12.2026): na testy włączony, przed premierą do wyłączenia – znika u wszystkich przy następnym wejściu.
route('POST', '/api/panel/przyklad', async (ctx) => {
  await requireAdmin(ctx);
  const { on } = await body<{ on?: boolean }>(ctx.request);
  await setSetting(ctx.env.DB, 'przyklad', on ? 'wlaczony' : 'wylaczony');
  return json({ ok: true, on: !!on });
});
route('POST', '/api/panel/karencja', async (ctx) => {
  await requireAdmin(ctx);
  const on = !!(await body<{ on?: boolean }>(ctx.request)).on;
  await setSetting(ctx.env.DB, 'karencja', on ? 'wlaczona' : 'wylaczona');
  return json({ ok: true, karencja: on });
});

// Statystyki do panelu (bez danych osobowych).
route('GET', '/api/panel/statystyki', async (ctx) => {
  await requireAdmin(ctx);
  const db = ctx.env.DB;
  const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;
  return json({
    konta: await count('SELECT COUNT(*) AS n FROM profiles'),
    aktywne: await count("SELECT COUNT(*) AS n FROM profiles WHERE status = 'active'"),
    iskry: await count('SELECT COUNT(*) AS n FROM matches'),
    wiadomosci: await count('SELECT COUNT(*) AS n FROM messages'),
    usuniete: await count('SELECT COUNT(*) AS n FROM deletion_log'),
  });
});
