import { USER_TABLES } from '../db';
import { MAX_TAGS, type PreferenceModel, QUIZ_VERSION, cleanLookPrefs, cleanLooks, combinedConfidence, detectAbuse, trainingProfileById, validAnswers } from '../../shared/matching/index.ts';
import { cleanIsland } from '../../shared/island.ts';
import { cleanPrompts } from '../../shared/profilePrompts.ts';
import { GENDERS_ALLOWED, MODERATION_TERMS, PROFILE_PHOTOS, advanceStep, allPhotoKeys, codeHash, hasConsent, newSession, photoUrl, photoUrls, registrationOpen, requireUser, route, setting } from '../core';
import { ageOn, body, clientIp, decrypt, encrypt, equal, fail, hmac, json, newAccountCode, normalizeAccessCode, normalizeCode, parseJson, randomToken, recordAttempt, tooMany, warsawDate } from '../lib';
import { recomputeModel, rememberLang } from '../matching';
import { type Ctx } from '../types';
import { notify } from '../webpush';
import { testerFromToken } from './testers';

// ---------------------------------------------------------------------------
// Konto
// ---------------------------------------------------------------------------

export async function deleteUser(ctx: Ctx, uid: string, reason: 'self' | 'found_each_other') {
  const db = ctx.env.DB;
  const p = await db.prepare('SELECT photo_key, photo_keys FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; photo_keys: string | null }>();
  const keys = p ? allPhotoKeys(p) : [];
  if (keys.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys).catch(() => undefined);
  const v = await db.prepare('SELECT selfie_key FROM verifications WHERE user_id = ?').bind(uid).first<{ selfie_key: string | null }>();
  if (v?.selfie_key && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(v.selfie_key).catch(() => undefined);
  const { results: ms } = await db.prepare('SELECT id FROM matches WHERE user_a = ? OR user_b = ?').bind(uid, uid).all<{ id: string }>();
  // 8.12.2026: nagrania głosowe z rozmów tej osoby (obie strony – rozmowa znika razem z kontem)
  for (const m of ms) {
    const { results: audio } = await db.prepare('SELECT audio_key FROM messages WHERE match_id = ? AND audio_key IS NOT NULL').bind(m.id).all<{ audio_key: string }>();
    if (audio.length && ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(audio.map((a) => a.audio_key)).catch(() => undefined);
  }
  const stmts = [
    ...USER_TABLES.map(([t, c]) => db.prepare(`DELETE FROM ${t} WHERE ${c} = ?`).bind(uid)),
    ...ms.flatMap((m) => [
      db.prepare('DELETE FROM message_reactions WHERE message_id IN (SELECT id FROM messages WHERE match_id = ?)').bind(m.id),
      db.prepare('DELETE FROM pair_answers WHERE match_id = ?').bind(m.id),
      db.prepare('DELETE FROM date_plans WHERE match_id = ?').bind(m.id),
      db.prepare('DELETE FROM messages WHERE match_id = ?').bind(m.id),
    ]),
    db.prepare('DELETE FROM matches WHERE user_a = ? OR user_b = ?').bind(uid, uid),
    db.prepare('UPDATE reports SET reporter_id = NULL WHERE reporter_id = ?').bind(uid),
    db.prepare('UPDATE feedback SET user_id = NULL WHERE user_id = ?').bind(uid),
    db.prepare('DELETE FROM profiles WHERE id = ?').bind(uid),
    db.prepare('INSERT INTO deletion_log (reason, deleted_at) VALUES (?, ?)').bind(reason, ctx.now.toISOString()),
  ];
  await db.batch(stmts);
}


route('POST', '/api/konto/nowe', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  if (await tooMany(db, ip, 'nowe-konto', 5, 3600, ctx.now)) fail('NEXO_LIMIT', 429);
  // Zamknięte testy: przy zamkniętej rejestracji konto tylko z kodem dostępu – wspólnym kodem testerów z panelu
  // (wielokrotny, 3.12.2026) albo dawnym jednorazowym kodem dla jednej osoby.
  let accessId: number | null = null;
  let via: string | null = null;
  if (!(await registrationOpen(db))) {
    // bez blokady po złych kodach (14.12.2026, prośba właściciela – wcześniej 8 prób na 15 min)
    const norm = normalizeAccessCode(String((await body<{ access?: string }>(ctx.request)).access ?? ''));
    if (!norm) fail('NEXO_ACCESS_REQUIRED', 403);
    const shared = await setting(db, 'kod_testow');
    if (shared && (await equal(norm, shared))) via = 'wspolny';
    else {
      const row = await db.prepare('SELECT id FROM access_codes WHERE code_hash = ? AND used_at IS NULL AND revoked_at IS NULL')
        .bind(await hmac(ctx.env.CODE_PEPPER, `d:${norm}`)).first<{ id: number }>();
      if (!row) fail('NEXO_ACCESS_INVALID', 403);
      accessId = row!.id;
      via = 'osobisty';
    }
  }
  await recordAttempt(db, ip, 'nowe-konto', ctx.now);
  // zapis do testów na tym urządzeniu (przepustka z /testy) → w panelu widać, że ta osoba ma konto
  const testerId = await testerFromToken(ctx);
  const id = crypto.randomUUID();
  const code = newAccountCode();
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('INSERT INTO profiles (id, code_hash, joined_via, tester_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await codeHash(ctx, code), via, testerId, t, t),
    ...(testerId !== null ? [db.prepare("UPDATE testers SET status = 'aktywny' WHERE id = ?").bind(testerId)] : []),
    ...(accessId !== null ? [
      db.prepare('UPDATE access_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(t, accessId),
      // kod wysłany osobie z zapisów → ta osoba jest już aktywnym testerem
      db.prepare("UPDATE testers SET status = 'aktywny' WHERE id = (SELECT tester_id FROM access_codes WHERE id = ?)").bind(accessId),
    ] : []),
  ]);
  return json({ code, token: await newSession(ctx, id) });
});

// Logowanie kodem konta. 8 błędnych kodów z jednego adresu = 15 minut blokady.
route('POST', '/api/konto/wejdz', async (ctx) => {
  const db = ctx.env.DB;
  const ip = clientIp(ctx.request);
  const { code } = await body<{ code?: string }>(ctx.request);
  // kod testerów (DOST-…) to nie kod konta – nie liczy się jako zła próba i nie trafia na blokadę (14.12.2026)
  if (normalizeAccessCode(String(code ?? ''))) fail('NEXO_ACCESS_ON_LOGIN', 400);
  if (await tooMany(db, ip, 'logowanie', 8, 900, ctx.now)) fail('NEXO_LIMIT', 429);
  const norm = normalizeCode(String(code ?? ''));
  const user = norm ? await db.prepare('SELECT id FROM profiles WHERE code_hash = ?').bind(await codeHash(ctx, norm)).first<{ id: string }>() : null;
  if (!user) {
    await recordAttempt(db, ip, 'logowanie', ctx.now);
    fail('NEXO_INVALID_CODE', 401);
  }
  return json({ token: await newSession(ctx, user!.id) });
});

route('POST', '/api/konto/wyjdz', async (ctx) => {
  const auth = ctx.request.headers.get('Authorization') ?? '';
  if (auth.startsWith('Bearer ')) await ctx.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hmac(ctx.env.CODE_PEPPER, `s:${auth.slice(7).trim()}`)).run();
  return json({ ok: true });
});

// Nowy kod konta (np. gdy ktoś poznał stary). Wylogowuje pozostałe urządzenia.
route('POST', '/api/konto/nowy-kod', async (ctx) => {
  const uid = await requireUser(ctx);
  const code = newAccountCode();
  const token = randomToken();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE profiles SET code_hash = ? WHERE id = ?').bind(await codeHash(ctx, code), uid),
    ctx.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
    // klucze dostępu też – ktoś, kto poznał stary kod, mógł dodać własny (12.12.2026)
    ctx.env.DB.prepare('DELETE FROM passkeys WHERE user_id = ?').bind(uid),
    ctx.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)').bind(await hmac(ctx.env.CODE_PEPPER, `s:${token}`), uid, ctx.now.toISOString()),
  ]);
  return json({ code, token });
});

