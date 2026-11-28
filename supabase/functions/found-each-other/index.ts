// POST {matchId} – druga osoba z pary potwierdza „Znaleźliśmy się” → oba konta są usuwane.
import { adminClient, deleteUserCompletely, json, preflight, userIdFrom } from '../_shared/deno/client.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const uid = await userIdFrom(req, admin);
  if (!uid) return json({ error: 'unauthorized' }, 401);
  const { matchId } = await req.json().catch(() => ({}));

  const { data: m } = await admin.from('matches').select('user_a, user_b, status, found_request_by').eq('id', matchId).maybeSingle();
  if (!m || ![m.user_a, m.user_b].includes(uid)) return json({ error: 'not_member' }, 403);
  const other = m.user_a === uid ? m.user_b : m.user_a;
  // Potwierdzić może tylko osoba, która NIE wysłała propozycji.
  if (m.status !== 'active' || m.found_request_by !== other) return json({ error: 'not_requested_by_partner' }, 409);

  await deleteUserCompletely(admin, other, 'found_each_other');
  await deleteUserCompletely(admin, uid, 'found_each_other');
  return json({ ok: true });
});
