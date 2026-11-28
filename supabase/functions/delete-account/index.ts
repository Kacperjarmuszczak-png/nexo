// POST – trwałe usunięcie konta zalogowanej osoby (zdjęcia, dane, konto auth).
import { adminClient, deleteUserCompletely, json, preflight, userIdFrom } from '../_shared/deno/client.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  const admin = adminClient();
  const uid = await userIdFrom(req, admin);
  if (!uid) return json({ error: 'unauthorized' }, 401);
  await deleteUserCompletely(admin, uid, 'self');
  return json({ ok: true });
});
