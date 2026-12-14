/**
 * @jest-environment node
 */
/** Backend Cloudflare (server/app.ts) na prawdziwym SQLite – odpowiednik dawnego scenariusza SQL. */
import { handle, pushText, weeklyText } from '../server/app';
import { resetSchemaFlag } from '../server/db';
import { normalizeAccessCode, normalizeCode } from '../server/lib';
import { b64url, fromB64url } from '../server/webpush';
import type { Env } from '../server/types';
import { fakeD1, fakeR2 } from './cloudflare';

let env: Env;
let now = new Date('2026-12-01T10:00:00Z');
const pending: Promise<unknown>[] = [];

async function call(method: string, path: string, opts: { token?: string; body?: unknown; admin?: string; raw?: ArrayBuffer; ip?: string; tester?: string; lang?: string } = {}) {
  const headers: Record<string, string> = { 'CF-Connecting-IP': opts.ip ?? '1.1.1.1' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.admin !== undefined) headers['X-Admin-Key'] = opts.admin;
  if (opts.tester !== undefined) headers['X-Tester-Token'] = opts.tester;
  if (opts.lang !== undefined) headers['X-Nexo-Lang'] = opts.lang;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await handle(new Request(`https://nexo.test${path}`, {
    method, headers, body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  }), env, (p) => pending.push(p), now);
  await Promise.all(pending.splice(0));
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

/** Pełna rejestracja aktywnego konta. */
async function register(name: string, gender: string, seeking: string[], answers = [1, 1, 2, 0, 4, 3, 1, 1, 1, 2]) {
  const { data } = await call('POST', '/api/konto/nowe', { ip: `10.0.0.${name.length}` });
  const t = data.token as string;
  expect((await call('POST', '/api/wiek', { token: t, body: { birthdate: '1998-05-05', specialCategory: true, ageDeclaration: true, version: 'v1' } })).status).toBe(200);
  expect((await call('POST', '/api/profil', { token: t, body: { displayName: name, bio: '', city: 'Gdańsk', gender, seeking, minAge: 18, maxAge: 35 } })).status).toBe(200);
  expect((await call('POST', '/api/quiz', { token: t, body: { answers, tags: ['góry'] } })).status).toBe(200);
  expect((await call('POST', '/api/jak-to-dziala', { token: t })).status).toBe(200);
  return { token: t, code: data.code as string, id: (await call('GET', '/api/ja', { token: t })).data.id as string };
}

beforeEach(() => {
  resetSchemaFlag();
  now = new Date('2026-12-01T10:00:00Z');
  env = { DB: fakeD1(), ZDJECIA: fakeR2(), CODE_PEPPER: 'pieprz-testowy', ATTR_KEY: 'klucz-testowy', ADMIN_KEY: 'haslo-panelu' };
});
// Większość testów zakłada konta bez zaproszeń – rejestracja otwarta (osobny test sprawdza zamkniętą).
beforeEach(async () => {
  await call('POST', '/api/panel/rejestracja', { admin: 'haslo-panelu', body: { open: true }, ip: '127.0.0.9' });
});

describe('konto i logowanie kodem', () => {
  it('nowe konto daje kod, którym można się zalogować; zły kod nie wpuszcza', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    expect(data.code).toMatch(/^NEXO-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect((await call('GET', '/api/ja', { token: data.token })).data).toMatchObject({ status: 'onboarding', onboardingStep: 'age' });
    // kod można wpisać małymi literami i bez myślników
    const login = await call('POST', '/api/konto/wejdz', { body: { code: data.code.toLowerCase().replace(/-/g, ' ') } });
    expect(login.status).toBe(200);
    expect((await call('GET', '/api/ja', { token: login.data.token })).status).toBe(200);
    expect((await call('POST', '/api/konto/wejdz', { body: { code: 'NEXO-AAAA-BBBB-CCCC' } })).data.blad).toBe('NEXO_INVALID_CODE');
    expect((await call('GET', '/api/ja')).status).toBe(401);
  });

  it('po 8 błędnych kodach adres jest blokowany', async () => {
    for (let i = 0; i < 8; i++) await call('POST', '/api/konto/wejdz', { body: { code: 'zly' }, ip: '9.9.9.9' });
    expect((await call('POST', '/api/konto/wejdz', { body: { code: 'zly' }, ip: '9.9.9.9' })).data.blad).toBe('NEXO_LIMIT');
    // kod testerów wpisany w logowanie: podpowiedź zamiast blokady, nawet na zablokowanym adresie
    expect((await call('POST', '/api/konto/wejdz', { body: { code: 'NEXO-DOST-AB2C-DE3F' }, ip: '9.9.9.9' })).data.blad).toBe('NEXO_ACCESS_ON_LOGIN');
  });

  it('nowy kod unieważnia stary i inne sesje', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    const fresh = await call('POST', '/api/konto/nowy-kod', { token: data.token });
    expect((await call('GET', '/api/ja', { token: data.token })).status).toBe(401);
    expect((await call('GET', '/api/ja', { token: fresh.data.token })).status).toBe(200);
    expect((await call('POST', '/api/konto/wejdz', { body: { code: data.code } })).status).toBe(401);
    expect((await call('POST', '/api/konto/wejdz', { body: { code: fresh.data.code } })).status).toBe(200);
  });

  it('normalizacja kodu', () => {
    expect(normalizeCode(' nexo-abcd efgh-jkmn ')).toBe('NEXO-ABCD-EFGH-JKMN');
    expect(normalizeCode('abcdefghjkmn')).toBe('NEXO-ABCD-EFGH-JKMN');
    expect(normalizeCode('za-krotki')).toBe('');
    // kod testerów: z dopiskiem „NEXO-” (skopiowany obok kodu konta) też przechodzi
    expect(normalizeAccessCode('NEXO-DOST-AB2C-DE3F')).toBe('DOST-AB2C-DE3F');
    expect(normalizeAccessCode('dost ab2c de3f')).toBe('DOST-AB2C-DE3F');
    expect(normalizeAccessCode('AB2CDE3F')).toBe('DOST-AB2C-DE3F');
  });
});

describe('rejestracja', () => {
  it('wiek 18–35, zgody, płeć zaszyfrowana', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    const t = data.token;
    expect((await call('POST', '/api/wiek', { token: t, body: { birthdate: '2010-01-01', specialCategory: true, ageDeclaration: true } })).data.blad).toBe('NEXO_UNDERAGE');
    expect((await call('POST', '/api/wiek', { token: t, body: { birthdate: '1980-01-01', specialCategory: true, ageDeclaration: true } })).data.blad).toBe('NEXO_TOO_OLD');
    expect((await call('POST', '/api/wiek', { token: t, body: { birthdate: '1998-01-01', specialCategory: false, ageDeclaration: true } })).data.blad).toBe('NEXO_CONSENT_REQUIRED');
    await call('POST', '/api/wiek', { token: t, body: { birthdate: '1998-01-01', specialCategory: true, ageDeclaration: true } });
    expect((await call('POST', '/api/profil', { token: t, body: { displayName: 'A', gender: 'kot', seeking: ['kobieta'], minAge: 18, maxAge: 35 } })).data.blad).toBe('NEXO_INVALID_GENDER');
    expect((await call('POST', '/api/profil', { token: t, body: { displayName: 'A', gender: 'kobieta', seeking: ['kobieta'], minAge: 18, maxAge: 40 } })).data.blad).toBe('NEXO_INVALID_AGE_RANGE');
    await call('POST', '/api/profil', { token: t, body: { displayName: 'AlaB22', gender: 'kobieta', seeking: ['mezczyzna', 'kobieta'], minAge: 20, maxAge: 30 } });
    const raw = await env.DB!.prepare('SELECT gender_enc, seeking_enc FROM sensitive_attributes').first<{ gender_enc: string; seeking_enc: string }>();
    expect(raw!.gender_enc).not.toContain('kobieta');
    expect((await call('GET', '/api/ja', { token: t })).data).toMatchObject({ gender: 'kobieta', seeking: ['kobieta', 'mezczyzna'], minAge: 20, onboardingStep: 'quiz' });
    // wycofanie zgody art. 9 kasuje dane wrażliwe
    await call('POST', '/api/zgody/wycofaj', { token: t, body: { kind: 'special_category' } });
    expect((await call('GET', '/api/ja', { token: t })).data).toMatchObject({ gender: null, onboardingStep: 'profile' });
  });
});