route('POST', '/api/konto/usun', async (ctx) => {
  await deleteUser(ctx, await requireUser(ctx), 'self');
  return json({ ok: true });
});

route('GET', '/api/ja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const p = await db.prepare(
    `SELECT p.*, pp.birthdate, pp.min_age, pp.max_age, q.answers, q.tags, q.version AS quiz_version, pm.model,
       (SELECT COUNT(*) FROM training_swipes t WHERE t.user_id = p.id) AS training_count
     FROM profiles p LEFT JOIN profile_private pp ON pp.user_id = p.id LEFT JOIN quiz_responses q ON q.user_id = p.id
     LEFT JOIN preference_models pm ON pm.user_id = p.id WHERE p.id = ?`,
  ).bind(uid).first<Record<string, string | number | null>>();
  if (!p) fail('NEXO_AUTH_REQUIRED', 401);
  await rememberLang(ctx, uid, p!.lang);
  const s = await db.prepare('SELECT gender_enc, seeking_enc FROM sensitive_attributes WHERE user_id = ?').bind(uid).first<{ gender_enc: string; seeking_enc: string }>();
  const model = parseJson<PreferenceModel | null>(p!.model as string | null, null);
  const lk = await db.prepare('SELECT own, likes FROM looks WHERE user_id = ?').bind(uid).first<{ own: string; likes: string }>();
  const confidence = combinedConfidence(model?.confidence ?? 0, cleanLooks(parseJson(lk?.own, {})), cleanLookPrefs(parseJson(lk?.likes, {})));
  // „Twój typ się zmienia” (10.12.2026): pierwszy stan typu w każdym miesiącu (czas polski) zostaje zapisany,
  // aplikacja porównuje obecny typ z ostatnim zapisem z wcześniejszego miesiąca.
  const month = warsawDate(ctx.now).slice(0, 7);
  if (model) {
    await db.prepare('INSERT INTO type_snapshots (user_id, month, target, confidence, liked_tags, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, month) DO NOTHING')
      .bind(uid, month, JSON.stringify(model.target), confidence, JSON.stringify(model.likedTags), ctx.now.toISOString()).run();
  }
  const prev = await db.prepare('SELECT month, target, confidence, liked_tags FROM type_snapshots WHERE user_id = ? AND month < ? ORDER BY month DESC LIMIT 1')
    .bind(uid, month).first<{ month: string; target: string; confidence: number; liked_tags: string }>();
  return json({
    typePrev: prev ? { month: prev.month, target: parseJson<number[]>(prev.target, []), likedTags: parseJson<string[]>(prev.liked_tags, []), confidence: prev.confidence } : null,
    // Przy odczycie też czyścimy – usunięte odpowiedzi (np. „farbowane” włosy, 30.11.2026) znikają ze starych zapisów.
    looks: cleanLooks(parseJson(lk?.own, {})), lookPrefs: cleanLookPrefs(parseJson(lk?.likes, {})),
    id: uid,
    displayName: p!.display_name, bio: p!.bio, city: p!.city, photoUrl: await photoUrl(ctx, uid, p!.photo_key as string | null), photos: await photoUrls(ctx, uid, p!),
    status: p!.status, onboardingStep: p!.onboarding_step, birthdate: p!.birthdate ?? null,
    minAge: p!.min_age ?? 18, maxAge: Math.min(Number(p!.max_age ?? 35), 35),
    gender: s ? await decrypt(ctx.env.ATTR_KEY, s.gender_enc) : null,
    seeking: s ? (await decrypt(ctx.env.ATTR_KEY, s.seeking_enc)).split(',') : [],
    answers: parseJson(p!.answers as string | null, null), tags: parseJson(p!.tags as string | null, []),
    // Odpowiedzi na wcześniejszą wersję pytań – aplikacja prosi o quiz jeszcze raz (nowe pytania 4.12.2026).
    quizOutdated: p!.answers != null && Number(p!.quiz_version ?? 1) < QUIZ_VERSION,
    // Znajomość typu: decyzje + wypełniony gust (combinedConfidence).
    target: model?.target ?? null, likedTags: model?.likedTags ?? [], confidence, samples: model?.samples ?? 0,
    trainingCount: Number(p!.training_count ?? 0),
    verified: !!p!.verified,
    prompts: cleanPrompts(parseJson(p!.prompts as string | null, [])),
    onBreak: !!p!.on_break,
    island: cleanIsland(parseJson(p!.island as string | null, null)),
    // przypomnienie „Zabezpiecz konto” (12.12.2026): ile kluczy dostępu i od kiedy konto
    passkeys: (await db.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(uid).first<{ n: number }>())?.n ?? 0,
    createdAt: p!.created_at,
  });
});

