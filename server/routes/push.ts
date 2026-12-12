import { hasConsent, requireUser, route } from '../core';
import { body, fail, json } from '../lib';
import { type Ctx } from '../types';
import { notify, notifyUsers, validSubscription, vapidKeys } from '../webpush';
import { requireAdmin } from './panel';
import { requireTester } from './testers';

// ---------------------------------------------------------------------------
// Powiadomienia na telefon przez przeglądarkę (Web Push, 5.12.2026): testerzy dostają wiadomości moderatora
// z czatu, właściciel (panel) – wiadomości testerów, nowe zapisy, zgłoszenia błędów, zgłoszone osoby i selfie.
// subscription: obiekt PushSubscription z przeglądarki (toJSON), null = wyłącz na tym urządzeniu.
// ---------------------------------------------------------------------------

route('GET', '/api/push/klucz', async (ctx) => json({ key: (await vapidKeys(ctx.env.DB)).publicKey }));
export async function savePush(ctx: Ctx, kind: 'tester' | 'admin' | 'user', testerId: number | null, userId: string | null = null) {
  const b = await body<{ subscription?: Parameters<typeof validSubscription>[0]; endpoint?: string; test?: boolean }>(ctx.request);
  const db = ctx.env.DB;
  // próbne powiadomienie (jak na stronie fotograficznej): na urządzenia tego testera albo właściciela, z odpowiedzią usługi push
  if (b.test && kind === 'user') {
    const results = await notifyUsers(ctx, [userId!], (lang) => lang === 'es'
      ? { title: 'Nexo · notificación de prueba', body: 'Así se verán las notificaciones en este teléfono. ✨', url: '/me' }
      : { title: 'Nexo · próbne powiadomienie', body: 'Tak będą wyglądać powiadomienia na tym telefonie. ✨', url: '/me' });
    return json({ sent: results.filter((r) => r.status >= 200 && r.status < 300).length, results });
  }
  if (b.test) {
    const results = await notify(ctx, kind, { title: 'Nexo · próbne powiadomienie', body: 'Tak będą wyglądać powiadomienia na tym telefonie. ✨', url: kind === 'admin' ? '/admin' : '/testy' },
      kind === 'tester' ? { onlyTester: testerId! } : {});
    return json({ sent: results.filter((r) => r.status >= 200 && r.status < 300).length, results });
  }
  if (b.subscription === null || b.subscription === undefined) {
    if (typeof b.endpoint === 'string') await db.prepare('DELETE FROM web_push WHERE endpoint = ? AND kind = ?').bind(b.endpoint, kind).run();
    return json({ ok: true, on: false });
  }
  const sub = validSubscription(b.subscription);
  if (!sub) fail('NEXO_PUSH_INVALID');
  // konto randkowe: zgoda na powiadomienia jak przy tokenie aplikacji natywnej (/api/powiadomienia)
  if (kind === 'user' && !(await hasConsent(db, userId!, 'push'))) {
    await db.prepare("INSERT INTO consents (user_id, kind, version, granted_at) VALUES (?, 'push', 'web', ?)").bind(userId, ctx.now.toISOString()).run();
  }
  await db.prepare(`INSERT INTO web_push (endpoint, kind, tester_id, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint, kind) DO UPDATE SET tester_id = excluded.tester_id, user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`)
    .bind(sub!.endpoint, kind, testerId, userId, sub!.p256dh, sub!.auth, ctx.now.toISOString()).run();
  return json({ ok: true, on: true });
}
route('POST', '/api/tester/push', async (ctx) => savePush(ctx, 'tester', (await requireTester(ctx)).id));
// Konta randkowe w wersji webowej (12.12.2026): Ustawienia → „Powiadomienia”. Ta sama przeglądarka po zmianie konta przechodzi na nowe konto.
route('POST', '/api/powiadomienia/web', async (ctx) => savePush(ctx, 'user', null, await requireUser(ctx)));
route('POST', '/api/panel/push', async (ctx) => {
  await requireAdmin(ctx);
  return savePush(ctx, 'admin', null);
});