describe('dopasowania, iskra, czat, moderacja', () => {
  it('Oczekujące po kropli: pierwsza osoba od razu, druga po godzinie, potem co 10 minut', async () => {
    const ola = await register('OlaW21', 'kobieta', ['mezczyzna']);
    for (const n of ['Kuba', 'Adam', 'Piotr', 'Jan']) await register(n, 'mezczyzna', ['kobieta']);
    const names = async () => (await call('GET', '/api/oczekujace', { token: ola.token })).data.length as number;
    expect(await names()).toBe(1);
    now = new Date(now.getTime() + 30 * 60000);
    expect(await names()).toBe(1);
    now = new Date(now.getTime() + 31 * 60000);
    expect(await names()).toBe(2);
    now = new Date(now.getTime() + 5 * 60000);
    expect(await names()).toBe(2);
    now = new Date(now.getTime() + 5 * 60000);
    expect(await names()).toBe(3);
    now = new Date(now.getTime() + 10 * 60000);
    expect(await names()).toBe(4);
  });

  it('Oczekujące: najwyżej 10 czekających; brak reakcji wstrzymuje, decyzje zwalniają miejsce (bez limitu dziennego)', async () => {
    now = new Date('2026-12-01T08:00:00Z');
    const ola = await register('OlaW21', 'kobieta', ['mezczyzna']);
    const men = ['Adam', 'Bartek', 'Cezary', 'Darek', 'Emil', 'Filip', 'Grzegorz', 'Henryk', 'Igor', 'Jan', 'Karol', 'Leon', 'Marek', 'Nikodem'];
    for (const n of men) await register(n, 'mezczyzna', ['kobieta']);
    const pend = async () => (await call('GET', '/api/oczekujace', { token: ola.token })).data as { id: string }[];
    expect(await pend()).toHaveLength(1);
    now = new Date(now.getTime() + 60 * 60000);
    for (let i = 0; i < 20; i++) { await pend(); now = new Date(now.getTime() + 10 * 60000); }
    const list = await pend();
    expect(list).toHaveLength(10); // bez reakcji Nexo nie dokłada ponad 10
    // każda decyzja zwalnia miejsce – tego samego dnia przychodzą kolejne (razem ponad 10)
    for (const c of list.slice(0, 5)) await call('POST', '/api/decyzja', { token: ola.token, body: { userId: c.id, decision: 'reject' } });
    expect(await pend()).toHaveLength(6);
    for (let i = 0; i < 3; i++) { now = new Date(now.getTime() + 10 * 60000); await pend(); }
    expect(await pend()).toHaveLength(9);
  });

  it('pełny scenariusz dwóch osób', async () => {
    const ola = await register('OlaW21', 'kobieta', ['mezczyzna']);
    const kuba = await register('Kuba', 'mezczyzna', ['kobieta']);
    const ewa = await register('Ewa', 'kobieta', ['kobieta']);
    // karencja nowych kont jest na czas testów wyłączona – propozycje od razu
    const pend = (await call('GET', '/api/oczekujace', { token: ola.token })).data;
    expect(pend.map((c: { name: string }) => c.name)).toEqual(['Kuba']); // Ewa szuka kobiet – nie pasuje
    expect(pend[0]).toMatchObject({ age: 28, city: 'Gdańsk' });
    // przegląd w tle (przy ruchu na stronie) dał już Kubie Olę w Oczekujących, więc Odkrywaj jej nie dubluje
    expect((await call('GET', '/api/oczekujace', { token: kuba.token })).data.map((c: { id: string }) => c.id)).toEqual([ola.id]);
    expect((await call('GET', '/api/odkrywaj', { token: kuba.token })).data).toEqual([]);
    // obopólne „tak” = iskra
    expect((await call('POST', '/api/decyzja', { token: ola.token, body: { userId: kuba.id, decision: 'approve' } })).data.matchId).toBeNull();
    const { matchId } = (await call('POST', '/api/decyzja', { token: kuba.token, body: { userId: ola.id, decision: 'approve' } })).data;
    expect(matchId).toBeTruthy();
    expect((await call('POST', '/api/decyzja', { token: ewa.token, body: { userId: ola.id, decision: 'approve' } })).data.blad).toBe('NEXO_NOT_SUGGESTED');
    // bez ustalania zasad: czat działa od razu po obopólnym „tak”
    const sparks = (await call('GET', '/api/iskry', { token: kuba.token })).data;
    expect(sparks[0]).toMatchObject({ name: 'OlaW21', status: 'active' });
    expect(sparks[0]).not.toHaveProperty('rules');
    expect((await call('POST', '/api/zasady', { token: ola.token, body: { matchId, tempo: 'powoli' } })).status).toBe(404);
    expect((await call('POST', '/api/wiadomosci', { token: ola.token, body: { matchId, body: 'Cześć! Też lubisz góry?' } })).status).toBe(200);
    // bez limitu wiadomości
    for (let i = 0; i < 30; i++) await call('POST', '/api/wiadomosci', { token: ola.token, body: { matchId, body: `msg ${i}` } });
    const msgs = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: kuba.token })).data;
    expect(msgs).toHaveLength(31);
    expect((await call('GET', `/api/wiadomosci?match=${matchId}&po=${msgs[29].id}`, { token: kuba.token })).data).toHaveLength(1);
    expect((await call('GET', `/api/wiadomosci?match=${matchId}`, { token: ewa.token })).data.blad).toBe('NEXO_NOT_MEMBER');
    // obraźliwa wiadomość: ukryta, konto zawieszone, sprawa w panelu
    await call('POST', '/api/wiadomosci', { token: kuba.token, body: { matchId, body: 's p i e r d a l a j' } });
    expect((await call('GET', `/api/wiadomosci?match=${matchId}`, { token: ola.token })).data).toHaveLength(31);
    expect((await call('GET', '/api/ja', { token: kuba.token })).data.status).toBe('suspended');
    const queue = (await call('GET', '/api/panel/moderacja', { admin: 'haslo-panelu' })).data;
    expect(queue[0]).toMatchObject({ source: 'auto', status: 'open', userName: 'Kuba', matchedTerms: ['spierdalaj'] });
    await call('POST', '/api/panel/moderacja', { admin: 'haslo-panelu', body: { id: queue[0].id, decision: 'cleared', notes: 'ostrzeżenie' } });
    expect((await call('GET', '/api/ja', { token: kuba.token })).data.status).toBe('active');
    expect((await call('POST', '/api/panel/moderacja', { admin: 'haslo-panelu', body: { id: queue[0].id, decision: 'banned' } })).data.blad).toBe('NEXO_QUEUE_ITEM_NOT_OPEN');
    // zgłoszenie: blokada, zamknięta iskra, zawieszenie
    await call('POST', '/api/zglos', { token: ola.token, body: { userId: kuba.id, matchId, reason: 'nekanie', details: 'Pisze mimo prośby' } });
    expect((await call('GET', '/api/iskry', { token: ola.token })).data).toEqual([]);
    expect((await call('GET', '/api/ja', { token: kuba.token })).data.status).toBe('suspended');
    const q2 = (await call('GET', '/api/panel/moderacja', { admin: 'haslo-panelu' })).data;
    expect(q2[0]).toMatchObject({ source: 'report', reason: 'nekanie', reporterName: 'OlaW21', details: 'Pisze mimo prośby' });
    await call('POST', '/api/panel/moderacja', { admin: 'haslo-panelu', body: { id: q2[0].id, decision: 'banned' } });
    expect((await call('GET', '/api/ja', { token: kuba.token })).data.status).toBe('banned');
    // usunięcie konta czyści dane
    await call('POST', '/api/konto/usun', { token: ola.token });
    expect((await call('GET', '/api/ja', { token: ola.token })).status).toBe(401);
    for (const t of ['matches', 'messages', 'consents', 'sensitive_attributes', 'profile_private']) {
      const n = await env.DB!.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${t === 'matches' ? "user_a = ? OR user_b = ?" : t === 'messages' ? 'sender_id = ? OR sender_id = ?' : 'user_id = ? OR user_id = ?'}`).bind(ola.id, ola.id).first<{ n: number }>();
      expect([t, n!.n]).toEqual([t, 0]);
    }
  });

  it('zainteresowania: do 10', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    const tags = ['książki', 'góry', 'morze', 'kino', 'seriale', 'gotowanie', 'psy', 'koty', 'kawa', 'jazz', 'rock', 'anime'];
    await call('POST', '/api/quiz', { token: data.token, body: { answers: [1, 1, 2, 0, 4, 3, 1, 1, 1, 2], tags } });
    expect((await call('GET', '/api/ja', { token: data.token })).data.tags).toEqual(tags.slice(0, 10));
  });

  it('gust: zapis, walidacja, wpływ na wynik i lista pasujących cech na karcie', async () => {
    const ola = await register('OlaW21', 'kobieta', ['mezczyzna']);
    const kuba = await register('Kuba', 'mezczyzna', ['kobieta']);
    await call('POST', '/api/gust', { token: kuba.token, body: { looks: { oczy: 'zielone', zarost: 'broda', nieznane: 'x', wzrost: 'olbrzym' }, lookPrefs: {} } });
    await call('POST', '/api/gust', { token: ola.token, body: { looks: { oczy: 'piwne' }, lookPrefs: { oczy: ['zielone', 'niebieskie'], zarost: ['broda'], wzrost: ['wysoki'] } } });
    expect((await call('GET', '/api/ja', { token: kuba.token })).data.looks).toEqual({ oczy: 'zielone', zarost: 'broda' });
    // wypełniony gust podnosi „Twój typ poznany w X%” (bez żadnych decyzji)
    expect((await call('GET', '/api/ja', { token: ola.token })).data.confidence).toBeGreaterThan(0);
    expect((await call('GET', '/api/ja', { token: ola.token })).data.lookPrefs).toEqual({ oczy: ['zielone', 'niebieskie'], zarost: ['broda'], wzrost: ['wysoki'] });
    const card = (await call('GET', '/api/odkrywaj', { token: ola.token })).data[0] ?? (await call('GET', '/api/oczekujace', { token: ola.token })).data[0];
    expect(card).toMatchObject({ name: 'Kuba', looksMatched: ['Oczy', 'Zarost'] });
  });

  it('cofnięcie ostatniej decyzji: osoba wraca do propozycji; nie po iskrze i nie starszej decyzji', async () => {
    const a = await register('Ania', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    expect((await call('GET', '/api/oczekujace', { token: a.token })).data.map((c: { id: string }) => c.id)).toContain(b.id);
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'reject' } });
    expect((await call('GET', '/api/oczekujace', { token: a.token })).data.map((c: { id: string }) => c.id)).not.toContain(b.id);
    expect((await call('POST', '/api/cofnij', { token: a.token, body: { userId: b.id } })).status).toBe(200);
    expect((await call('GET', '/api/oczekujace', { token: a.token })).data.map((c: { id: string }) => c.id)).toContain(b.id);
    // drugi raz nie ma już czego cofać
    expect((await call('POST', '/api/cofnij', { token: a.token, body: { userId: b.id } })).data.blad).toBe('NEXO_UNDO_NONE');
    // po iskrze cofnąć się nie da
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } });
    expect((await call('POST', '/api/cofnij', { token: b.token, body: { userId: a.id } })).data.blad).toBe('NEXO_UNDO_MATCHED');
  });

  it('gust: wszystko, co zaznaczono (także „Bez znaczenia” = wszystkie odpowiedzi), wraca po ponownym wczytaniu', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const looks = { oczy: 'niebieskie', wlosy: 'blond', wzrost: 'sredni', okulary: 'nie' };
    const lookPrefs = { oczy: ['niebieskie', 'zielone', 'szare', 'piwne', 'brazowe'], wlosy: ['blond', 'rude'], okulary: ['tak', 'nie'], zarost: ['broda'] };
    await call('POST', '/api/gust', { token: a.token, body: { looks, lookPrefs } });
    const me = (await call('GET', '/api/ja', { token: a.token })).data;
    expect(me.looks).toEqual(looks);
    expect(me.lookPrefs).toEqual(lookPrefs);
  });

  it('„Znaleźliśmy się”: obie osoby potwierdzają przejście na Instagram/Messengera, konta zostają', async () => {
    const a = await register('Ania', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } })).data;
    expect((await call('POST', '/api/znalezlismy', { token: a.token, body: { matchId, action: 'propose', app: 'tiktok' } })).data.blad).toBe('NEXO_INVALID_ACTION');
    await call('POST', '/api/znalezlismy', { token: a.token, body: { matchId, action: 'propose', app: 'instagram' } });
    // proponująca osoba nie może sama potwierdzić
    expect((await call('POST', '/api/znalezlismy', { token: a.token, body: { matchId, action: 'confirm' } })).data.blad).toBe('NEXO_NOT_REQUESTED');
    expect((await call('GET', '/api/iskry', { token: b.token })).data[0]).toMatchObject({ foundRequestBy: a.id, foundApp: 'instagram', foundConfirmed: false });
    expect((await call('POST', '/api/znalezlismy', { token: b.token, body: { matchId, action: 'confirm' } })).status).toBe(200);
    expect((await call('GET', '/api/iskry', { token: a.token })).data[0]).toMatchObject({ foundApp: 'instagram', foundConfirmed: true, status: 'active' });
    // konta zostają, rozmowa dalej działa
    expect((await env.DB!.prepare('SELECT COUNT(*) AS n FROM profiles').first<{ n: number }>())!.n).toBe(2);
    expect((await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Mój Instagram: @bartek' } })).status).toBe(200);
    // cofnięcie czyści propozycję
    await call('POST', '/api/znalezlismy', { token: a.token, body: { matchId, action: 'cancel' } });
    expect((await call('GET', '/api/iskry', { token: b.token })).data[0]).toMatchObject({ foundRequestBy: null, foundApp: null, foundConfirmed: false });
  });

  it('nieprzeczytane: nowa para = 1, wiadomości drugiej osoby, „przeczytane” zeruje licznik', async () => {
    const a = await register('Celina', 'kobieta', ['mezczyzna']);
    const b = await register('Dawid', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } })).data;
    const unread = async (t: string) => (await call('GET', '/api/iskry', { token: t })).data.find((x: { matchId: string }) => x.matchId === matchId).unread;
    expect(await unread(a.token)).toBe(1);
    expect(await unread(b.token)).toBe(1);
    // otwarcie pustej rozmowy kasuje „nową parę”
    await call('POST', '/api/przeczytane', { token: a.token, body: { matchId } });
    expect(await unread(a.token)).toBe(0);
    for (const t of ['Hej!', 'Co słychać?']) await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: t } });
    expect(await unread(a.token)).toBe(2);
    // własne wiadomości się nie liczą
    expect(await unread(b.token)).toBe(0);
    await call('POST', '/api/przeczytane', { token: a.token, body: { matchId } });
    expect(await unread(a.token)).toBe(0);
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Jesteś?' } });
    expect(await unread(a.token)).toBe(1);
    expect((await call('POST', '/api/przeczytane', { token: (await register('Ewa', 'kobieta', ['mezczyzna'])).token, body: { matchId } })).data.blad).toBe('NEXO_NOT_MEMBER');
  });

  it('zdjęcie: tylko JPEG, podpisany adres, stare zdjęcie usuwane', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    expect((await call('POST', '/api/zdjecie', { token: data.token, raw: new Uint8Array(200).buffer })).data.blad).toBe('NEXO_INVALID_PHOTO');
    await call('POST', '/api/zdjecie', { token: data.token, raw: jpeg.buffer });
    await call('POST', '/api/zdjecie', { token: data.token, raw: jpeg.buffer });
    expect((env.ZDJECIA as ReturnType<typeof fakeR2>).files.size).toBe(1);
    const url: string = (await call('GET', '/api/ja', { token: data.token })).data.photoUrl;
    expect(url).toMatch(/^\/api\/zdjecie\//);
    const ok = await handle(new Request(`https://nexo.test${url}`), env, () => undefined, now);
    expect(ok.status).toBe(200);
    expect((await handle(new Request(`https://nexo.test${url.replace(/s=\w+/, 's=zly-podpis')}`), env, () => undefined, now)).status).toBe(403);
  });
});

describe('zamknięte testy: jeden wspólny kod dla testerów', () => {
  it('bez kodu nie da się założyć konta; wspólny kod działa wiele razy; panel widzi konta; nowy kod unieważnia stary', async () => {
    const { data } = await call('POST', '/api/konto/nowe');
    await call('POST', '/api/panel/rejestracja', { admin: 'haslo-panelu', body: { open: false } });
    expect((await call('GET', '/api/rejestracja')).data).toEqual({ open: false });
    expect((await call('POST', '/api/konto/nowe')).data.blad).toBe('NEXO_ACCESS_REQUIRED');
    expect((await call('POST', '/api/konto/nowe', { body: { access: 'DOST-AAAA-BBBB' } })).data.blad).toBe('NEXO_ACCESS_INVALID');
    expect((await call('GET', '/api/panel/kod-testow', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    const info = (await call('GET', '/api/panel/kod-testow', { admin: 'haslo-panelu' })).data;
    expect(info.code).toMatch(/^DOST-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(info).toMatchObject({ count: 0, total: 1, accounts: [] });
    // ten sam kod przy kolejnym wejściu do panelu
    expect((await call('GET', '/api/panel/kod-testow', { admin: 'haslo-panelu' })).data.code).toBe(info.code);
    // kod działa wiele razy (małe litery, bez myślników też)
    const tt = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'MartaK24', device: 'iPhone 15', platform: 'ios', consent: true } })).data.token;
    const first = (await call('POST', '/api/konto/nowe', { tester: tt, body: { access: info.code.toLowerCase().replace(/-/g, ' ') } })).data;
    expect(first.code).toMatch(/^NEXO-/);
    expect((await call('POST', '/api/konto/nowe', { body: { access: info.code }, ip: '2.2.2.2' })).data.code).toMatch(/^NEXO-/);
    await call('POST', '/api/profil', { token: first.token, body: { displayName: 'Marta K', bio: '', city: 'Gdańsk', gender: 'kobieta', seeking: ['mezczyzna'], minAge: 18, maxAge: 35 } });
    const after = (await call('GET', '/api/panel/kod-testow', { admin: 'haslo-panelu' })).data;
    expect(after).toMatchObject({ count: 2, total: 3 });
    expect(after.accounts.map((x: { testerName: string | null }) => x.testerName).sort()).toEqual(['MartaK24', null].sort());
    // osoba z zapisów: w panelu „ma konto” (konto założone z przepustką z /testy)
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0]).toMatchObject({ name: 'MartaK24', joined: true, status: 'aktywny' });
    expect((await call('GET', '/api/tester/czat', { tester: tt })).data.joined).toBe(true);
    // nowy kod: stary nie działa, konta zostają
    const renewed = (await call('POST', '/api/panel/kod-testow', { admin: 'haslo-panelu' })).data;
    expect(renewed.code).not.toBe(info.code);
    expect(renewed.count).toBe(2);
    expect((await call('POST', '/api/konto/nowe', { body: { access: info.code }, ip: '3.3.3.3' })).data.blad).toBe('NEXO_ACCESS_INVALID');
    expect((await call('POST', '/api/konto/nowe', { body: { access: renewed.code }, ip: '3.3.3.3' })).status).toBe(200);
    // istniejące konto loguje się normalnie; po otwarciu rejestracji kod niepotrzebny
    expect((await call('POST', '/api/konto/wejdz', { body: { code: data.code } })).status).toBe(200);
    await call('POST', '/api/panel/rejestracja', { admin: 'haslo-panelu', body: { open: true } });
    expect((await call('POST', '/api/konto/nowe', { ip: '4.4.4.4' })).status).toBe(200);
  });

  it('tester zalogowany w aplikacji, który wchodzi na /testy, łączy konto z zapisem', async () => {
    const tt = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'Pixel', platform: 'android', consent: true } })).data.token;
    const acc = (await call('POST', '/api/konto/nowe')).data;
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0].joined).toBe(false);
    await handle(new Request('https://nexo.test/api/tester/czat', { headers: { 'X-Tester-Token': tt, Authorization: `Bearer ${acc.token}` } }), env, () => undefined, now);
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0].joined).toBe(true);
  });
});