// Pytania w profilu (10.12.2026): do 3 krótkich odpowiedzi, widoczne na karcie osoby.
route('POST', '/api/pytania-profilu', async (ctx) => {
  const uid = await requireUser(ctx);
  const prompts = cleanPrompts((await body<{ prompts?: unknown }>(ctx.request)).prompts);
  // Te same słowa co na czacie – obraźliwa odpowiedź nie trafia na kartę.
  if (prompts.some((x) => detectAbuse(x.a, MODERATION_TERMS).flagged)) fail('NEXO_INVALID_PROMPT');
  await ctx.env.DB.prepare('UPDATE profiles SET prompts = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(prompts), ctx.now.toISOString(), uid).run();
  return json({ ok: true, prompts });
});

// Własna wyspa (13.12.2026): kafelki w otwartej wyspie i to, co pokazuje zamknięta pigułka.
route('POST', '/api/wyspa', async (ctx) => {
  const uid = await requireUser(ctx);
  const island = cleanIsland(await body<unknown>(ctx.request));
  await ctx.env.DB.prepare('UPDATE profiles SET island = ? WHERE id = ?').bind(JSON.stringify(island), uid).run();
  return json({ ok: true, island });
});

// Tryb przerwy (10.12.2026): osoba znika z propozycji innych i sama nie dostaje nowych; rozmowy zostają.
route('POST', '/api/przerwa', async (ctx) => {
  const uid = await requireUser(ctx);
  const on = !!(await body<{ on?: boolean }>(ctx.request)).on;
  await ctx.env.DB.prepare('UPDATE profiles SET on_break = ? WHERE id = ?').bind(on ? 1 : 0, uid).run();
  return json({ ok: true, onBreak: on });
});

/**
 * „Pobierz moje dane” (10.12.2026, RODO art. 15 i 20): wszystko, co osoba podała i zrobiła w Nexo, w jednym pliku JSON.
 * Z rozmów tylko własne wiadomości (cudze to dane drugiej osoby); inne osoby tylko z imieniem.
 */
route('GET', '/api/moje-dane', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const all = async <T>(sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results;
  const p = await db.prepare('SELECT * FROM profiles WHERE id = ?').bind(uid).first<Record<string, string | number | null>>();
  if (!p) fail('NEXO_AUTH_REQUIRED', 401);
  const pp = await db.prepare('SELECT birthdate, min_age, max_age FROM profile_private WHERE user_id = ?').bind(uid).first<{ birthdate: string; min_age: number; max_age: number }>();
  const sa = await db.prepare('SELECT gender_enc, seeking_enc FROM sensitive_attributes WHERE user_id = ?').bind(uid).first<{ gender_enc: string; seeking_enc: string }>();
  const quiz = await db.prepare('SELECT answers, tags, version, updated_at FROM quiz_responses WHERE user_id = ?').bind(uid).first<{ answers: string; tags: string; version: number; updated_at: string }>();
  const lk = await db.prepare('SELECT own, likes, updated_at FROM looks WHERE user_id = ?').bind(uid).first<{ own: string; likes: string; updated_at: string }>();
  const nameOf = async (id: string) => (await db.prepare('SELECT display_name FROM profiles WHERE id = ?').bind(id).first<{ display_name: string | null }>())?.display_name ?? null;
  const matches = await all<{ id: string; user_a: string; user_b: string; created_at: string; found_app: string | null; found_confirmed_at: string | null }>(
    'SELECT id, user_a, user_b, created_at, found_app, found_confirmed_at FROM matches WHERE user_a = ? OR user_b = ? ORDER BY created_at', uid, uid);
  const conversations = [];
  for (const m of matches) {
    const other = m.user_a === uid ? m.user_b : m.user_a;
    conversations.push({
      z: await nameOf(other), od: m.created_at, przejscie: m.found_app ? { aplikacja: m.found_app, potwierdzone: m.found_confirmed_at } : null,
      mojeWiadomosci: (await all<{ body: string; kind: string | null; created_at: string; hidden: number }>(
        'SELECT body, kind, created_at, hidden FROM messages WHERE match_id = ? AND sender_id = ? ORDER BY id', m.id, uid))
        .map((x) => ({ tresc: x.kind === 'voice' ? '(wiadomość głosowa)' : x.body, wyslano: x.created_at, ukryta: !!x.hidden })),
      mojePytaniaDnia: await all('SELECT day AS dzien, question AS pytanie, answer AS odpowiedz FROM pair_answers WHERE match_id = ? AND user_id = ?', m.id, uid),
      mojePlanySpotkan: await all('SELECT place AS miejsce, at AS kiedy, answer AS odpowiedz FROM date_plans WHERE match_id = ? AND user_id = ?', m.id, uid),
    });
  }
  const decisions = [];
  for (const d of await all<{ target_id: string; decision: string; source: string; created_at: string }>('SELECT target_id, decision, source, created_at FROM decisions WHERE actor_id = ? ORDER BY created_at', uid)) {
    decisions.push({ osoba: await nameOf(d.target_id), decyzja: d.decision === 'approve' ? 'tak' : 'nie', skad: d.source, kiedy: d.created_at });
  }
  const reports = [];
  for (const r of await all<{ reported_id: string; reason: string; details: string | null; created_at: string }>('SELECT reported_id, reason, details, created_at FROM reports WHERE reporter_id = ?', uid)) {
    reports.push({ osoba: await nameOf(r.reported_id), powod: r.reason, szczegoly: r.details, kiedy: r.created_at });
  }
  return json({
    opis: 'Twoje dane w Nexo (RODO art. 15 i 20). Z rozmów tylko Twoje wiadomości – wiadomości drugiej osoby są jej danymi.',
    pobrano: ctx.now.toISOString(),
    konto: {
      id: uid, imie: p!.display_name, opis: p!.bio, miasto: p!.city, jezyk: p!.lang, zalozone: p!.created_at, stan: p!.status,
      zweryfikowaneZdjecie: !!p!.verified, przerwa: !!p!.on_break, zdjecie: await photoUrl(ctx, uid, p!.photo_key as string | null), zdjecia: (await photoUrls(ctx, uid, p!)) ?? [],
      dataUrodzenia: pp?.birthdate ?? null, szukanyWiek: pp ? { od: pp.min_age, do: pp.max_age } : null,
      plec: sa ? await decrypt(ctx.env.ATTR_KEY, sa.gender_enc) : null,
      kogoSzukasz: sa ? (await decrypt(ctx.env.ATTR_KEY, sa.seeking_enc)).split(',') : [],
      pytaniaWProfilu: cleanPrompts(parseJson(p!.prompts as string | null, [])),
    },
    quiz: quiz ? { odpowiedzi: parseJson(quiz.answers, []), zainteresowania: parseJson(quiz.tags, []), wersja: quiz.version, zapisano: quiz.updated_at } : null,
    gust: lk ? { ja: parseJson(lk.own, {}), podobaMiSie: parseJson(lk.likes, {}), zapisano: lk.updated_at } : null,
    zgody: await all('SELECT kind AS rodzaj, version AS wersja, granted_at AS udzielona, withdrawn_at AS wycofana FROM consents WHERE user_id = ? ORDER BY granted_at', uid),
    klucze_dostepu: await all('SELECT device AS urzadzenie, created_at AS dodany, last_used_at AS ostatnio_uzyty FROM passkeys WHERE user_id = ? ORDER BY created_at', uid),
    treningNaProfilachPrzykladowych: (await all<{ profile_id: string; liked: number; created_at: string }>('SELECT profile_id, liked, created_at FROM training_swipes WHERE user_id = ?', uid))
      .map((x) => ({ profil: x.profile_id, podobaSie: !!x.liked, kiedy: x.created_at })),
    decyzje: decisions,
    rozmowy: conversations,
    mojeZgloszeniaOsob: reports,
    zgloszeniaBledowIPomyslow: await all('SELECT kind AS rodzaj, message AS tresc, created_at AS kiedy FROM feedback WHERE user_id = ?', uid),
  });
});

route('POST', '/api/wiek', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ birthdate?: string; specialCategory?: boolean; ageDeclaration?: boolean; version?: string }>(ctx.request);
  const bd = String(b.birthdate ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bd) || isNaN(Date.parse(bd)) || bd > warsawDate(ctx.now)) fail('NEXO_INVALID_BIRTHDATE');
  const age = ageOn(bd, ctx.now);
  if (age < 18) fail('NEXO_UNDERAGE');
  if (age > 35) fail('NEXO_TOO_OLD');
  if (!b.ageDeclaration || !b.specialCategory) fail('NEXO_CONSENT_REQUIRED');
  const version = String(b.version ?? 'szkic');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('INSERT INTO profile_private (user_id, birthdate) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET birthdate = excluded.birthdate').bind(uid, bd),
    db.prepare("UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND withdrawn_at IS NULL AND kind IN ('terms', 'privacy', 'special_category', 'age_declaration')").bind(t, uid),
    ...['terms', 'privacy', 'special_category', 'age_declaration'].map((k) => db.prepare('INSERT INTO consents (user_id, kind, version, granted_at) VALUES (?, ?, ?, ?)').bind(uid, k, version, t)),
  ]);
  await advanceStep(db, uid, 'profile');
  return json({ ok: true });
});

