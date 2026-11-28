// Wspólne narzędzia Edge Functions (Deno). Nie importować w aplikacji.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Zwraca id zalogowanej osoby z nagłówka Authorization albo null. */
export async function userIdFrom(req: Request, admin: SupabaseClient): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

/** Obsługa CORS + wymuszenie POST. */
export function preflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  return null;
}

/** Wysyłka powiadomień przez Expo Push API. Błędy logujemy bez treści i bez danych osobowych. */
export async function sendPush(admin: SupabaseClient, userIds: string[], title: string, body: string, data: Record<string, unknown> = {}) {
  if (userIds.length === 0) return;
  const { data: tokens } = await admin.from('push_tokens').select('token').in('user_id', userIds);
  const messages = (tokens ?? []).map((t: { token: string }) => ({ to: t.token, title, body, data, sound: 'default' }));
  for (let i = 0; i < messages.length; i += 100) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
    if (!res.ok) console.error('push_failed', res.status);
  }
}

/** Usuwa wszystkie pliki osoby z bucketu photos, a potem konto auth (kaskada czyści dane w public.*). */
export async function deleteUserCompletely(admin: SupabaseClient, userId: string, reason: 'self' | 'found_each_other') {
  const { data: files } = await admin.storage.from('photos').list(userId, { limit: 1000 });
  if (files && files.length > 0) {
    await admin.storage.from('photos').remove(files.map((f: { name: string }) => `${userId}/${f.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
  await admin.from('deletion_log').insert({ reason });
}