describe('wspólny czat testerów', () => {
  it('wszyscy zapisani i moderator piszą w jednej rozmowie i widzą każdą wiadomość', async () => {
    const marta = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'MartaK24', device: 'iPhone 15', platform: 'ios', consent: true } })).data.token;
    const piotr = (await call('POST', '/api/testy', { body: { password: 'tajne456', name: 'PiotrZ30', device: 'Pixel', platform: 'android', consent: true } })).data.token;
    expect((await call('GET', '/api/tester/czat', { tester: 'zla' })).data.blad).toBe('NEXO_TESTER_UNKNOWN');
    expect((await call('GET', '/api/tester/czat', { tester: marta })).data).toMatchObject({ name: 'MartaK24', joined: false, messages: [] });
    await call('POST', '/api/tester/czat', { tester: marta, body: { body: 'Kiedy start?' } });
    expect((await call('GET', '/api/panel/grupa', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { body: '1 stycznia!' } });
    await call('POST', '/api/tester/czat', { tester: piotr, body: { body: 'Super' } });
    const seenByPiotr = (await call('GET', '/api/tester/czat', { tester: piotr })).data.messages;
    expect(seenByPiotr.map((m: { author: string; body: string; mine: boolean }) => [m.author, m.body, m.mine])).toEqual([
      ['MartaK24', 'Kiedy start?', false], ['Nexo', '1 stycznia!', false], ['PiotrZ30', 'Super', true],
    ]);
    const panel = (await call('GET', '/api/panel/grupa', { admin: 'haslo-panelu' })).data;
    expect(panel.map((m: { mine: boolean }) => m.mine)).toEqual([false, true, false]);
    expect(JSON.stringify(panel)).not.toContain('token');
    // tylko nowsze wiadomości
    expect((await call('GET', `/api/tester/czat?po=${seenByPiotr[2].id}`, { tester: marta })).data.messages).toEqual([]);
    expect((await call('POST', '/api/tester/czat', { tester: marta, body: { body: '  ' } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    // moderacja czatu: usunięcie wiadomości u wszystkich i wyciszenie osoby (czyta, nie pisze)
    const superMsg = panel.find((m: { body: string }) => m.body === 'Super');
    expect(superMsg.testerId).toBeGreaterThan(0);
    expect((await call('POST', '/api/panel/grupa/usun', { admin: 'zle', body: { id: superMsg.id } })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    await call('POST', '/api/panel/grupa/usun', { admin: 'haslo-panelu', body: { id: superMsg.id } });
    expect((await call('GET', '/api/tester/czat', { tester: marta })).data.messages.map((m: { body: string }) => m.body)).toEqual(['Kiedy start?', '1 stycznia!']);
    expect((await call('POST', '/api/panel/grupa/usun', { admin: 'haslo-panelu', body: { id: superMsg.id } })).status).toBe(404);
    await call('POST', '/api/panel/testerzy/wycisz', { admin: 'haslo-panelu', body: { id: superMsg.testerId, muted: true } });
    expect((await call('POST', '/api/tester/czat', { tester: piotr, body: { body: 'Halo?' } })).data.blad).toBe('NEXO_TESTER_MUTED');
    expect((await call('GET', '/api/tester/czat', { tester: piotr })).data).toMatchObject({ muted: true });
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data.find((t: { id: number }) => t.id === superMsg.testerId).muted).toBe(true);
    await call('POST', '/api/panel/testerzy/wycisz', { admin: 'haslo-panelu', body: { id: superMsg.testerId, muted: false } });
    expect((await call('POST', '/api/tester/czat', { tester: piotr, body: { body: 'Super' } })).status).toBe(200);
    // usunięcie Marty z zapisu: znika z listy i z czatu, jej przepustka przestaje działać
    const martaId = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data.find((t: { name: string }) => t.name === 'MartaK24').id;
    expect((await call('POST', '/api/panel/testerzy/usun', { admin: 'zle', body: { id: martaId } })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    await call('POST', '/api/panel/testerzy/usun', { admin: 'haslo-panelu', body: { id: martaId } });
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data.map((t: { name: string }) => t.name)).toEqual(['PiotrZ30']);
    expect((await call('GET', '/api/panel/grupa', { admin: 'haslo-panelu' })).data.map((m: { body: string }) => m.body)).toEqual(['1 stycznia!', 'Super']);
    expect((await call('GET', '/api/tester/czat', { tester: marta })).data.blad).toBe('NEXO_TESTER_UNKNOWN');
    expect((await call('POST', '/api/panel/testerzy/usun', { admin: 'haslo-panelu', body: { id: martaId } })).status).toBe(404);
  });
});

describe('rozmowy prywatne z testerami (7.12.2026)', () => {
  it('moderator pisze do jednej osoby, tylko ona to widzi i może odpisać', async () => {
    const A = 'haslo-panelu';
    const ola = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'Pixel', platform: 'android', consent: true } })).data.token;
    const ewa = (await call('POST', '/api/testy', { body: { password: 'tajne456', name: 'EwaK22', device: 'iPhone', platform: 'ios', consent: true } })).data.token;
    const ids = Object.fromEntries((await call('GET', '/api/panel/testerzy', { admin: A })).data.map((t: { name: string; id: number }) => [t.name, t.id]));
    expect((await call('GET', '/api/panel/prywatne', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    expect((await call('GET', '/api/panel/prywatne', { admin: A })).data).toEqual([]);
    expect((await call('POST', '/api/panel/prywatne?tester=999', { admin: A, body: { body: 'hej' } })).status).toBe(404);
    expect((await call('POST', `/api/panel/prywatne?tester=${ids.OlaW21}`, { admin: A, body: { body: 'Cześć Ola, możesz opisać błąd?' } })).status).toBe(200);
    // Ola widzi i ma nieprzeczytaną; Ewa nie widzi nic; na wspólnym czacie też nic
    expect((await call('GET', '/api/tester/czat', { tester: ola })).data).toMatchObject({ messages: [], privateCount: 1, privateUnread: 1 });
    expect((await call('GET', '/api/tester/czat', { tester: ewa })).data).toMatchObject({ privateCount: 0, privateUnread: 0 });
    expect((await call('GET', '/api/tester/prywatne', { tester: ewa })).data.messages).toEqual([]);
    const seen = (await call('GET', '/api/tester/prywatne', { tester: ola })).data.messages;
    expect(seen.map((m: { author: string; body: string; mine: boolean }) => [m.author, m.body, m.mine])).toEqual([['Nexo', 'Cześć Ola, możesz opisać błąd?', false]]);
    await call('POST', '/api/tester/prywatne/przeczytane', { tester: ola });
    expect((await call('GET', '/api/tester/czat', { tester: ola })).data.privateUnread).toBe(0);
    // odpowiedź – także wyciszona osoba może pisać prywatnie
    await call('POST', '/api/panel/testerzy/wycisz', { admin: A, body: { id: ids.OlaW21, muted: true } });
    expect((await call('POST', '/api/tester/czat', { tester: ola, body: { body: 'grupa' } })).data.blad).toBe('NEXO_TESTER_MUTED');
    expect((await call('POST', '/api/tester/prywatne', { tester: ola, body: { body: 'Jasne, w Czatach.' } })).status).toBe(200);
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    expect((await call('POST', '/api/tester/czat/zdjecie', { tester: ola, raw: jpeg.buffer })).data.blad).toBe('NEXO_TESTER_MUTED');
    const key = (await call('POST', '/api/tester/czat/zdjecie?prywatne=1', { tester: ola, raw: jpeg.buffer })).data.key;
    expect((await call('POST', '/api/tester/prywatne', { tester: ola, body: { body: 'Zrzut', photos: [key] } })).status).toBe(200);
    // ten sam plik nie trafi drugi raz (ani na wspólny czat)
    expect((await call('POST', '/api/tester/prywatne', { tester: ola, body: { photos: [key] } })).data.blad).toBe('NEXO_INVALID_PHOTO');
    // panel: lista z licznikiem, rozmowa, przeczytane
    const list = (await call('GET', '/api/panel/prywatne', { admin: A })).data;
    expect(list).toMatchObject([{ testerId: ids.OlaW21, name: 'OlaW21', total: 3, unread: 2, last: { from: 'tester', body: 'Zrzut' } }]);
    expect((await call('GET', '/api/panel/testerzy', { admin: A })).data.find((t: { id: number }) => t.id === ids.OlaW21).privateUnread).toBe(2);
    const conv = (await call('GET', `/api/panel/prywatne/rozmowa?tester=${ids.OlaW21}`, { admin: A })).data;
    expect(conv.map((m: { author: string; mine: boolean; photos: string[] }) => [m.author, m.mine, m.photos.length])).toEqual([['Nexo', true, 0], ['OlaW21', false, 0], ['OlaW21', false, 1]]);
    await call('POST', '/api/panel/prywatne/przeczytane', { admin: A, body: { testerId: ids.OlaW21 } });
    expect((await call('GET', '/api/panel/prywatne', { admin: A })).data[0].unread).toBe(0);
    // usuwanie: tester tylko swoje, moderator każdą; usunięcie z zapisu czyści rozmowę i zdjęcia
    expect((await call('POST', '/api/tester/prywatne/usun', { tester: ola, body: { id: conv[0].id } })).status).toBe(404);
    expect((await call('POST', '/api/tester/prywatne/usun', { tester: ewa, body: { id: conv[1].id } })).status).toBe(404);
    expect((await call('POST', '/api/tester/prywatne/usun', { tester: ola, body: { id: conv[1].id } })).status).toBe(200);
    expect((await call('POST', '/api/panel/prywatne/usun', { admin: A, body: { id: conv[0].id } })).status).toBe(200);
    const files = (env.ZDJECIA as ReturnType<typeof fakeR2>).files;
    expect(files.size).toBe(1);
    await call('POST', '/api/panel/testerzy/usun', { admin: A, body: { id: ids.OlaW21 } });
    expect(files.size).toBe(0);
    expect((await call('GET', '/api/panel/prywatne', { admin: A })).data).toEqual([]);
  });
});

describe('czat testerów: zdjęcia, ostatnia aktywność i profile w panelu (5.12.2026)', () => {
  it('tester i moderator wysyłają zdjęcia; usunięcie wiadomości usuwa plik', async () => {
    const ola = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'Pixel', platform: 'android', consent: true } })).data.token;
    const files = (env.ZDJECIA as ReturnType<typeof fakeR2>).files;
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    expect((await call('POST', '/api/tester/czat/zdjecie', { tester: ola, raw: new Uint8Array(200).buffer })).data.blad).toBe('NEXO_INVALID_PHOTO');
    expect((await call('POST', '/api/tester/czat/zdjecie', { tester: 'zla', raw: jpeg.buffer })).data.blad).toBe('NEXO_TESTER_UNKNOWN');
    // 6.12.2026: najpierw pliki (zwracają klucz), potem jedna wiadomość z tekstem i kluczami
    const k1 = (await call('POST', '/api/tester/czat/zdjecie', { tester: ola, raw: jpeg.buffer })).data.key;
    const k2 = (await call('POST', '/api/tester/czat/zdjecie', { tester: ola, raw: jpeg.buffer })).data.key;
    expect(k1).toMatch(/^g\/t\d+\//);
    expect((await call('POST', '/api/panel/grupa/zdjecie', { admin: 'zle', raw: jpeg.buffer })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    const kn = (await call('POST', '/api/panel/grupa/zdjecie', { admin: 'haslo-panelu', raw: jpeg.buffer })).data.key;
    expect(files.size).toBe(3);
    // cudzego pliku (moderatora) tester nie dołączy; pusta wiadomość bez zdjęć – błąd
    expect((await call('POST', '/api/tester/czat', { tester: ola, body: { body: 'hej', photos: [kn] } })).data.blad).toBe('NEXO_INVALID_PHOTO');
    expect((await call('POST', '/api/tester/czat', { tester: ola, body: { body: '', photos: [] } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    expect((await call('POST', '/api/tester/czat', { tester: ola, body: { body: 'Zrzuty z błędu', photos: [k1, k2] } })).status).toBe(200);
    // ten sam plik drugi raz – nie
    expect((await call('POST', '/api/tester/czat', { tester: ola, body: { photos: [k1] } })).data.blad).toBe('NEXO_INVALID_PHOTO');
    expect((await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { photos: [kn] } })).status).toBe(200);
    const msgs = (await call('GET', '/api/tester/czat', { tester: ola })).data.messages;
    expect(msgs.map((m: { author: string; body: string; mine: boolean; photos: string[] }) => [m.author, m.body, m.mine, m.photos.length])).toEqual([['OlaW21', 'Zrzuty z błędu', true, 2], ['Nexo', '', false, 1]]);
    // podpisany adres podaje plik, zmieniony podpis – nie
    const res = await handle(new Request(`https://nexo.test${msgs[0].photos[0]}`), env, () => undefined, now);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(0xff);
    expect((await handle(new Request(`https://nexo.test${msgs[0].photos[0]}x`), env, () => undefined, now)).status).toBe(403);
    // tester nie usunie cudzej wiadomości (moderatora), swoją – tak, razem ze zdjęciem
    expect((await call('POST', '/api/tester/czat/usun', { tester: ola, body: { id: msgs[1].id } })).status).toBe(404);
    await call('POST', '/api/tester/czat', { tester: ola, body: { body: 'Ups, nie to' } });
    const extra = (await call('GET', '/api/tester/czat', { tester: ola })).data.messages[2];
    expect((await call('POST', '/api/tester/czat/usun', { tester: ola, body: { id: extra.id } })).status).toBe(200);
    expect((await call('GET', '/api/tester/czat', { tester: ola })).data.messages).toHaveLength(2);
    await call('POST', '/api/panel/grupa/usun', { admin: 'haslo-panelu', body: { id: msgs[1].id } });
    expect(files.size).toBe(2);
    // usunięcie z zapisu usuwa też zdjęcia tej osoby
    const id = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0].id;
    await call('POST', '/api/panel/testerzy/usun', { admin: 'haslo-panelu', body: { id } });
    expect(files.size).toBe(0);
  });

  it('panel widzi, kiedy tester ostatnio był na stronie i w aplikacji, oraz profile kont', async () => {
    const tt = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'Pixel', platform: 'android', consent: true } })).data.token;
    let t = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0];
    expect(t).toMatchObject({ lastActive: null, hasPassword: true, chatMessages: 0, reports: 0, accountId: null });
    await call('GET', '/api/tester/czat', { tester: tt });
    t = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0];
    expect(t.lastActiveTesty).toBe(now.toISOString());
    expect(t.lastActive).toBe(now.toISOString());
    // konto w aplikacji z przepustką testera – późniejsza aktywność w aplikacji
    const acc = (await handle(new Request('https://nexo.test/api/konto/nowe', { method: 'POST', headers: { 'X-Tester-Token': tt } }), env, () => undefined, now).then((r) => r.json())) as { token: string };
    const later = new Date(now.getTime() + 600e3);
    await handle(new Request('https://nexo.test/api/ja', { headers: { Authorization: `Bearer ${acc.token}` } }), env, (p) => pending.push(p), later);
    await Promise.all(pending.splice(0));
    t = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0];
    expect(t.joined).toBe(true);
    expect(t.lastActiveApp).toBe(later.toISOString());
    expect(t.lastActive).toBe(later.toISOString());
    expect(t.accountId).toBeTruthy();
    // profile na Nexo
    expect((await call('GET', '/api/panel/profile', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    const profiles = (await call('GET', '/api/panel/profile', { admin: 'haslo-panelu' })).data;
    const mine = profiles.find((p: { id: string }) => p.id === t.accountId);
    expect(mine).toMatchObject({ testerName: 'OlaW21', status: 'onboarding', lastActive: later.toISOString(), yes: 0, matches: 0 });
    expect(JSON.stringify(profiles)).not.toMatch(/gender|seeking|code_hash/);
  });
});