route('POST', '/api/profil', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ displayName?: string; bio?: string; city?: string; gender?: string; seeking?: string[]; minAge?: number; maxAge?: number }>(ctx.request);
  if (!(await hasConsent(db, uid, 'special_category'))) fail('NEXO_CONSENT_REQUIRED');
  if (!b.gender || !GENDERS_ALLOWED.includes(b.gender)) fail('NEXO_INVALID_GENDER');
  const seeking = [...new Set(Array.isArray(b.seeking) ? b.seeking : [])].sort();
  if (!seeking.length || seeking.some((g) => !GENDERS_ALLOWED.includes(g))) fail('NEXO_INVALID_SEEKING');
  const minAge = Number(b.minAge), maxAge = Number(b.maxAge);
  if (!(minAge >= 18 && maxAge <= 35 && maxAge >= minAge)) fail('NEXO_INVALID_AGE_RANGE');
  const name = String(b.displayName ?? '').trim();
  if (name.length < 1 || name.length > 40) fail('NEXO_INVALID_NAME');
  const bio = String(b.bio ?? '').trim().slice(0, 300) || null;
  const city = String(b.city ?? '').trim().slice(0, 40) || null;
  if (!(await db.prepare('SELECT 1 FROM profile_private WHERE user_id = ?').bind(uid).first())) fail('NEXO_AGE_REQUIRED');
  const t = ctx.now.toISOString();
  await db.batch([
    db.prepare('UPDATE profiles SET display_name = ?, bio = ?, city = ?, updated_at = ? WHERE id = ?').bind(name, bio, city, t, uid),
    db.prepare('UPDATE profile_private SET min_age = ?, max_age = ? WHERE user_id = ?').bind(minAge, maxAge, uid),
    db.prepare('INSERT INTO sensitive_attributes (user_id, gender_enc, seeking_enc, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET gender_enc = excluded.gender_enc, seeking_enc = excluded.seeking_enc, updated_at = excluded.updated_at')
      .bind(uid, await encrypt(ctx.env.ATTR_KEY, b.gender!), await encrypt(ctx.env.ATTR_KEY, seeking.join(',')), t),
    // ponowne podanie danych po wycofaniu zgody wznawia rejestrację od quizu
    db.prepare("UPDATE profiles SET status = 'onboarding' WHERE id = ? AND status = 'paused'").bind(uid),
  ]);
  await advanceStep(db, uid, 'quiz');
  return json({ ok: true });
});

