// POST {matchId} – po obopólnym zatwierdzeniu powiadamia drugą osobę o nowej Iskrze.
import { adminClient, json, preflight, sendPush, userIdFrom } from '../_shared/deno/client.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const uid = await userIdFrom(req, admin);
  if (!uid) return json({ error: 'unauthorized' }, 401);
  const { matchId } = await req.json().catch(() => ({}));
  const { data: m } = await admin.from('matches').select('user_a, user_b, created_at').eq('id', matchId).maybeSingle();
  if (!m || ![m.user_a, m.user_b].includes(uid)) return json({ error: 'not_member' }, 403);
  if (Date.now() - new Date(m.created_at).getTime() > 10 * 60 * 1000) return json({ ok: true, skipped: true });
  const other = m.user_a === uid ? m.user_b : m.user_a;
  await sendPush(admin, [other], 'Iskra! ✨', 'Ktoś, kto ma podobnie, też Cię zatwierdził. Ustalcie zasady rozmowy.', { screen: 'spark', matchId });
  return json({ ok: true });
});