describe('powiadomienia na telefon (Web Push)', () => {
  const te = new TextEncoder();
  type Bytes = Uint8Array<ArrayBuffer>;
  const b64 = b64url;
  const hm = async (k: Bytes, d: Bytes) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));
  const cat = (...p: Bytes[]): Bytes => Uint8Array.from(p.flatMap((x) => [...x]));
  /** „Telefon”: para kluczy ECDH i sekret auth – jak PushSubscription w przeglądarce. */
  async function device(endpoint: string) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));
    return {
      subscription: { endpoint, keys: { p256dh: b64(pub), auth: b64(auth) } },
      /** Odszyfrowanie jak w przeglądarce (RFC 8291). */
      async open(body: Bytes) {
        const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), cipher = body.slice(21 + idlen);
        const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
        const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, pair.privateKey, 256));
        const one = new Uint8Array([1]);
        const ikm = await hm(await hm(auth, shared), cat(te.encode('WebPush: info\0'), pub, asPub, one));
        const prk = await hm(salt, ikm);
        const cek = (await hm(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), one))).slice(0, 16);
        const iv = (await hm(prk, cat(te.encode('Content-Encoding: nonce\0'), one))).slice(0, 12);
        const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), cipher));
        expect(plain[plain.length - 1]).toBe(2);
        return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
      },
    };
  }
  const realFetch = globalThis.fetch;
  let sent: { url: string; headers: Headers; body: Bytes }[] = [];
  let reply = 201;
  beforeEach(() => {
    sent = [];
    reply = 201;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      sent.push({ url, headers: new Headers(init.headers), body: new Uint8Array(init.body as ArrayBuffer) });
      return new Response(null, { status: reply });
    }) as typeof fetch;
  });
  afterAll(() => { globalThis.fetch = realFetch; });

  it('tester dostaje wiadomości moderatora, właściciel – wiadomości testerów i zgłoszenia; treść zaszyfrowana, podpis VAPID', async () => {
    const marta = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'MartaK24', device: 'iPhone 15', platform: 'ios', consent: true } })).data.token;
    const phone = await device('https://web.push.apple.com/marta');
    const owner = await device('https://fcm.googleapis.com/fcm/send/wlasciciel');
    const key = (await call('GET', '/api/push/klucz')).data.key;
    expect(fromB64url(key).length).toBe(65);
    expect((await call('GET', '/api/push/klucz')).data.key).toBe(key); // klucz stały
    // tylko znane usługi push i prawidłowe klucze
    expect((await call('POST', '/api/tester/push', { tester: marta, body: { subscription: { ...phone.subscription, endpoint: 'https://zly.example/x' } } })).data.blad).toBe('NEXO_PUSH_INVALID');
    expect((await call('POST', '/api/tester/push', { tester: 'zla', body: { subscription: phone.subscription } })).status).toBe(401);
    expect((await call('POST', '/api/panel/push', { admin: 'zle', body: { subscription: owner.subscription } })).status).toBe(401);
    expect((await call('POST', '/api/tester/push', { tester: marta, body: { subscription: phone.subscription } })).data).toEqual({ ok: true, on: true });
    expect((await call('POST', '/api/panel/push', { admin: 'haslo-panelu', body: { subscription: owner.subscription } })).data.on).toBe(true);

    await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { body: 'Start 1 stycznia!' } });
    expect(sent.map((x) => x.url)).toEqual(['https://web.push.apple.com/marta']);
    expect(sent[0].headers.get('content-encoding')).toBe('aes128gcm');
    expect(sent[0].headers.get('authorization')).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${key}$`));
    const jwt = JSON.parse(new TextDecoder().decode(fromB64url(sent[0].headers.get('authorization')!.split('.')[1])));
    expect(jwt.aud).toBe('https://web.push.apple.com');
    expect(await phone.open(sent[0].body)).toEqual({ title: 'Nexo · czat testerów', body: 'Start 1 stycznia!', url: '/testy' });

    sent = [];
    await call('POST', '/api/tester/czat', { tester: marta, body: { body: 'Super!' } });
    expect(sent.map((x) => x.url)).toEqual(['https://fcm.googleapis.com/fcm/send/wlasciciel']);
    expect(await owner.open(sent[0].body)).toEqual({ title: 'Czat testerów · MartaK24', body: 'Super!', url: '/admin' });

    sent = [];
    await call('POST', '/api/testy', { body: { password: 'tajne456', name: 'PiotrZ30', device: 'Pixel', platform: 'android', consent: true } });
    expect(await owner.open(sent[0].body)).toMatchObject({ title: 'Nowy zapis do testów', body: 'PiotrZ30 · Android' });
    sent = [];
    await call('POST', '/api/zgloszenie', { tester: marta, body: { kind: 'pomysl', message: 'Ciemny motyw w panelu' } });
    expect(await owner.open(sent[0].body)).toMatchObject({ title: 'Nowy pomysł', body: 'Ciemny motyw w panelu' });

    // próbne powiadomienie: tylko na urządzenia tej osoby, z odpowiedzią usługi push
    sent = [];
    const piotr = (await call('POST', '/api/tester/wejdz', { body: { name: 'PiotrZ30', password: 'tajne456' } })).data.token;
    await call('POST', '/api/tester/push', { tester: piotr, body: { subscription: (await device('https://web.push.apple.com/piotr')).subscription } });
    sent = [];
    expect((await call('POST', '/api/tester/push', { tester: marta, body: { test: true } })).data).toEqual({ sent: 1, results: [{ service: 'web.push.apple.com', status: 201, info: 'przyjęte do dostarczenia' }] });
    expect(sent.map((x) => x.url)).toEqual(['https://web.push.apple.com/marta']);
    expect((await phone.open(sent[0].body)).title).toBe('Nexo · próbne powiadomienie');
    sent = [];
    reply = 400;
    expect((await call('POST', '/api/panel/push', { admin: 'haslo-panelu', body: { test: true } })).data).toMatchObject({ sent: 0, results: [{ service: 'fcm.googleapis.com', status: 400 }] });
    reply = 201;
    await call('POST', '/api/tester/push', { tester: piotr, body: { subscription: null, endpoint: 'https://web.push.apple.com/piotr' } });

    // wygasła subskrypcja (410) znika; wyłączenie na urządzeniu
    sent = [];
    reply = 410;
    await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { body: 'Halo' } });
    sent = [];
    await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { body: 'Halo 2' } });
    expect(sent).toEqual([]);
    reply = 201;
    await call('POST', '/api/panel/push', { admin: 'haslo-panelu', body: { subscription: null, endpoint: owner.subscription.endpoint } });
    await call('POST', '/api/tester/czat', { tester: marta, body: { body: 'Ktoś tu jest?' } });
    expect(sent).toEqual([]);
  });

  it('usunięcie testera z zapisu usuwa jego powiadomienia', async () => {
    const marta = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'MartaK24', device: 'iPhone 15', platform: 'ios', consent: true } })).data.token;
    const phone = await device('https://web.push.apple.com/marta');
    await call('POST', '/api/tester/push', { tester: marta, body: { subscription: phone.subscription } });
    const id = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0].id;
    await call('POST', '/api/panel/testerzy/usun', { admin: 'haslo-panelu', body: { id } });
    await call('POST', '/api/panel/grupa', { admin: 'haslo-panelu', body: { body: 'Halo' } });
    expect(sent).toEqual([]);
  });

  it('konto randkowe w przeglądarce dostaje powiadomienia o dopasowaniu i wiadomościach w swoim języku (12.12.2026)', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const b = await register('Henryk', 'mezczyzna', ['kobieta']);
    const phone = await device('https://fcm.googleapis.com/fcm/send/gosia');
    expect((await call('POST', '/api/powiadomienia/web', { body: { subscription: phone.subscription } })).status).toBe(401);
    expect((await call('POST', '/api/powiadomienia/web', { token: a.token, lang: 'es', body: { subscription: phone.subscription } })).data).toEqual({ ok: true, on: true });
    expect((await call('GET', '/api/zgody', { token: a.token })).data.some((c: { kind: string }) => c.kind === 'push')).toBe(true);
    await env.DB!.prepare("UPDATE profiles SET lang = 'es' WHERE id = ?").bind(a.id).run();
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    sent = [];
    await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } })).data;
    expect(matchId).toBeTruthy();
    sent = [];
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Cześć!' } });
    const push = sent.filter((x) => x.url.includes('gosia'));
    expect(push).toHaveLength(1);
    expect(await phone.open(push[0].body)).toEqual({ title: 'Nexo', body: 'Nuevo mensaje.', url: `/spark/${matchId}` });
    // próbne powiadomienie tylko na urządzenia tej osoby
    sent = [];
    expect((await call('POST', '/api/powiadomienia/web', { token: a.token, body: { test: true } })).data.sent).toBe(1);
    expect((await call('POST', '/api/powiadomienia/web', { token: b.token, body: { test: true } })).data.sent).toBe(0);
    // wycofanie zgody wyłącza powiadomienia w przeglądarce
    await call('POST', '/api/zgody/wycofaj', { token: a.token, body: { kind: 'push' } });
    sent = [];
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Halo?' } });
    expect(sent.filter((x) => x.url.includes('gosia'))).toEqual([]);
    // usunięcie konta usuwa subskrypcję
    await call('POST', '/api/powiadomienia/web', { token: a.token, body: { subscription: phone.subscription } });
    await call('POST', '/api/konto/usun', { token: a.token });
    expect(await env.DB!.prepare("SELECT COUNT(*) AS n FROM web_push WHERE kind = 'user'").first<{ n: number }>()).toEqual({ n: 0 });
  });
});

describe('klucze dostępu (passkey, 12.12.2026)', () => {
  const te = new TextEncoder();
  const b64 = (x: ArrayBuffer | Uint8Array) => b64url(x);
  /** Uwierzytelniacz w telefonie: para kluczy ES256, podpis w DER jak w prawdziwych urządzeniach. */
  async function authenticator() {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const id = b64(crypto.getRandomValues(new Uint8Array(32)));
    let counter = 0;
    const der = (raw: Uint8Array) => {
      const int = (v: Uint8Array) => {
        let i = 0;
        while (i < v.length - 1 && v[i] === 0) i++;
        let x = v.slice(i);
        if (x[0] & 0x80) x = Uint8Array.from([0, ...x]);
        return [0x02, x.length, ...x];
      };
      const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
      return Uint8Array.from([0x30, body.length, ...body]);
    };
    return {
      id,
      async create(challenge: string, origin = 'https://nexo.test') {
        return {
          id, alg: -7, device: 'iPhone',
          clientDataJSON: b64(te.encode(JSON.stringify({ type: 'webauthn.create', challenge, origin }))),
          publicKey: b64(await crypto.subtle.exportKey('spki', pair.publicKey)),
        };
      },
      async get(challenge: string, rpId = 'nexo.test', origin = 'https://nexo.test') {
        counter += 1;
        const rp = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(rpId)));
        const auth = new Uint8Array(37);
        auth.set(rp, 0);
        auth[32] = 0x05;
        new DataView(auth.buffer).setUint32(33, counter);
        const clientData = te.encode(JSON.stringify({ type: 'webauthn.get', challenge, origin }));
        const signed = Uint8Array.from([...auth, ...new Uint8Array(await crypto.subtle.digest('SHA-256', clientData))]);
        const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, signed));
        return { id, clientDataJSON: b64(clientData), authenticatorData: b64(auth), signature: b64(der(sig)) };
      },
    };
  }

  it('dodany klucz loguje bez kodu; obce pochodzenie, zużyte wyzwanie i nowy kod konta go nie przepuszczają', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const phone = await authenticator();
    expect((await call('GET', '/api/ja', { token: a.token })).data.passkeys).toBe(0);
    const opts = (await call('POST', '/api/klucze-dostepu/opcje', { token: a.token })).data;
    expect(opts).toMatchObject({ rpId: 'nexo.test', name: 'Gosia · Nexo', exclude: [] });
    // obca strona nie doda klucza
    expect((await call('POST', '/api/klucze-dostepu/dodaj', { token: a.token, body: await phone.create(opts.challenge, 'https://zla.example') })).data.blad).toBe('NEXO_PASSKEY_INVALID');
    const opts2 = (await call('POST', '/api/klucze-dostepu/opcje', { token: a.token })).data;
    expect((await call('POST', '/api/klucze-dostepu/dodaj', { token: a.token, body: await phone.create(opts2.challenge) })).data).toEqual({ ok: true });
    // to samo wyzwanie drugi raz nie działa
    expect((await call('POST', '/api/klucze-dostepu/dodaj', { token: a.token, body: await phone.create(opts2.challenge) })).data.blad).toBe('NEXO_PASSKEY_EXPIRED');
    expect((await call('GET', '/api/ja', { token: a.token })).data.passkeys).toBe(1);
    expect((await call('GET', '/api/klucze-dostepu', { token: a.token })).data).toMatchObject([{ id: phone.id, device: 'iPhone', lastUsedAt: null }]);

    // logowanie kluczem
    const ch = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    const login = await call('POST', '/api/klucze-dostepu/wejdz', { body: await phone.get(ch.challenge) });
    expect(login.status).toBe(200);
    expect((await call('GET', '/api/ja', { token: login.data.token })).data.id).toBe(a.id);
    // powtórka tej samej odpowiedzi (zużyte wyzwanie) i podpis dla innej domeny – nie
    const ch2 = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    const replay = await phone.get(ch2.challenge);
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: replay })).status).toBe(200);
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: replay })).data.blad).toBe('NEXO_PASSKEY_EXPIRED');
    const ch3 = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: await phone.get(ch3.challenge, 'zla.example') })).data.blad).toBe('NEXO_PASSKEY_INVALID');
    // zmieniony podpis
    const ch4 = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    const forged = await phone.get(ch4.challenge);
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: { ...forged, authenticatorData: (await phone.get('x')).authenticatorData } })).data.blad).toBe('NEXO_PASSKEY_INVALID');
    // wyzwanie po 5 minutach wygasa
    const ch5 = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    now = new Date(now.getTime() + 6 * 60e3);
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: await phone.get(ch5.challenge) })).data.blad).toBe('NEXO_PASSKEY_EXPIRED');

    // nowy kod konta usuwa klucze (ktoś mógł dodać własny)
    const fresh = (await call('POST', '/api/konto/nowy-kod', { token: a.token })).data;
    const ch6 = (await call('POST', '/api/klucze-dostepu/wyzwanie')).data;
    expect((await call('POST', '/api/klucze-dostepu/wejdz', { body: await phone.get(ch6.challenge) })).data.blad).toBe('NEXO_PASSKEY_UNKNOWN');
    expect((await call('GET', '/api/ja', { token: fresh.token })).data.passkeys).toBe(0);
  });

  it('cudzy klucz nie da się usunąć, usunięcie konta usuwa klucze', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const b = await register('Henryk', 'mezczyzna', ['kobieta']);
    const phone = await authenticator();
    const opts = (await call('POST', '/api/klucze-dostepu/opcje', { token: a.token })).data;
    await call('POST', '/api/klucze-dostepu/dodaj', { token: a.token, body: await phone.create(opts.challenge) });
    // wyzwanie jednej osoby nie zadziała u drugiej
    const optsB = (await call('POST', '/api/klucze-dostepu/opcje', { token: b.token })).data;
    expect((await call('POST', '/api/klucze-dostepu/dodaj', { token: a.token, body: await (await authenticator()).create(optsB.challenge) })).data.blad).toBe('NEXO_PASSKEY_EXPIRED');
    await call('POST', '/api/klucze-dostepu/usun', { token: b.token, body: { id: phone.id } });
    expect((await call('GET', '/api/ja', { token: a.token })).data.passkeys).toBe(1);
    await call('POST', '/api/konto/usun', { token: a.token });
    expect(await env.DB!.prepare('SELECT COUNT(*) AS n FROM passkeys').first<{ n: number }>()).toEqual({ n: 0 });
  });
});

describe('nowe zdjęcia w panelu (12.12.2026)', () => {
  it('każde nowe zdjęcie profilu czeka w panelu; „Usuń zdjęcie” zdejmuje je z profilu, „Usuń i zablokuj” blokuje konto', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    await call('POST', '/api/zdjecie', { token: a.token, raw: jpeg.buffer });
    await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer });
    await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer });
    expect((await call('GET', '/api/panel/zdjecia-nowe', { admin: 'zle' })).status).toBe(401);
    let list = (await call('GET', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu' })).data;
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ name: 'Gosia', main: true });
    expect(list[0].others).toHaveLength(2);
    expect((await call('GET', '/api/panel/premiera', { admin: 'haslo-panelu' })).data.noweZdjecia).toBe(3);
    // osoba sama usuwa zdjęcie – znika z listy
    await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 2, action: 'remove' } });
    list = (await call('GET', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu' })).data;
    expect(list).toHaveLength(2);
    // „W porządku”
    await call('POST', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu', body: { key: list[1].key, action: 'ok' } });
    // „Usuń zdjęcie” – główne: następne zostaje głównym
    const main = list[0].key;
    await call('POST', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu', body: { key: main, action: 'remove' } });
    expect((env.ZDJECIA as ReturnType<typeof fakeR2>).files.has(main)).toBe(false);
    const me = (await call('GET', '/api/ja', { token: a.token })).data;
    expect(me.photoUrl).toContain(encodeURIComponent(list[1].key));
    expect((await call('GET', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu' })).data).toEqual([]);
    // kolejne zdjęcie, „Usuń i zablokuj”
    await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer });
    const [next] = (await call('GET', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu' })).data;
    expect((await call('POST', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu', body: { key: next.key, action: 'zle' } })).data.blad).toBe('NEXO_INVALID_DECISION');
    await call('POST', '/api/panel/zdjecia-nowe', { admin: 'haslo-panelu', body: { key: next.key, action: 'ban' } });
    expect((await env.DB!.prepare('SELECT status FROM profiles WHERE id = ?').bind(a.id).first<{ status: string }>())!.status).toBe('banned');
  });
});

describe('zgłoszenie z profilu – osoba niepełnoletnia (12.12.2026)', () => {
  it('bez rozmowy można zgłosić zaproponowaną osobę; konto od razu wstrzymane, zgłoszenie na górze panelu', async () => {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const b = await register('Henryk', 'mezczyzna', ['kobieta']);
    const c = await register('Ignacy', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/odkrywaj', { token: a.token });
    await call('GET', '/api/oczekujace', { token: a.token });
    // ktoś obcy (bez propozycji) – nie
    const stranger = await register('Jan', 'mezczyzna', ['mezczyzna']);
    expect((await call('POST', '/api/zglos', { token: stranger.token, body: { userId: a.id, reason: 'osoba_niepelnoletnia' } })).data.blad).toBe('NEXO_INVALID_REPORT');
    expect((await call('POST', '/api/zglos', { token: a.token, body: { userId: c.id, reason: 'falszywy_profil' } })).status).toBe(200);
    expect((await call('POST', '/api/zglos', { token: a.token, body: { userId: b.id, reason: 'osoba_niepelnoletnia', details: 'Na zdjęciu wygląda na 15 lat' } })).status).toBe(200);
    expect((await env.DB!.prepare('SELECT status FROM profiles WHERE id = ?').bind(b.id).first<{ status: string }>())!.status).toBe('suspended');
    const list = (await call('GET', '/api/panel/moderacja', { admin: 'haslo-panelu' })).data;
    expect(list.map((x: { reason: string }) => x.reason)).toEqual(['osoba_niepelnoletnia', 'falszywy_profil']);
  });
});

describe('profil przykładowy w panelu (12.12.2026)', () => {
  it('/api/status mówi, czy pokazywać Szymona; przełącznik tylko z hasłem panelu', async () => {
    expect((await call('GET', '/api/status')).data).toEqual({ wylaczona: false, przyklad: true });
    expect((await call('POST', '/api/panel/przyklad', { admin: 'zle', body: { on: false } })).status).toBe(401);
    await call('POST', '/api/panel/przyklad', { admin: 'haslo-panelu', body: { on: false } });
    expect((await call('GET', '/api/status')).data.przyklad).toBe(false);
    expect((await call('GET', '/api/panel/premiera', { admin: 'haslo-panelu' })).data.przyklad).toBe(false);
    await call('POST', '/api/panel/przyklad', { admin: 'haslo-panelu', body: { on: true } });
    expect((await call('GET', '/api/status')).data.przyklad).toBe(true);
  });
});

describe('hasło testera', () => {
  it('zapis wymaga hasła; imieniem i hasłem wchodzi się do czatu na innym urządzeniu', async () => {
    expect((await call('POST', '/api/testy', { body: { name: 'MartaK24', password: '123', device: 'iPhone', platform: 'ios', consent: true } })).data.blad).toBe('NEXO_PASSWORD_SHORT');
    const first = (await call('POST', '/api/testy', { body: { name: 'MartaK24', password: 'tajne123', device: 'iPhone', platform: 'ios', consent: true } })).data;
    // ta sama osoba nie zapisze się drugi raz z tym samym hasłem
    expect((await call('POST', '/api/testy', { body: { name: 'martak24', password: 'tajne123', device: 'iPhone', platform: 'ios', consent: true } })).data.blad).toBe('NEXO_TESTER_EXISTS');
    // inna Marta z innym hasłem – można
    expect((await call('POST', '/api/testy', { body: { name: 'MartaK24', password: 'inne-haslo', device: 'Pixel', platform: 'android', consent: true } })).status).toBe(200);
    await call('POST', '/api/tester/czat', { tester: first.token, body: { body: 'Pierwsza wiadomość' } });
    // złe hasło
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'MartaK24', password: 'zle-haslo' } })).data.blad).toBe('NEXO_TESTER_LOGIN');
    // inne urządzenie: imię (dowolna wielkość liter) + hasło → ten sam czat
    const { token } = (await call('POST', '/api/tester/wejdz', { body: { name: ' martak 24 ', password: 'tajne123' } })).data;
    const chat = (await call('GET', '/api/tester/czat', { tester: token })).data;
    expect(chat).toMatchObject({ name: 'MartaK24', hasPassword: true });
    expect(chat.messages.map((m: { body: string }) => m.body)).toContain('Pierwsza wiadomość');
    // zgłoszenia z nowego urządzenia też działają
    expect((await call('POST', '/api/zgloszenie', { tester: token, body: { kind: 'blad', message: 'Z drugiego telefonu', files: 1 } })).status).toBe(200);
    // zmiana hasła z czatu
    await call('POST', '/api/tester/haslo', { tester: token, body: { password: 'nowe-haslo' } });
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'MartaK24', password: 'tajne123' } })).data.blad).toBe('NEXO_TESTER_LOGIN');
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'MartaK24', password: 'nowe-haslo' } })).status).toBe(200);
    // hasło nie wychodzi z panelu
    expect(JSON.stringify((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data)).not.toContain('pbkdf2');
  });

  it('złe hasła nie blokują wejścia (bez czekania od 4.12.2026)', async () => {
    await call('POST', '/api/testy', { body: { name: 'OlaW21', password: 'tajne123', device: 'iPhone', platform: 'ios', consent: true } });
    for (let i = 0; i < 10; i++) await call('POST', '/api/tester/wejdz', { body: { name: 'OlaW21', password: 'zle-haslo' }, ip: '5.5.5.5' });
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'OlaW21', password: 'tajne123' }, ip: '5.5.5.5' })).status).toBe(200);
  });
});

describe('zgłoszenia, testerzy, panel', () => {
  it('formularze bez logowania i panel na hasło', async () => {
    // zgłoszenia tylko od testerów: bez zapisu i bez konta – odmowa
    expect((await call('POST', '/api/zgloszenie', { body: { kind: 'blad', message: 'Nie działa' } })).data.blad).toBe('NEXO_TESTER_REQUIRED');
    expect((await call('POST', '/api/zgloszenie', { tester: 'zla', body: { kind: 'blad', message: 'Nie działa' } })).data.blad).toBe('NEXO_TESTER_REQUIRED');
    // e-mail nie jest już zbierany – nawet jeśli ktoś go wyśle, nie zapisujemy go
    const signup = await call('POST', '/api/testy', { body: { password: 'tajne123', name: ' ala b 22 ', email: 'nie@zapisuj.pl', device: 'Pixel', platform: 'android', consent: true } });
    expect(signup.status).toBe(200);
    expect((await call('POST', '/api/zgloszenie', { tester: signup.data.token, body: { kind: 'blad', message: 'Nie działa przycisk', contactEmail: 'A@B.pl', files: 1 } })).status).toBe(200);
    // wymagany opis (min. 10 znaków); przy błędzie co najmniej jedno zdjęcie albo nagranie
    expect((await call('POST', '/api/zgloszenie', { tester: signup.data.token, body: { kind: 'blad', message: ' krótko ', files: 1 } })).data.blad).toBe('NEXO_FEEDBACK_EMPTY');
    expect((await call('POST', '/api/zgloszenie', { tester: signup.data.token, body: { kind: 'blad', message: 'Nie działa przycisk' } })).data.blad).toBe('NEXO_FEEDBACK_MEDIA');
    // pomysł (i inne niż błąd) – bez zdjęć i nagrań
    expect((await call('POST', '/api/zgloszenie', { tester: signup.data.token, body: { kind: 'pomysl', message: 'Dodajcie tryb ciemny w panelu' } })).status).toBe(200);
    expect((await call('POST', '/api/testy', { body: { password: 'tajne123', name: '', device: 'iPhone 13', platform: 'ios', consent: true } })).data.blad).toBe('NEXO_NAME_REQUIRED');
    // nick: imię + litera nazwiska + wiek 18–35
    for (const bad of ['Ola', 'OlaW', 'OlaW17', 'OlaW36', 'O W20', 'OlaWW2']) {
      expect((await call('POST', '/api/testy', { body: { password: 'tajne123', name: bad, device: 'iPhone 13', platform: 'ios', consent: true } })).data.blad).toBe('NEXO_NICK_FORMAT');
    }
    expect((await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'iPhone 13', platform: 'ios', consent: false } })).data.blad).toBe('NEXO_CONSENT_REQUIRED');
    expect((await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: '  ', platform: 'web', consent: true } })).data.blad).toBe('NEXO_DEVICE_REQUIRED');
    expect((await call('GET', '/api/panel/testerzy', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    const testers = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data;
    expect(testers).toHaveLength(1);
    expect(testers[0]).toMatchObject({ name: 'AlaB22', platform: 'android', device: 'Pixel', status: 'nowy' });
    expect(JSON.stringify(testers)).not.toContain('zapisuj');
    await call('POST', '/api/panel/testerzy', { admin: 'haslo-panelu', body: { id: testers[0].id, status: 'zaproszony', notes: 'link wysłany' } });
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data[0]).toMatchObject({ status: 'zaproszony', notes: 'link wysłany' });
    const fb = (await call('GET', '/api/panel/problemy', { admin: 'haslo-panelu' })).data;
    expect(fb[0]).toMatchObject({ kind: 'blad', contactEmail: 'a@b.pl', fromUser: false, testerName: 'AlaB22', status: 'nowe' });
  });

  it('usunięcie wszystkich kont: tylko z hasłem i zdaniem potwierdzającym; testerzy i zgłoszenia zostają', async () => {
    const a = await register('Ania', 'kobieta', ['mezczyzna']);
    await register('Bartek', 'mezczyzna', ['kobieta']);
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    await call('POST', '/api/zdjecie', { token: a.token, raw: jpeg.buffer });
    await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'TomekT25', device: 'iPhone 13', platform: 'ios', consent: true } });
    await call('POST', '/api/zgloszenie', { token: a.token, body: { kind: 'blad', message: 'coś nie działa', files: 1 } });
    expect((await call('POST', '/api/panel/usun-wszystkie-konta', { admin: 'haslo-panelu', body: { confirm: 'tak' } })).data.blad).toBe('NEXO_CONFIRM_REQUIRED');
    expect((await call('POST', '/api/panel/usun-wszystkie-konta', { admin: 'zle', body: { confirm: 'USUŃ WSZYSTKIE KONTA' } })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    expect((await call('POST', '/api/panel/usun-wszystkie-konta', { admin: 'haslo-panelu', body: { confirm: 'USUŃ WSZYSTKIE KONTA' } })).data.deleted).toBe(2);
    expect((await call('GET', '/api/panel/statystyki', { admin: 'haslo-panelu' })).data).toMatchObject({ konta: 0, aktywne: 0 });
    expect((await call('GET', '/api/ja', { token: a.token })).status).toBe(401);
    expect((env.ZDJECIA as ReturnType<typeof fakeR2>).files.size).toBe(0);
    expect((await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data).toHaveLength(1);
    expect((await call('GET', '/api/panel/problemy', { admin: 'haslo-panelu' })).data[0]).toMatchObject({ fromUser: false });
  });

  it('stare zapisy testerów: przeniesione bez e-maili (te same numery), stara tabela usunięta', async () => {
    resetSchemaFlag();
    env.DB = fakeD1();
    await env.DB.prepare(`CREATE TABLE tester_signups (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT, platform TEXT NOT NULL,
      device TEXT, city TEXT, motivation TEXT, status TEXT NOT NULL DEFAULT 'nowy', admin_notes TEXT, created_at TEXT NOT NULL)`).run();
    await env.DB.prepare("INSERT INTO tester_signups (id, email, name, platform, status, created_at) VALUES (7, 'a@b.pl', 'AlaB22', 'ios', 'zaproszony', '2026-11-29'), (8, 'c@d.pl', NULL, 'web', 'nowy', '2026-11-29')").run();
    const list = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu' })).data;
    expect(list.map((t: { id: number; name: string }) => [t.id, t.name]).sort()).toEqual([[7, 'AlaB22'], [8, '(bez imienia)']]);
    expect(JSON.stringify(list)).not.toContain('@');
    expect(await env.DB.prepare("SELECT name FROM sqlite_master WHERE name = 'tester_signups'").first()).toBeNull();
  });

  it('zgłoszenie ze zdjęciami i nagraniami: do 3, tylko z przepustką, podgląd w panelu', async () => {
    const { token: tt } = (await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'iPhone', platform: 'ios', consent: true } })).data;
    const r = (await call('POST', '/api/zgloszenie', { tester: tt, body: { kind: 'blad', message: 'Przycisk nie działa', files: 3 } })).data;
    expect(r).toMatchObject({ ok: true });
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    expect((await call('POST', `/api/zgloszenie/${r.id}/zdjecie?t=zly`, { raw: jpeg.buffer })).status).toBe(404);
    expect((await call('POST', `/api/zgloszenie/${r.id}/zdjecie?t=${r.uploadToken}`, { raw: new Uint8Array(200).buffer })).data.blad).toBe('NEXO_INVALID_MEDIA');
    // nagranie z iPhone'a (MOV) i z Androida (MP4) + zrzut JPEG
    const mov = new Uint8Array(1000); mov.set([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74]);
    const mp4 = new Uint8Array(1000); mp4.set([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73]);
    for (const f of [jpeg, mov, mp4]) expect((await call('POST', `/api/zgloszenie/${r.id}/zdjecie?t=${r.uploadToken}`, { raw: f.buffer })).status).toBe(200);
    expect((await call('POST', `/api/zgloszenie/${r.id}/zdjecie?t=${r.uploadToken}`, { raw: jpeg.buffer })).data.blad).toBe('NEXO_TOO_MANY_FILES');
    const [fb] = (await call('GET', '/api/panel/problemy', { admin: 'haslo-panelu' })).data;
    expect(fb.photos).toHaveLength(3);
    expect(fb.photos[1]).toMatch(/\.mov&/);
    expect(fb.photos[2]).toMatch(/\.mp4&/);
    const img = await handle(new Request(`https://nexo.test${fb.photos[0]}`), env, () => undefined, now);
    expect(img.status).toBe(200);
    expect(img.headers.get('Content-Type')).toBe('image/jpeg');
    const vid = await handle(new Request(`https://nexo.test${fb.photos[1]}`), env, () => undefined, now);
    expect(vid.headers.get('Content-Type')).toBe('video/quicktime');
    // Safari pobiera nagranie fragmentami (Range)
    const part = await handle(new Request(`https://nexo.test${fb.photos[1]}`, { headers: { Range: 'bytes=0-1' } }), env, () => undefined, now);
    expect(part.status).toBe(206);
    expect(part.headers.get('Content-Range')).toBe('bytes 0-1/1000');
    expect((await part.arrayBuffer()).byteLength).toBe(2);
    expect((await handle(new Request(`https://nexo.test${fb.photos[0].replace(/s=\w+/, 's=zly')}`), env, () => undefined, now)).status).toBe(403);
    // „Pobierz” w panelu – plik do zapisania, nie do otwarcia
    expect(vid.headers.get('Content-Disposition')).toBeNull();
    const dl = await handle(new Request(`https://nexo.test${fb.photos[2]}&pobierz=1`), env, () => undefined, now);
    expect(dl.status).toBe(200);
    expect(dl.headers.get('Content-Disposition')).toMatch(new RegExp(`^attachment; filename="nexo-zgloszenie-${r.id}-[\\w-]+\\.mp4"$`));
    // po godzinie nie da się już dokładać zdjęć
    now = new Date(now.getTime() + 2 * 3600e3);
    const r2 = (await call('POST', '/api/zgloszenie', { tester: tt, body: { kind: 'blad', message: 'Drugie zgłoszenie', files: 1 } })).data;
    now = new Date(now.getTime() + 2 * 3600e3);
    expect((await call('POST', `/api/zgloszenie/${r2.id}/zdjecie?t=${r2.uploadToken}`, { raw: jpeg.buffer })).status).toBe(404);
  });

  it('5 błędnych haseł panelu = blokada', async () => {
    for (let i = 0; i < 5; i++) await call('GET', '/api/panel/sprawdz', { admin: 'zle', ip: '7.7.7.7' });
    expect((await call('GET', '/api/panel/sprawdz', { admin: 'haslo-panelu', ip: '7.7.7.7' })).data.blad).toBe('NEXO_LIMIT');
    expect((await call('GET', '/api/panel/sprawdz', { admin: 'haslo-panelu' })).status).toBe(200);
  });

  it('panel zdejmuje blokady logowania', async () => {
    for (let i = 0; i < 8; i++) await call('POST', '/api/konto/wejdz', { body: { code: 'zly' }, ip: '6.6.6.6' });
    expect((await call('POST', '/api/konto/wejdz', { body: { code: 'zly' }, ip: '6.6.6.6' })).data.blad).toBe('NEXO_LIMIT');
    expect((await call('GET', '/api/panel/premiera', { admin: 'haslo-panelu' })).data.blokady).toBe(8);
    expect((await call('POST', '/api/panel/blokady/zdejmij', { admin: 'zle' })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    expect((await call('POST', '/api/panel/blokady/zdejmij', { admin: 'haslo-panelu' })).data.ok).toBe(true);
    expect((await call('POST', '/api/konto/wejdz', { body: { code: 'zly' }, ip: '6.6.6.6' })).data.blad).toBe('NEXO_INVALID_CODE');
  });

  it('bez konfiguracji API mówi, czego brakuje', async () => {
    const res = await handle(new Request('https://nexo.test/api/ja'), {}, () => undefined);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ blad: 'NEXO_BACKEND_OFF', brak: ['DB', 'CODE_PEPPER', 'ATTR_KEY'] });
  });
});