// Zdjęcie profilowe: sam plik JPEG w treści (aplikacja zmniejsza go i usuwa EXIF przed wysłaniem). Do 3 MB.
route('POST', '/api/zdjecie', async (ctx) => {
  const uid = await requireUser(ctx);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const old = await ctx.env.DB.prepare('SELECT photo_key FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null }>();
  const key = `p/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  // Nowe zdjęcie = znaczek „Zweryfikowane zdjęcie” znika (selfie potwierdzało poprzednie zdjęcie).
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('UPDATE profiles SET photo_key = ?, verified = 0 WHERE id = ?').bind(key, uid),
    ctx.env.DB.prepare("DELETE FROM verifications WHERE user_id = ? AND status <> 'pending'").bind(uid),
  ]);
  if (old?.photo_key) await ctx.env.ZDJECIA!.delete(old.photo_key).catch(() => undefined);
  await queuePhotoReview(ctx, uid, key);
  return json({ ok: true });
});

/**
 * Nowe zdjęcie profilu trafia do panelu („Nowe zdjęcia”, 12.12.2026) – moderator przegląda je po dodaniu
 * (nagość, cudze zdjęcia, dzieci, dane kontaktowe na zdjęciu). Właściciel dostaje powiadomienie najwyżej raz na godzinę.
 */
export async function queuePhotoReview(ctx: Ctx, uid: string, key: string) {
  const db = ctx.env.DB;
  const hourAgo = new Date(ctx.now.getTime() - 3600e3).toISOString();
  const recent = await db.prepare('SELECT 1 FROM photo_reviews WHERE created_at >= ? LIMIT 1').bind(hourAgo).first();
  await db.prepare('INSERT INTO photo_reviews (photo_key, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(key, uid, ctx.now.toISOString()).run();
  if (!recent) ctx.waitUntil(notify(ctx, 'admin', { title: 'Nowe zdjęcia', body: 'Nowe zdjęcie profilu czeka na przejrzenie w panelu.', url: '/admin' }).catch(() => undefined));
}

/** Zapis listy zdjęć; zmiana głównego zdejmuje znaczek „Zweryfikowane” (selfie potwierdzało poprzednie główne). */
export async function savePhotoKeys(ctx: Ctx, uid: string, keys: string[], mainChanged: boolean) {
  const db = ctx.env.DB;
  await db.batch([
    db.prepare('UPDATE profiles SET photo_key = ?, photo_keys = ? WHERE id = ?').bind(keys[0] ?? null, JSON.stringify(keys.slice(1)), uid),
    ...(mainChanged ? [
      db.prepare('UPDATE profiles SET verified = 0 WHERE id = ?').bind(uid),
      db.prepare("DELETE FROM verifications WHERE user_id = ? AND status <> 'pending'").bind(uid),
    ] : []),
  ]);
}
export const photosOf = async (ctx: Ctx, uid: string) => {
  const p = await ctx.env.DB.prepare('SELECT photo_key, photo_keys FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; photo_keys: string | null }>();
  return p ? allPhotoKeys(p) : [];
};
export const photoList = async (ctx: Ctx, uid: string, keys: string[]) => (await Promise.all(keys.map((k) => photoUrl(ctx, uid, k)))).filter((u): u is string => !!u);

// Dodatkowe zdjęcie profilu (11.12.2026): JPEG w treści jak /api/zdjecie, dopisywane na koniec (bez zdjęć – zostaje głównym).
route('POST', '/api/zdjecia', async (ctx) => {
  const uid = await requireUser(ctx);
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const keys = await photosOf(ctx, uid);
  if (keys.length >= PROFILE_PHOTOS) fail('NEXO_PROFILE_PHOTOS_FULL');
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const key = `p/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  const next = [...keys, key];
  await savePhotoKeys(ctx, uid, next, keys.length === 0);
  await queuePhotoReview(ctx, uid, key);
  return json({ photos: await photoList(ctx, uid, next) });
});

// Usunięcie zdjęcia (indeks w liście, 0 = główne – wtedy główne zostaje kolejne) albo ustawienie jako główne.
route('POST', '/api/zdjecia/zmien', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ index?: number; action?: string }>(ctx.request);
  const keys = await photosOf(ctx, uid);
  const i = Number(b.index);
  if (!Number.isInteger(i) || i < 0 || i >= keys.length) fail('NEXO_INVALID_ACTION');
  let next: string[];
  if (b.action === 'remove') {
    next = keys.filter((_, j) => j !== i);
    if (ctx.env.ZDJECIA) await ctx.env.ZDJECIA.delete(keys[i]).catch(() => undefined);
    await ctx.env.DB.prepare('DELETE FROM photo_reviews WHERE photo_key = ?').bind(keys[i]).run();
  } else if (b.action === 'main') {
    next = [keys[i], ...keys.filter((_, j) => j !== i)];
  } else return fail('NEXO_INVALID_ACTION');
  await savePhotoKeys(ctx, uid, next, next[0] !== keys[0]);
  return json({ photos: await photoList(ctx, uid, next) });
});