describe('wyłączenie strony przez programistę', () => {
  it('przy wyłączonej stronie działa tylko panel i stan; po włączeniu wszystko wraca', async () => {
    const anna = await register('Anna', 'kobieta', ['mezczyzna']);
    expect((await call('GET', '/api/status')).data).toMatchObject({ wylaczona: false });
    // bez hasła panelu nie da się wyłączyć
    expect((await call('POST', '/api/panel/strona', { admin: 'zle', body: { offline: true } })).data.blad).toBe('NEXO_ADMIN_PASSWORD');
    expect((await call('GET', '/api/status')).data).toMatchObject({ wylaczona: false });
    await call('POST', '/api/panel/strona', { admin: 'haslo-panelu', body: { offline: true } });
    expect((await call('GET', '/api/status')).data).toMatchObject({ wylaczona: true });
    // aplikacja i nowe konta są wyłączone
    expect(await call('GET', '/api/ja', { token: anna.token })).toEqual({ status: 503, data: { blad: 'NEXO_OFFLINE' } });
    expect((await call('POST', '/api/konto/nowe')).data.blad).toBe('NEXO_OFFLINE');
    // zapisy do testów, czat testera i zgłoszenia działają
    const zapis = await call('POST', '/api/testy', { body: { password: 'tajne123', name: 'OlaW21', device: 'iPhone', platform: 'ios', consent: true } });
    expect(zapis.status).toBe(200);
    expect((await call('GET', '/api/tester/czat', { tester: zapis.data.token })).status).toBe(200);
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'OlaW21', password: 'tajne123' } })).status).toBe(200);
    expect((await call('POST', '/api/zgloszenie', { tester: zapis.data.token, body: { kind: 'problem', message: 'Nie działa przycisk', platform: 'ios', files: 1 } })).status).toBe(200);
    // panel działa
    expect((await call('GET', '/api/panel/statystyki', { admin: 'haslo-panelu' })).data.konta).toBe(1);
    await call('POST', '/api/panel/strona', { admin: 'haslo-panelu', body: { offline: false } });
    expect((await call('GET', '/api/status')).data).toMatchObject({ wylaczona: false });
    expect((await call('GET', '/api/ja', { token: anna.token })).status).toBe(200);
  });
});

describe('język konta i powiadomienia (4.12.2026)', () => {
  test('serwer zapamiętuje język z nagłówka, powiadomienia po hiszpańsku', async () => {
    const a = await register('Lena', 'kobieta', ['mezczyzna']);
    const lang = async () => (await env.DB!.prepare('SELECT lang FROM profiles WHERE id = ?').bind(a.id).first<{ lang: string }>())!.lang;
    expect(await lang()).toBe('pl');
    await call('GET', '/api/ja', { token: a.token, lang: 'es' });
    expect(await lang()).toBe('es');
    await call('GET', '/api/ja', { token: a.token, lang: 'xx' });
    expect(await lang()).toBe('es');
    await call('GET', '/api/ja', { token: a.token, lang: 'pl' });
    expect(await lang()).toBe('pl');
    expect(pushText('Nowa wiadomość.', 'es')).toBe('Nuevo mensaje.');
    expect(pushText('Nowa wiadomość.', 'pl')).toBe('Nowa wiadomość.');
    expect(pushText('Nowe dopasowanie! ✨', 'es')).toBe('¡Nuevo match! ✨');
  });
});

describe('weryfikacja selfie (4.12.2026)', () => {
  test('selfie → panel → znaczek na karcie; nowe zdjęcie zdejmuje znaczek; selfie usuwane', async () => {
    const files = (env.ZDJECIA as ReturnType<typeof fakeR2>).files;
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    expect((await call('GET', '/api/weryfikacja', { token: a.token })).data.status).toBe('none');
    // bez zdjęcia profilu nie ma z czym porównać
    expect((await call('POST', '/api/weryfikacja', { token: a.token, raw: jpeg.buffer })).data.blad).toBe('NEXO_PHOTO_REQUIRED');
    await call('POST', '/api/zdjecie', { token: a.token, raw: jpeg.buffer });
    expect((await call('POST', '/api/weryfikacja', { token: a.token, raw: jpeg.buffer })).data.status).toBe('pending');
    expect([...files.keys()].filter((k) => k.startsWith('v/'))).toHaveLength(1);

    const list = (await call('GET', '/api/panel/weryfikacje', { admin: 'haslo-panelu', ip: '127.0.0.9' })).data;
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Ola');
    // podpisany adres selfie działa (tylko panel go dostaje)
    expect((await handle(new Request(`https://nexo.test${list[0].selfieUrl}`), env, () => undefined, now)).status).toBe(200);
    expect((await call('GET', '/api/panel/weryfikacje', { admin: 'zle', ip: '127.0.0.8' })).status).toBe(401);

    await call('POST', '/api/panel/weryfikacje', { admin: 'haslo-panelu', ip: '127.0.0.9', body: { userId: a.id, approve: true } });
    expect([...files.keys()].filter((k) => k.startsWith('v/'))).toHaveLength(0);
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(true);
    expect((await call('GET', '/api/weryfikacja', { token: a.token })).data.status).toBe('approved');
    const cards = (await call('GET', '/api/odkrywaj', { token: b.token })).data as { id: string; verified: boolean }[];
    expect(cards.find((c) => c.id === a.id)?.verified).toBe(true);

    // nowe zdjęcie profilu = znaczek znika, można wysłać nowe selfie
    await call('POST', '/api/zdjecie', { token: a.token, raw: jpeg.buffer });
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(false);
    expect((await call('GET', '/api/weryfikacja', { token: a.token })).data.status).toBe('none');

    // odrzucenie: bez znaczka, selfie usunięte
    await call('POST', '/api/weryfikacja', { token: a.token, raw: jpeg.buffer });
    await call('POST', '/api/panel/weryfikacje', { admin: 'haslo-panelu', ip: '127.0.0.9', body: { userId: a.id, approve: false } });
    expect((await call('GET', '/api/weryfikacja', { token: a.token })).data.status).toBe('rejected');
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(false);
    expect([...files.keys()].filter((k) => k.startsWith('v/'))).toHaveLength(0);
  });
});

describe('panel: dziś, przed premierą, karencja (4.12.2026)', () => {
  const panel = (method: string, path: string, b?: unknown) => call(method, `/api/panel/${path}`, { admin: 'haslo-panelu', ip: '127.0.0.9', body: b });

  test('licznik „Dziś” liczy wejścia, decyzje, dopasowania i wiadomości', async () => {
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    await call('GET', '/api/odkrywaj', { token: a.token });
    await call('GET', '/api/odkrywaj', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const r = await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } });
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId: r.data.matchId, body: 'Hej!' } });
    const d = (await panel('GET', 'dzis')).data;
    expect(d.dzis).toEqual({ osoby: 2, decyzje: 2, dopasowania: 1, wiadomosci: 1, noweKonta: 2 });
    expect(d.wczoraj).toEqual({ osoby: 0, decyzje: 0, dopasowania: 0, wiadomosci: 0, noweKonta: 0 });
    // następnego dnia dzisiejsze liczby są „wczoraj”
    now = new Date('2026-12-02T10:00:00Z');
    const n = (await panel('GET', 'dzis')).data;
    expect(n.wczoraj.decyzje).toBe(2);
    expect(n.dzis.decyzje).toBe(0);
  });

  test('przed premierą: stan ustawień; karencja ukrywa nowe konta przez godzinę', async () => {
    const l = (await panel('GET', 'premiera')).data;
    expect(l).toMatchObject({ stronaWlaczona: true, rejestracjaOtwarta: true, karencja: false, zgloszoneOsoby: 0, weryfikacje: 0, noweBledy: 0 });
    await panel('POST', 'karencja', { on: true });
    expect((await panel('GET', 'premiera')).data.karencja).toBe(true);
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    expect(((await call('GET', '/api/odkrywaj', { token: a.token })).data as { id: string }[]).some((c) => c.id === b.id)).toBe(false);
    now = new Date(now.getTime() + 61 * 60000);
    expect(((await call('GET', '/api/odkrywaj', { token: a.token })).data as { id: string }[]).some((c) => c.id === b.id)).toBe(true);
  });
});

describe('nowe pytania quizu (4.12.2026)', () => {
  test('pytanie 10 ma 8 odpowiedzi; odpowiedzi na dawne pytania = quiz jeszcze raz', async () => {
    const a = await register('Ola', 'kobieta', ['mezczyzna'], [1, 1, 2, 0, 4, 3, 1, 1, 1, 7]);
    expect((await call('GET', '/api/ja', { token: a.token })).data.quizOutdated).toBe(false);
    // poza zakresem: 9. pytanie ma 5 odpowiedzi, 10. – 8
    expect((await call('POST', '/api/quiz', { token: a.token, body: { answers: [0, 0, 0, 0, 0, 0, 0, 0, 5, 0], tags: [] } })).data.blad).toBe('NEXO_INVALID_QUIZ');
    expect((await call('POST', '/api/quiz', { token: a.token, body: { answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 8], tags: [] } })).data.blad).toBe('NEXO_INVALID_QUIZ');
    // konto z odpowiedziami na wersję 1 pytań
    await env.DB!.prepare('UPDATE quiz_responses SET version = 1 WHERE user_id = ?').bind(a.id).run();
    expect((await call('GET', '/api/ja', { token: a.token })).data.quizOutdated).toBe(true);
    await call('POST', '/api/quiz', { token: a.token, body: { answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 4], tags: ['góry'] } });
    const me = (await call('GET', '/api/ja', { token: a.token })).data;
    expect(me.quizOutdated).toBe(false);
    expect(me.onboardingStep).toBe('done');
  });
});

describe('wejście testera po wylogowaniu (4.12.2026)', () => {
  it('dokładne błędy, spacja w haśle, nowe hasło z panelu, wejście kontem z aplikacji', async () => {
    const zapis = (await call('POST', '/api/testy', { body: { name: 'ŁucjaK22', password: 'tajne123', device: 'iPhone', platform: 'ios', consent: true } })).data;
    // nieznany nick / złe hasło – osobne komunikaty
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'NikogoN20', password: 'tajne123' }, ip: '7.7.7.1' })).data.blad).toBe('NEXO_TESTER_NICK_UNKNOWN');
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'ŁucjaK22', password: 'zle-haslo' }, ip: '7.7.7.1' })).data.blad).toBe('NEXO_TESTER_LOGIN');
    // małe polskie litery i spacja dopisana przez klawiaturę
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'łucjak 22', password: 'tajne123 ' }, ip: '7.7.7.1' })).status).toBe(200);

    // panel: nowe hasło – stare przestaje działać
    const list = (await call('GET', '/api/panel/testerzy', { admin: 'haslo-panelu', ip: '7.7.7.2' })).data as { id: number; name: string }[];
    const id = list.find((x) => x.name === 'ŁucjaK22')!.id;
    const { password } = (await call('POST', '/api/panel/testerzy/haslo', { admin: 'haslo-panelu', ip: '7.7.7.2', body: { id } })).data;
    expect(password).toMatch(/^[a-z0-9]{8}$/);
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'ŁucjaK22', password: 'tajne123' }, ip: '7.7.7.3' })).data.blad).toBe('NEXO_TESTER_LOGIN');
    expect((await call('POST', '/api/tester/wejdz', { body: { name: 'ŁucjaK22', password }, ip: '7.7.7.3' })).status).toBe(200);

    // konto w aplikacji połączone z zapisem (wejście na /testy zalogowanym) → czat bez hasła
    const a = await register('Łucja', 'kobieta', ['mezczyzna']);
    const b = await register('Obcy', 'mezczyzna', ['kobieta']);
    expect((await call('POST', '/api/tester/z-konta', { token: a.token })).data.blad).toBe('NEXO_TESTER_NO_LINK');
    await call('GET', '/api/tester/czat', { tester: zapis.token, token: a.token });
    const { token } = (await call('POST', '/api/tester/z-konta', { token: a.token })).data;
    expect((await call('GET', '/api/tester/czat', { tester: token })).data.name).toBe('ŁucjaK22');
    expect((await call('POST', '/api/tester/z-konta', { token: b.token })).data.blad).toBe('NEXO_TESTER_NO_LINK');
    expect((await call('POST', '/api/tester/z-konta', {})).status).toBe(401);
  });
});