// Weryfikacja selfie (4.12.2026): selfie (JPEG, do 3 MB) czeka na moderatora, który porównuje je ze zdjęciem profilu.
// Bez automatycznego rozpoznawania twarzy. Po decyzji selfie jest usuwane.
route('GET', '/api/weryfikacja', async (ctx) => {
  const uid = await requireUser(ctx);
  const r = await ctx.env.DB.prepare('SELECT status FROM verifications WHERE user_id = ?').bind(uid).first<{ status: string }>();
  return json({ status: r?.status ?? 'none' });
});
route('POST', '/api/weryfikacja', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  if (!ctx.env.ZDJECIA) fail('NEXO_PHOTOS_OFF', 503);
  const p = await db.prepare('SELECT photo_key, verified FROM profiles WHERE id = ?').bind(uid).first<{ photo_key: string | null; verified: number }>();
  if (!p?.photo_key) fail('NEXO_PHOTO_REQUIRED');
  if (p!.verified) return json({ status: 'approved' });
  const data = await ctx.request.arrayBuffer();
  const bytes = new Uint8Array(data);
  if (data.byteLength < 100 || data.byteLength > 3 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) fail('NEXO_INVALID_PHOTO');
  const old = await db.prepare('SELECT selfie_key FROM verifications WHERE user_id = ?').bind(uid).first<{ selfie_key: string | null }>();
  const key = `v/${uid}/${randomToken().slice(0, 12)}.jpg`;
  await ctx.env.ZDJECIA!.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
  await db.prepare(`INSERT INTO verifications (user_id, selfie_key, status, created_at) VALUES (?, ?, 'pending', ?)
    ON CONFLICT (user_id) DO UPDATE SET selfie_key = excluded.selfie_key, status = 'pending', created_at = excluded.created_at, reviewed_at = NULL`).bind(uid, key, ctx.now.toISOString()).run();
  if (old?.selfie_key) await ctx.env.ZDJECIA!.delete(old.selfie_key).catch(() => undefined);
  ctx.waitUntil(notify(ctx, 'admin', { title: 'Selfie do weryfikacji', body: 'Nowe selfie czeka na sprawdzenie w panelu.', url: '/admin' }).catch(() => undefined));
  return json({ status: 'pending' });
});