describe('rozmowa: ostrzeżenia, reakcje, głosówki, pytanie dnia, randka, cisza (8.12.2026)', () => {
  async function pair() {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const b = await register('Henryk', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } })).data;
    expect(matchId).toBeTruthy();
    return { a, b, matchId: matchId as string };
  }

  it('ostrzeżenie przed oszustwem widzi tylko odbiorca; wiadomość dochodzi', async () => {
    const { a, b, matchId } = await pair();
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Pożyczysz mi 200 zł? Wyślij BLIK' } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Mój numer konta: PL61 1090 1014 0000 0712 1981 2874' } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Zobacz www.super-okazja.xyz/promo' } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Lubisz góry?' } });
    const forA = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: a.token })).data;
    expect(forA.map((m: { warn: string | null }) => m.warn)).toEqual(['money', 'account', 'link', null]);
    const forB = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: b.token })).data;
    expect(forB.every((m: { warn: string | null }) => m.warn === null)).toBe(true);
    expect((await call('GET', '/api/ja', { token: b.token })).data.status).toBe('active');
  });

  it('reakcje: jedna na osobę, to samo emoji zdejmuje, obca rozmowa – 403', async () => {
    const { a, b, matchId } = await pair();
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Hej!' } });
    const [msg] = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: a.token })).data;
    expect((await call('POST', '/api/reakcja', { token: a.token, body: { matchId, messageId: msg.id, emoji: '❤️' } })).status).toBe(200);
    await call('POST', '/api/reakcja', { token: b.token, body: { matchId, messageId: msg.id, emoji: '❤️' } });
    let m = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: a.token })).data[0];
    expect(m.reactions).toEqual([{ emoji: '❤️', count: 2, mine: true }]);
    await call('POST', '/api/reakcja', { token: a.token, body: { matchId, messageId: msg.id, emoji: '😂' } });
    m = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: a.token })).data[0];
    expect(m.reactions).toEqual([{ emoji: '❤️', count: 1, mine: false }, { emoji: '😂', count: 1, mine: true }]);
    await call('POST', '/api/reakcja', { token: a.token, body: { matchId, messageId: msg.id, emoji: '😂' } });
    expect((await call('GET', `/api/wiadomosci?match=${matchId}`, { token: a.token })).data[0].reactions).toEqual([{ emoji: '❤️', count: 1, mine: false }]);
    expect((await call('POST', '/api/reakcja', { token: a.token, body: { matchId, messageId: msg.id, emoji: '💩' } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    const ewa = await register('Ewa', 'kobieta', ['mezczyzna']);
    expect((await call('POST', '/api/reakcja', { token: ewa.token, body: { matchId, messageId: msg.id, emoji: '❤️' } })).status).toBe(403);
  });

  it('wiadomość głosowa: nagranie w R2, podpisany adres, usuwane razem z kontem', async () => {
    const { a, b, matchId } = await pair();
    const webm = new Uint8Array(400); webm.set([0x1a, 0x45, 0xdf, 0xa3]);
    expect((await call('POST', `/api/wiadomosci/glos?match=${matchId}&ms=4200`, { token: a.token, raw: new Uint8Array(400).buffer })).data.blad).toBe('NEXO_INVALID_VOICE');
    expect((await call('POST', `/api/wiadomosci/glos?match=${matchId}&ms=999999`, { token: a.token, raw: webm.buffer })).data.blad).toBe('NEXO_INVALID_VOICE');
    expect((await call('POST', `/api/wiadomosci/glos?match=${matchId}&ms=4200`, { token: a.token, raw: webm.buffer })).status).toBe(200);
    const [m] = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: b.token })).data;
    expect(m).toMatchObject({ kind: 'voice', audioMs: 4200, body: '' });
    expect(m.audioUrl).toMatch(/^\/api\/zgloszenie-zdjecie\?k=a%2F/);
    const res = await handle(new Request(`https://nexo.test${m.audioUrl}`), env, () => undefined, now);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('audio/webm');
    const files = (env.ZDJECIA as ReturnType<typeof fakeR2>).files;
    expect([...files.keys()].filter((k) => k.startsWith('a/'))).toHaveLength(1);
    await call('POST', '/api/konto/usun', { token: b.token });
    expect([...files.keys()].filter((k) => k.startsWith('a/'))).toHaveLength(0);
  });

  it('pytanie dnia: odpowiedź drugiej osoby dopiero po własnej, bez zmiany odpowiedzi, nowe pytanie następnego dnia', async () => {
    const { a, b, matchId } = await pair();
    const q0 = (await call('GET', `/api/pytanie-dnia?match=${matchId}`, { token: a.token })).data;
    expect(q0).toMatchObject({ mine: null, theirs: null, theyAnswered: false });
    expect((await call('POST', '/api/pytanie-dnia', { token: b.token, body: { matchId, answer: 2 } })).data).toMatchObject({ mine: 2, theirs: null, theyAnswered: false });
    expect((await call('GET', `/api/pytanie-dnia?match=${matchId}`, { token: a.token })).data).toMatchObject({ mine: null, theirs: null, theyAnswered: true });
    expect((await call('POST', '/api/pytanie-dnia', { token: a.token, body: { matchId, answer: 1 } })).data).toMatchObject({ mine: 1, theirs: 2 });
    // druga odpowiedź tego samego dnia nic nie zmienia
    expect((await call('POST', '/api/pytanie-dnia', { token: a.token, body: { matchId, answer: 2 } })).data).toMatchObject({ mine: 1, theirs: 2 });
    expect((await call('POST', '/api/pytanie-dnia', { token: a.token, body: { matchId, answer: 9 } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    now = new Date(now.getTime() + 864e5);
    const q1 = (await call('GET', `/api/pytanie-dnia?match=${matchId}`, { token: a.token })).data;
    expect(q1.day).not.toBe(q0.day);
    expect(q1.index).not.toBe(q0.index);
    expect(q1.mine).toBeNull();
  });

  it('„Idę na randkę”: plan widzi tylko autor, po 3 godzinach „Wszystko OK?”, „pomoc” zawiadamia panel', async () => {
    const { a, b, matchId } = await pair();
    const at = new Date(now.getTime() + 5 * 3600e3).toISOString();
    expect((await call('POST', '/api/randka', { token: a.token, body: { matchId, place: '', at } })).data.blad).toBe('NEXO_INVALID_DATE_PLAN');
    const plan = (await call('POST', '/api/randka', { token: a.token, body: { matchId, place: 'Kawiarnia na Rynku', at } })).data;
    expect(plan).toMatchObject({ place: 'Kawiarnia na Rynku', at, ask: false });
    const spark = async (t: string) => (await call('GET', '/api/iskry', { token: t })).data[0];
    expect((await spark(b.token)).date).toBeNull();
    now = new Date(now.getTime() + 8.5 * 3600e3);
    expect((await spark(a.token)).date).toMatchObject({ id: plan.id, ask: true });
    // powiadomienie „Wszystko OK?” wysyła się raz
    expect((await env.DB!.prepare('SELECT pushed FROM date_plans WHERE id = ?').bind(Number(plan.id)).first<{ pushed: number }>())!.pushed).toBe(1);
    expect((await call('POST', '/api/randka/odpowiedz', { token: b.token, body: { id: plan.id, ok: true } })).status).toBe(404);
    expect((await call('POST', '/api/randka/odpowiedz', { token: a.token, body: { id: plan.id, ok: false } })).status).toBe(200);
    expect((await spark(a.token)).date).toBeNull();
    expect((await env.DB!.prepare('SELECT answer FROM date_plans WHERE id = ?').bind(Number(plan.id)).first<{ answer: string }>())!.answer).toBe('pomoc');
  });

  it('cicha rozmowa: po 2 dniach „czeka na odpowiedź” i jedno przypomnienie na ciszę', async () => {
    const { a, b, matchId } = await pair();
    const spark = async (t: string) => (await call('GET', '/api/iskry', { token: t })).data[0].quiet;
    expect(await spark(a.token)).toBeNull();
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Hej, co porabiasz?' } });
    now = new Date(now.getTime() + 2.1 * 864e5);
    expect(await spark(a.token)).toBe('waiting');
    expect(await spark(b.token)).toBeNull();
    const nudged = async () => (await env.DB!.prepare('SELECT nudged_at FROM matches WHERE id = ?').bind(matchId).first<{ nudged_at: string | null }>())!.nudged_at;
    const first = await nudged();
    expect(first).toBeTruthy();
    now = new Date(now.getTime() + 600e3);
    await call('GET', '/api/iskry', { token: a.token });
    expect(await nudged()).toBe(first);
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId, body: 'Już jestem!' } });
    expect(await spark(a.token)).toBeNull();
  });
});

describe('nowości 10.12.2026: pytania w profilu, przerwa, moje dane, przeczytane, błędy, lejek', () => {
  const panel = (method: string, path: string, b?: unknown) => call(method, `/api/panel/${path}`, { admin: 'haslo-panelu', ip: '127.0.0.9', body: b });
  async function pair() {
    const a = await register('Gosia', 'kobieta', ['mezczyzna']);
    const b = await register('Henryk', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } })).data;
    return { a, b, matchId: matchId as string };
  }

  test('pytania w profilu: najwyżej 3, bez powtórek i pustych, wulgaryzmy odrzucone, widać na karcie', async () => {
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    const r = await call('POST', '/api/pytania-profilu', { token: a.token, body: { prompts: [{ q: 0, a: ' Spacer i kawa ' }, { q: 0, a: 'drugi raz' }, { q: 3, a: '' }, { q: 99, a: 'x' }, { q: 5, a: 'Klucze' }, { q: 6, a: 'Kino' }, { q: 7, a: 'Za dużo' }] } });
    expect(r.data.prompts).toEqual([{ q: 0, a: 'Spacer i kawa' }, { q: 5, a: 'Klucze' }, { q: 6, a: 'Kino' }]);
    expect((await call('GET', '/api/ja', { token: a.token })).data.prompts).toHaveLength(3);
    expect((await call('POST', '/api/pytania-profilu', { token: a.token, body: { prompts: [{ q: 1, a: 'ty suko' }] } })).data.blad).toBe('NEXO_INVALID_PROMPT');
    await call('GET', '/api/odkrywaj', { token: b.token });
    const card = (await call('GET', `/api/karta/${a.id}`, { token: b.token })).data;
    expect(card.prompts[0]).toEqual({ q: 0, a: 'Spacer i kawa' });
  });

  test('przerwa: znika z Odkrywaj innych i sama nie dostaje propozycji; rozmowy działają', async () => {
    const { a, b, matchId } = await pair();
    const c = await register('Celina', 'kobieta', ['mezczyzna']);
    expect((await call('POST', '/api/przerwa', { token: c.token, body: { on: true } })).status).toBe(200);
    expect((await call('GET', '/api/ja', { token: c.token })).data.onBreak).toBe(true);
    expect((await call('GET', '/api/odkrywaj', { token: c.token })).data).toEqual([]);
    const forB = (await call('GET', '/api/odkrywaj', { token: b.token })).data as { id: string }[];
    expect(forB.some((x) => x.id === c.id)).toBe(false);
    await call('POST', '/api/przerwa', { token: a.token, body: { on: true } });
    expect((await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId, body: 'Hej, jestem na przerwie, ale piszę' } })).status).toBe(200);
    expect((await panel('GET', 'lejek')).data.przerwa).toBe(2);
    await call('POST', '/api/przerwa', { token: c.token, body: { on: false } });
    expect((await call('GET', '/api/ja', { token: c.token })).data.onBreak).toBe(false);
  });

  test('własna wyspa: domyślne kafelki, zapis czyszczony (znane, bez powtórek, najwyżej 8, bańki 1–2), widać w /api/ja', async () => {
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    expect((await call('GET', '/api/ja', { token: a.token })).data.island).toEqual({ tiles: ['odkrywaj', 'oczekujace', 'gust', 'ustawienia'], pill: 'live', bubbles: { shape: 'ball', items: ['typ'] } });
    const r = await call('POST', '/api/wyspa', { token: a.token, body: { tiles: ['czaty', 'czaty', 'hakerka', 'blad', 'ty', 'zdjecia', 'pytania', 'weryfikacja', 'informacje', 'gust', 'odkrywaj', 'oczekujace', 'ustawienia'], pill: 'chat', bubbles: { shape: 'capsule', items: ['odlicz', 'odlicz', 'zle', 'nowe', 'typ'] } } });
    // „blad”, „weryfikacja” i „zdjecia” nie są już kafelkami – odpadają jak nieznane.
    expect(r.data.island).toEqual({ tiles: ['czaty', 'ty', 'pytania', 'informacje', 'gust', 'odkrywaj', 'oczekujace', 'ustawienia'], pill: 'chat', bubbles: { shape: 'capsule', items: ['odlicz', 'nowe'] } });
    expect((await call('GET', '/api/ja', { token: a.token })).data.island.pill).toBe('chat');
    expect((await call('GET', '/api/ja', { token: a.token })).data.island.bubbles).toEqual({ shape: 'capsule', items: ['odlicz', 'nowe'] });
    expect((await call('POST', '/api/wyspa', { token: a.token, body: { tiles: [], bubbles: { shape: 'ball', items: ['nowe', 'odlicz', 'typ'] } } })).data.island.bubbles).toEqual({ shape: 'ball', items: ['nowe', 'odlicz'] });
    // Zły kształt i brak funkcji – domyślne kółko „Twój typ”.
    expect((await call('POST', '/api/wyspa', { token: a.token, body: { tiles: [], pill: 'zle', bubbles: { shape: 'trojkat', items: [] } } })).data.island).toEqual({ tiles: [], pill: 'live', bubbles: { shape: 'ball', items: ['typ'] } });
    expect((await call('POST', '/api/wyspa', { body: { tiles: [] } })).status).toBe(401);
  });

  test('moje dane: konto z płcią, tylko własne wiadomości, decyzje z imionami', async () => {
    const { a, b, matchId } = await pair();
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId, body: 'Moja wiadomość' } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Cudza wiadomość' } });
    const d = (await call('GET', '/api/moje-dane', { token: a.token })).data;
    expect(d.konto.imie).toBe('Gosia');
    expect(d.konto.plec).toBe('kobieta');
    expect(d.konto.kogoSzukasz).toEqual(['mezczyzna']);
    expect(d.rozmowy[0].z).toBe('Henryk');
    expect(d.rozmowy[0].mojeWiadomosci.map((m: { tresc: string }) => m.tresc)).toEqual(['Moja wiadomość']);
    expect(JSON.stringify(d)).not.toContain('Cudza wiadomość');
    expect(d.decyzje[0]).toMatchObject({ osoba: 'Henryk', decyzja: 'tak' });
    expect((await call('GET', '/api/moje-dane')).status).toBe(401);
  });

  test('przeczytane i „pisze…”: wskaźnik drugiej osoby, pisanie wygasa, obca rozmowa – 403', async () => {
    const { a, b, matchId } = await pair();
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId, body: 'Hej!' } });
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: a.token })).data).toEqual({ readUpTo: null, typing: false });
    const [msg] = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: b.token })).data;
    await call('POST', '/api/przeczytane', { token: b.token, body: { matchId } });
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: a.token })).data.readUpTo).toBe(String(msg.id));
    await call('POST', '/api/pisze', { token: b.token, body: { matchId } });
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: a.token })).data.typing).toBe(true);
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: b.token })).data.typing).toBe(false);
    now = new Date(now.getTime() + 7000);
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: a.token })).data.typing).toBe(false);
    // wysłanie wiadomości kończy „pisze…”
    await call('POST', '/api/pisze', { token: b.token, body: { matchId } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Cześć' } });
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: a.token })).data.typing).toBe(false);
    const ewa = await register('Ewa', 'kobieta', ['mezczyzna']);
    expect((await call('GET', `/api/rozmowa-stan?match=${matchId}`, { token: ewa.token })).status).toBe(403);
  });

  test('błędy z telefonów: zapis bez logowania, grupy w panelu, czyszczenie, limit na IP', async () => {
    const e = { kind: 'js', message: 'TypeError: x is undefined', screen: '/discover', device: 'iOS 18.1 · Safari', version: '1.0.0' };
    await call('POST', '/api/blad', { body: e, ip: '5.5.5.5' });
    await call('POST', '/api/blad', { body: e, ip: '5.5.5.6' });
    await call('POST', '/api/blad', { body: { ...e, screen: '/sparks' }, ip: '5.5.5.5' });
    let list = (await panel('GET', 'bledy')).data;
    expect(list).toHaveLength(2);
    expect(list.find((g: { screen: string }) => g.screen === '/discover').count).toBe(2);
    expect((await call('GET', '/api/panel/bledy')).status).toBe(401);
    await panel('POST', 'bledy/wyczysc', { message: e.message, screen: '/discover' });
    list = (await panel('GET', 'bledy')).data;
    expect(list.map((g: { screen: string }) => g.screen)).toEqual(['/sparks']);
    await panel('POST', 'bledy/wyczysc', {});
    expect((await panel('GET', 'bledy')).data).toEqual([]);
    for (let i = 0; i < 31; i++) await call('POST', '/api/blad', { body: { ...e, message: `Błąd ${i}` }, ip: '6.6.6.6' });
    expect((await panel('GET', 'bledy')).data).toHaveLength(30);
  });

  test('lejek: konta na każdym kroku', async () => {
    await pair();
    await call('POST', '/api/konto/nowe', { ip: '10.9.9.9' });
    const f = (await panel('GET', 'lejek')).data;
    const n = Object.fromEntries(f.steps.map((s: { key: string; n: number }) => [s.key, s.n]));
    expect(n.konto).toBe(3);
    expect(n.quiz).toBe(2);
    expect(n.decyzja).toBe(2);
    expect(n.dopasowanie).toBe(2);
    expect(n.wiadomosc).toBe(0);
  });

  test('podsumowanie tygodnia: polska odmiana i hiszpański', () => {
    expect(weeklyText('pl', { pending: 1, matches: 0, pct: 40 })).toBe('W Oczekujących czeka 1 osoba · Nexo zna Twój typ w 40%.');
    expect(weeklyText('pl', { pending: 3, matches: 2, pct: 55 })).toBe('W Oczekujących czekają 3 osoby · 2 nowe dopasowania w tym tygodniu · Nexo zna Twój typ w 55%.');
    expect(weeklyText('pl', { pending: 7, matches: 5, pct: 10 })).toContain('czeka 7 osób · 5 nowych dopasowań');
    expect(weeklyText('es', { pending: 2, matches: 1, pct: 30 })).toBe('2 personas te esperan en Pendientes · 1 match nuevo esta semana · Nexo conoce tu tipo al 30%.');
  });
});