route('GET', '/api/zdjecie/:id', async (ctx, [id]) => {
  const k = ctx.url.searchParams.get('k') ?? '', e = Number(ctx.url.searchParams.get('e')), s = ctx.url.searchParams.get('s') ?? '';
  const uid = decodeURIComponent(id);
  // v/… – selfie do weryfikacji; podpisany adres dostaje tylko panel.
  if (!ctx.env.ZDJECIA || !(k.startsWith(`p/${uid}/`) || k.startsWith(`v/${uid}/`)) || !(e * 1000 > ctx.now.getTime())) return new Response('', { status: 404 });
  if ((await hmac(ctx.env.CODE_PEPPER, `z:${uid}|${k}|${e}`)).slice(0, 32) !== s) return new Response('', { status: 403 });
  const obj = await ctx.env.ZDJECIA.get(k);
  if (!obj) return new Response('', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
});

route('POST', '/api/quiz', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ answers?: number[]; tags?: string[] }>(ctx.request);
  const answers = Array.isArray(b.answers) ? b.answers.map(Number) : [];
  if (!validAnswers(answers)) fail('NEXO_INVALID_QUIZ');
  const tags = (Array.isArray(b.tags) ? b.tags : []).map((t) => String(t).slice(0, 30)).slice(0, MAX_TAGS);
  await ctx.env.DB.prepare('INSERT INTO quiz_responses (user_id, answers, tags, updated_at, version) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET answers = excluded.answers, tags = excluded.tags, updated_at = excluded.updated_at, version = excluded.version')
    .bind(uid, JSON.stringify(answers), JSON.stringify(tags), ctx.now.toISOString(), QUIZ_VERSION).run();
  await recomputeModel(ctx, uid);
  await advanceStep(ctx.env.DB, uid, 'how');
  return json({ ok: true });
});

// Gust: wygląd i styl życia (własne cechy i co się podoba). Wszystko opcjonalne.
route('POST', '/api/gust', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ looks?: unknown; lookPrefs?: unknown }>(ctx.request);
  const own = cleanLooks(b.looks), likes = cleanLookPrefs(b.lookPrefs);
  await ctx.env.DB.prepare('INSERT INTO looks (user_id, own, likes, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET own = excluded.own, likes = excluded.likes, updated_at = excluded.updated_at')
    .bind(uid, JSON.stringify(own), JSON.stringify(likes), ctx.now.toISOString()).run();
  // nowe propozycje policzą się już z gustem; stare (jeszcze niezdecydowane) przeliczą się przy kolejnych
  return json({ ok: true });
});

export async function completeOnboarding(ctx: Ctx, uid: string) {
  const db = ctx.env.DB;
  const pp = await db.prepare('SELECT birthdate FROM profile_private WHERE user_id = ?').bind(uid).first<{ birthdate: string }>();
  if (!pp || ageOn(pp.birthdate, ctx.now) < 18) fail('NEXO_AGE_REQUIRED');
  if (!(await hasConsent(db, uid, 'special_category')) || !(await hasConsent(db, uid, 'terms'))) fail('NEXO_CONSENT_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM sensitive_attributes WHERE user_id = ?').bind(uid).first())) fail('NEXO_PROFILE_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM quiz_responses WHERE user_id = ?').bind(uid).first())) fail('NEXO_QUIZ_REQUIRED');
  if (!(await db.prepare('SELECT 1 FROM preference_models WHERE user_id = ?').bind(uid).first())) await recomputeModel(ctx, uid);
  await db.prepare("UPDATE profiles SET status = 'active', onboarding_step = 'done' WHERE id = ? AND status IN ('onboarding', 'paused')").bind(uid).run();
}
// „Jak to działa” → od razu aktywne konto (treningu już nie ma).
route('POST', '/api/jak-to-dziala', async (ctx) => {
  await completeOnboarding(ctx, await requireUser(ctx));
  return json({ ok: true });
});
route('POST', '/api/zakoncz', async (ctx) => {
  await completeOnboarding(ctx, await requireUser(ctx));
  return json({ ok: true });
});