describe('wyjątkowe 10.12.2026: zakończ z szacunkiem, mapa, na żywo, druga szansa, zmiany typu', () => {
  async function pair(x = 'Iza', y = 'Jacek') {
    const a = await register(x, 'kobieta', ['mezczyzna']);
    const b = await register(y, 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    const { matchId } = (await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } })).data;
    return { a, b, matchId: matchId as string };
  }

  test('zakończ z szacunkiem: pożegnanie, rozmowa zamknięta u obojga, schowanie tylko u siebie, obcy – 403', async () => {
    const { a, b, matchId } = await pair();
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Hej!' } });
    expect((await call('POST', '/api/schowaj-rozmowe', { token: a.token, body: { matchId } })).data.blad).toBe('NEXO_INVALID_ACTION');
    expect((await call('POST', '/api/zakoncz-rozmowe', { token: a.token, body: { matchId, text: 'ty suko' } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    expect((await call('POST', '/api/zakoncz-rozmowe', { token: a.token, body: { matchId } })).data.blad).toBe('NEXO_INVALID_MESSAGE');
    const ewa = await register('Ewa', 'kobieta', ['mezczyzna']);
    expect((await call('POST', '/api/zakoncz-rozmowe', { token: ewa.token, body: { matchId, preset: 0 } })).status).toBe(403);
    expect((await call('POST', '/api/zakoncz-rozmowe', { token: a.token, body: { matchId, preset: 1 } })).status).toBe(200);
    const msgs = (await call('GET', `/api/wiadomosci?match=${matchId}`, { token: b.token })).data as { kind: string; body: string }[];
    expect(msgs.at(-1)).toMatchObject({ kind: 'goodbye' });
    expect(msgs.at(-1)!.body).toContain('nie pasujemy');
    expect((await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Jeszcze coś' } })).data.blad).toBe('NEXO_CHAT_CLOSED');
    const forB = (await call('GET', '/api/iskry', { token: b.token })).data;
    expect(forB[0].ended).toMatchObject({ byMe: false });
    expect(forB[0].quiet).toBeNull();
    expect((await call('GET', '/api/iskry', { token: a.token })).data[0].ended.byMe).toBe(true);
    await call('POST', '/api/schowaj-rozmowe', { token: a.token, body: { matchId } });
    expect((await call('GET', '/api/iskry', { token: a.token })).data).toEqual([]);
    expect((await call('GET', '/api/iskry', { token: b.token })).data).toHaveLength(1);
  });

  test('„nie znika bez słowa” i mapa podobieństwa na karcie', async () => {
    const { a, b, matchId } = await pair();
    const c = await register('Kuba', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: c.id, decision: 'approve' } });
    await call('GET', '/api/oczekujace', { token: c.token });
    const m2 = (await call('POST', '/api/decyzja', { token: c.token, body: { userId: a.id, decision: 'approve' } })).data.matchId;
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Hej' } });
    await call('POST', '/api/wiadomosci', { token: b.token, body: { matchId, body: 'Co słychać?' } });
    // b pisał tylko w jednej rozmowie – za mało, żeby dostać znaczek
    let card = (await call('GET', `/api/karta/${b.id}`, { token: a.token })).data;
    expect(card.respectful).toBe(false);
    expect(card.shape.me).toHaveLength(6);
    expect(card.shape.them.every((v: number) => v * 4 === Math.round(v * 4))).toBe(true);
    // a odpisuje w dwóch rozmowach → znaczek; potem ignoruje wiadomość przez ponad 7 dni → bez znaczka
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId, body: 'Cześć!' } });
    await call('POST', '/api/wiadomosci', { token: a.token, body: { matchId: m2, body: 'Hej, Kuba' } });
    card = (await call('GET', `/api/karta/${a.id}`, { token: b.token })).data;
    expect(card.respectful).toBe(true);
    await call('POST', '/api/wiadomosci', { token: c.token, body: { matchId: m2, body: 'Odezwiesz się?' } });
    now = new Date(now.getTime() + 8 * 864e5);
    expect((await call('GET', `/api/karta/${a.id}`, { token: b.token })).data.respectful).toBe(false);
  });

  test('na żywo: pisze, randka, nowe w Oczekujących', async () => {
    const { a, b, matchId } = await pair();
    let live = (await call('GET', '/api/na-zywo', { token: a.token })).data;
    expect(live).toMatchObject({ typing: null, date: null });
    await call('POST', '/api/pisze', { token: b.token, body: { matchId } });
    live = (await call('GET', '/api/na-zywo', { token: a.token })).data;
    expect(live.typing).toEqual({ matchId, name: 'Jacek' });
    const at = new Date(now.getTime() + 5 * 3600e3).toISOString();
    expect((await call('POST', '/api/randka', { token: a.token, body: { matchId, place: 'Kawiarnia', at } })).status).toBe(200);
    live = (await call('GET', '/api/na-zywo', { token: a.token })).data;
    expect(live.date).toMatchObject({ matchId, name: 'Jacek', place: 'Kawiarnia', ask: false });
    now = new Date(now.getTime() + 9 * 3600e3);
    live = (await call('GET', '/api/na-zywo', { token: a.token })).data;
    expect(live.typing).toBeNull();
    expect(live.date.ask).toBe(true);
    expect(typeof live.pending).toBe('number');
    expect((await call('GET', '/api/na-zywo')).status).toBe(401);
  });

  test('druga szansa: raz na 30 dni, po 3 dniach, tylko wysokie dopasowanie; „tak” daje dopasowanie', async () => {
    const a = await register('Lena', 'kobieta', ['mezczyzna']);
    const b = await register('Marek', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await env.DB!.prepare('UPDATE suggestions SET score = 91 WHERE user_id = ? AND candidate_id = ?').bind(a.id, b.id).run();
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'reject' } });
    await call('POST', '/api/decyzja', { token: b.token, body: { userId: a.id, decision: 'approve' } });
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data).toBeNull(); // za świeże „nie”
    now = new Date(now.getTime() + 4 * 864e5);
    const card = (await call('GET', '/api/druga-szansa', { token: a.token })).data;
    expect(card).toMatchObject({ id: b.id, score: 91 });
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data.id).toBe(b.id); // ta sama do odpowiedzi
    const ewa = await register('Ewa', 'kobieta', ['mezczyzna']);
    expect((await call('POST', '/api/druga-szansa', { token: ewa.token, body: { userId: b.id, decision: 'approve' } })).data.blad).toBe('NEXO_INVALID_ACTION');
    const r = await call('POST', '/api/druga-szansa', { token: a.token, body: { userId: b.id, decision: 'approve' } });
    expect(r.data.matchId).toBeTruthy();
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data).toBeNull();
    // po 30 dniach – szuka od nowa (nikogo nie ma)
    now = new Date(now.getTime() + 31 * 864e5);
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data).toBeNull();
  });

  test('druga szansa: osoba, która mnie odrzuciła, jej nie dostaje; „zostaw nie” chowa', async () => {
    const a = await register('Nina', 'kobieta', ['mezczyzna']);
    const b = await register('Olek', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: a.token });
    await call('GET', '/api/oczekujace', { token: b.token });
    await env.DB!.prepare('UPDATE suggestions SET score = 95 WHERE user_id = ?').bind(a.id).run();
    await call('POST', '/api/decyzja', { token: a.token, body: { userId: b.id, decision: 'reject' } });
    now = new Date(now.getTime() + 4 * 864e5);
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data.id).toBe(b.id);
    expect((await call('POST', '/api/druga-szansa', { token: a.token, body: { userId: b.id, decision: 'reject' } })).data.matchId).toBeNull();
    expect((await call('GET', '/api/druga-szansa', { token: a.token })).data).toBeNull();
  });

  test('druga szansa: osoba, która mnie odrzuciła, jej nie dostaje', async () => {
    const c = await register('Pola', 'kobieta', ['mezczyzna']);
    const d = await register('Radek', 'mezczyzna', ['kobieta']);
    now = new Date(now.getTime() + 2 * 3600e3);
    await call('GET', '/api/oczekujace', { token: c.token });
    await call('GET', '/api/oczekujace', { token: d.token });
    await env.DB!.prepare('UPDATE suggestions SET score = 95 WHERE user_id = ?').bind(c.id).run();
    await call('POST', '/api/decyzja', { token: c.token, body: { userId: d.id, decision: 'reject' } });
    expect((await call('POST', '/api/decyzja', { token: d.token, body: { userId: c.id, decision: 'reject' } })).status).toBe(200);
    now = new Date(now.getTime() + 4 * 864e5);
    expect((await call('GET', '/api/druga-szansa', { token: c.token })).data).toBeNull();
  });

  test('twój typ się zmienia: zapis co miesiąc, porównanie z poprzednim', async () => {
    const a = await register('Sara', 'kobieta', ['mezczyzna']);
    let me = (await call('GET', '/api/ja', { token: a.token })).data;
    expect(me.typePrev).toBeNull();
    now = new Date('2027-01-05T10:00:00Z');
    me = (await call('GET', '/api/ja', { token: a.token })).data;
    expect(me.typePrev).toMatchObject({ month: '2026-12' });
    expect(me.typePrev.target).toHaveLength(10);
    expect((await env.DB!.prepare('SELECT COUNT(*) AS n FROM type_snapshots WHERE user_id = ?').bind(a.id).first<{ n: number }>())!.n).toBe(2);
  });
});

describe('zdjęcia profilu (11.12.2026)', () => {
  test('do 6 zdjęć, galeria na karcie, główne i usuwanie, zmiana głównego zdejmuje weryfikację, usunięcie konta czyści pliki', async () => {
    const jpeg = new Uint8Array(200); jpeg[0] = 0xff; jpeg[1] = 0xd8;
    const files = (env.ZDJECIA as ReturnType<typeof fakeR2>).files;
    const a = await register('Ola', 'kobieta', ['mezczyzna']);
    const b = await register('Bartek', 'mezczyzna', ['kobieta']);
    // pierwsze zdjęcie z /api/zdjecia zostaje głównym
    let photos = (await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer })).data.photos as string[];
    expect(photos).toHaveLength(1);
    expect((await call('GET', '/api/ja', { token: a.token })).data.photoUrl).toBe(photos[0]);
    expect((await call('GET', '/api/ja', { token: a.token })).data.photos).toBeUndefined();
    for (let i = 0; i < 5; i++) photos = (await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer })).data.photos;
    expect(photos).toHaveLength(6);
    expect((await call('POST', '/api/zdjecia', { token: a.token, raw: jpeg.buffer })).data.blad).toBe('NEXO_PROFILE_PHOTOS_FULL');
    expect((await call('POST', '/api/zdjecia', { token: a.token, raw: new Uint8Array(200).buffer })).data.blad).toBe('NEXO_PROFILE_PHOTOS_FULL');
    expect([...files.keys()].filter((k) => k.startsWith(`p/${a.id}/`))).toHaveLength(6);
    // każdy adres działa
    for (const u of photos) expect((await handle(new Request(`https://nexo.test${u}`), env, () => undefined, now)).status).toBe(200);
    // galeria na karcie u drugiej osoby
    await call('GET', '/api/odkrywaj', { token: b.token });
    const card = (await call('GET', `/api/karta/${a.id}`, { token: b.token })).data;
    expect(card.photos).toHaveLength(6);
    expect(card.photoUrl).toBe(card.photos[0]);
    // zweryfikowane główne → ustawienie innego jako główne zdejmuje znaczek; usunięcie dodatkowego – nie
    await call('POST', '/api/weryfikacja', { token: a.token, raw: jpeg.buffer });
    await call('POST', '/api/panel/weryfikacje', { admin: 'haslo-panelu', ip: '127.0.0.9', body: { userId: a.id, approve: true } });
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(true);
    photos = (await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 5, action: 'remove' } })).data.photos;
    expect(photos).toHaveLength(5);
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(true);
    const third = photos[2];
    photos = (await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 2, action: 'main' } })).data.photos;
    expect(photos[0]).toBe(third);
    expect((await call('GET', '/api/ja', { token: a.token })).data.verified).toBe(false);
    // usunięcie głównego – następne zostaje głównym
    photos = (await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 0, action: 'remove' } })).data.photos;
    expect(photos).toHaveLength(4);
    expect((await call('GET', '/api/ja', { token: a.token })).data.photoUrl).toBe(photos[0]);
    expect((await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 9, action: 'remove' } })).data.blad).toBe('NEXO_INVALID_ACTION');
    expect((await call('POST', '/api/zdjecia/zmien', { token: a.token, body: { index: 0, action: 'xyz' } })).data.blad).toBe('NEXO_INVALID_ACTION');
    // nowe główne przez /api/zdjecie (Edytuj profil) zostawia dodatkowe
    await call('POST', '/api/zdjecie', { token: a.token, raw: jpeg.buffer });
    expect((await call('GET', '/api/ja', { token: a.token })).data.photos).toHaveLength(4);
    // usunięcie konta – żadnych plików tej osoby
    await call('POST', '/api/konto/usun', { token: a.token });
    expect([...files.keys()].filter((k) => k.startsWith(`p/${a.id}/`))).toHaveLength(0);
  });
});