route('POST', '/api/trening', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ swipes?: { profileId: string; liked: boolean }[] }>(ctx.request);
  const swipes = (Array.isArray(b.swipes) ? b.swipes : []).filter((s) => trainingProfileById(String(s.profileId))).slice(0, 100);
  if (swipes.length) {
    await ctx.env.DB.batch(swipes.map((s) => ctx.env.DB.prepare('INSERT INTO training_swipes (user_id, profile_id, liked, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, profile_id) DO UPDATE SET liked = excluded.liked')
      .bind(uid, String(s.profileId), s.liked ? 1 : 0, ctx.now.toISOString())));
  }
  const model = await recomputeModel(ctx, uid);
  return json({ confidence: model?.confidence ?? 0 });
});
route('GET', '/api/trening', async (ctx) => {
  const uid = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT profile_id FROM training_swipes WHERE user_id = ?').bind(uid).all<{ profile_id: string }>();
  return json(results.map((r) => r.profile_id));
});

route('POST', '/api/zakres-wieku', async (ctx) => {
  const uid = await requireUser(ctx);
  const b = await body<{ minAge?: number; maxAge?: number }>(ctx.request);
  const minAge = Number(b.minAge), maxAge = Number(b.maxAge);
  if (!(minAge >= 18 && maxAge <= 35 && maxAge >= minAge)) fail('NEXO_INVALID_AGE_RANGE');
  await ctx.env.DB.prepare('UPDATE profile_private SET min_age = ?, max_age = ? WHERE user_id = ?').bind(minAge, maxAge, uid).run();
  return json({ ok: true });
});


// ---------------------------------------------------------------------------
// Zgody i powiadomienia
// ---------------------------------------------------------------------------

route('GET', '/api/zgody', async (ctx) => {
  const uid = await requireUser(ctx);
  const { results } = await ctx.env.DB.prepare('SELECT kind, version, granted_at FROM consents WHERE user_id = ? AND withdrawn_at IS NULL ORDER BY granted_at').bind(uid).all<{ kind: string; version: string; granted_at: string }>();
  return json(results.map((r) => ({ kind: r.kind, version: r.version, grantedAt: r.granted_at })));
});

route('POST', '/api/zgody/wycofaj', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const kind = String((await body<{ kind?: string }>(ctx.request)).kind ?? '');
  await db.prepare('UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND kind = ? AND withdrawn_at IS NULL').bind(ctx.now.toISOString(), uid, kind).run();
  if (kind === 'special_category') {
    await db.batch([
      db.prepare('DELETE FROM sensitive_attributes WHERE user_id = ?').bind(uid),
      db.prepare("UPDATE profiles SET status = 'paused', onboarding_step = 'profile' WHERE id = ? AND status IN ('active', 'onboarding')").bind(uid),
    ]);
  } else if (kind === 'terms' || kind === 'privacy') {
    await db.prepare("UPDATE profiles SET status = 'paused' WHERE id = ? AND status = 'active'").bind(uid).run();
  } else if (kind === 'push') {
    await db.batch([
      db.prepare('DELETE FROM push_tokens WHERE user_id = ?').bind(uid),
      db.prepare("DELETE FROM web_push WHERE kind = 'user' AND user_id = ?").bind(uid),
    ]);
  }
  return json({ ok: true });
});

route('POST', '/api/powiadomienia', async (ctx) => {
  const uid = await requireUser(ctx);
  const db = ctx.env.DB;
  const b = await body<{ token?: string | null; version?: string }>(ctx.request);
  const t = ctx.now.toISOString();
  await rememberLang(ctx, uid, null);
  if (b.token) {
    if (!(await hasConsent(db, uid, 'push'))) await db.prepare("INSERT INTO consents (user_id, kind, version, granted_at) VALUES (?, 'push', ?, ?)").bind(uid, String(b.version ?? 'szkic'), t).run();
    await db.prepare('INSERT INTO push_tokens (user_id, token, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(uid, String(b.token).slice(0, 300), t).run();
  } else {
    await db.batch([
      db.prepare("UPDATE consents SET withdrawn_at = ? WHERE user_id = ? AND kind = 'push' AND withdrawn_at IS NULL").bind(t, uid),
      db.prepare('DELETE FROM push_tokens WHERE user_id = ?').bind(uid),
    ]);
  }
  return json({ ok: true });
});
