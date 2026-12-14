/**
 * @jest-environment node
 */
// Ścieżka główna w prawdziwej przeglądarce (12.12.2026): nowe konto → kod → wiek i zgody → profil → quiz →
// Odkrywaj → „Tak” → „¡Es un match!” → pierwsza wiadomość, a druga osoba (przez API) ją dostaje i odpisuje.
// Strona: `dist` zbudowany bez demo (`npm run e2e` buduje sam), serwer: server/app.ts na SQLite (tests/e2e/localServer.ts).
// E2E_SHOTS=<katalog> zapisuje zrzuty ekranu kolejnych kroków (393 × 852, jak iPhone).
import { startLocalNexo, type LocalNexo } from './localServer';
import { handle } from '../../server/app';

type Page = {
  goto(u: string): Promise<unknown>; screenshot(o: { path: string }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>;
  getByRole(r: string, o?: { name?: string | RegExp; exact?: boolean }): Locator; getByText(t: string | RegExp, o?: { exact?: boolean }): Locator;
  on(e: string, cb: (x: { message(): string; type?(): string } & Error) => void): void;
};
type Locator = { press(k: string): Promise<void>; click(o?: { timeout?: number }): Promise<void>; fill(v: string): Promise<void>; first(): Locator; waitFor(o?: { timeout?: number; state?: string }): Promise<void>; isEnabled(): Promise<boolean>; count(): Promise<number>; nth(i: number): Locator };
type Browser = { newContext(o: object): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> };
const { chromium } = require('playwright') as { chromium: { launch(o?: object): Promise<Browser> } };

const builtin = (process as unknown as { getBuiltinModule(n: string): unknown }).getBuiltinModule;
const fs = builtin('node:fs') as { existsSync(p: string): boolean; mkdirSync(p: string, o: object): void; readFileSync(p: string): Uint8Array };
const path = builtin('node:path') as { join(...p: string[]): string };
const DIST = path.join(process.cwd(), 'dist');
const SHOTS = process.env.E2E_SHOTS;

let nexo: LocalNexo;
let browser: Browser;

async function api(method: string, p: string, opts: { token?: string; body?: unknown; admin?: boolean; raw?: Uint8Array } = {}) {
  const headers: Record<string, string> = { 'Content-Type': opts.raw ? 'image/jpeg' : 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.admin) headers['X-Admin-Key'] = 'haslo-panelu';
  // wprost do serwera (ten sam stan co strona); fetch w środowisku jest-expo to atrapa
  const r = await handle(new Request(`http://localhost${p}`, { method, headers, body: (opts.raw as Uint8Array<ArrayBuffer> | undefined) ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) }), nexo.env);
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}

/** Druga osoba: konto zakładane przez API (te same kroki co w aplikacji). */
async function registerByApi(name: string) {
  const res = await api('POST', '/api/konto/nowe');
  if (!res.data) throw new Error(`konto/nowe: ${res.status}`);
  const { data } = res;
  const token = data.token as string;
  await api('POST', '/api/wiek', { token, body: { birthdate: '1997-04-04', specialCategory: true, ageDeclaration: true, version: 'v1' } });
  await api('POST', '/api/profil', { token, body: { displayName: name, bio: 'Lubię góry i dobrą kawę.', city: 'Gdańsk', gender: 'mezczyzna', seeking: ['kobieta'], minAge: 18, maxAge: 35 } });
  await api('POST', '/api/quiz', { token, body: { answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], tags: ['góry'] } });
  await api('POST', '/api/jak-to-dziala', { token });
  return { token, id: (await api('GET', '/api/ja', { token })).data.id as string };
}

let shot = 0;
async function snap(page: Page, name: string) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  shot += 1;
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, `${String(shot).padStart(2, '0')}-${name}.png`) });
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
/** Wybór (Chip) – na webie pole wyboru. */
const chip = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name, exact: typeof name === 'string' }).first();

beforeAll(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Brak dist/ – uruchom `npm run e2e` (buduje stronę bez demo).');
  nexo = await startLocalNexo(DIST);
  browser = await chromium.launch();
  // na testy rejestracja otwarta (bez kodu testerów)
  await api('POST', '/api/panel/rejestracja', { admin: true, body: { open: true } });
});
afterAll(async () => {
  await browser?.close();
  await nexo?.close();
});

test('nowe konto → dopasowanie → pierwsza wiadomość', async () => {
  const bartek = await registerByApi('Bartek');
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, locale: 'pl-PL' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(nexo.url);
  // start (14.12.2026): szklana kula – dotknięcie wyciąga ją sama, potem „Poznaj nexo.” i przyciski
  await snap(page, 'start-kula');
  await button(page, 'Przeciągnij kulę w górę').click();
  if (SHOTS) await page.waitForTimeout(4000);
  await snap(page, 'start-poznaj');
  await button(page, 'Zaczynamy').click();
  await button(page, 'Załóż konto').click();
  // kod konta pokazany raz – potwierdzenie zapisania
  await page.getByText(/NEXO-[A-Z2-9]{4}-/).first().waitFor();
  await snap(page, 'kod-konta');
  await page.getByRole('checkbox').first().click();
  await button(page, 'Dalej').click();

  // wiek i zgody
  await page.getByRole('textbox', { name: 'Dzień' }).fill('12');
  await page.getByRole('textbox', { name: 'Miesiąc' }).fill('05');
  await page.getByRole('textbox', { name: 'Rok' }).fill('1999');
  const boxes = page.getByRole('checkbox');
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).click();
  await snap(page, 'zgody');
  await button(page, 'Dalej').click();

  // profil
  await page.getByRole('textbox', { name: 'Imię' }).fill('Ala');
  await chip(page, 'Kobieta').click();
  await chip(page, 'Mężczyzn').click();
  await snap(page, 'profil');
  await button(page, 'Dalej').click();

  // quiz: zawsze pierwsza odpowiedź (wybór sam przechodzi dalej), na koniec zainteresowanie
  for (let q = 0; q < 10; q++) {
    await page.getByText(`${q + 1}/10`).waitFor();
    if (q === 2) await snap(page, 'quiz');
    await page.getByRole('radio').first().click();
  }
  await chip(page, /góry/i).click();
  await snap(page, 'zainteresowania');
  await button(page, 'Zapisz odpowiedzi').click();
  await button(page, 'Zaczynamy').click();

  // Bartek zatwierdza Alę (przez API) – gdy Ala zatwierdzi jego, będzie dopasowanie
  const ala = await nexo.env.DB!.prepare("SELECT id FROM profiles WHERE display_name = 'Ala'").first<{ id: string }>();
  expect(ala).toBeTruthy();
  await api('GET', '/api/odkrywaj', { token: bartek.token });
  expect((await api('POST', '/api/decyzja', { token: bartek.token, body: { userId: ala!.id, decision: 'approve' } })).status).toBe(200);

  // Odkrywaj: karta Bartka, „Tak” → animacja dopasowania → rozmowa
  await page.getByText('Bartek').first().waitFor({ timeout: 20_000 });
  await snap(page, 'odkrywaj');
  // Odkrywaj zaraz po pokazaniu karty jeszcze się układa (zdjęcie, kolejna karta) – dotknięcie w pierwszej chwili
  // bywa gubione (tak samo przed 12.12.2026; ze zrzutami test czekał przy `snap`), więc chwila spokoju jak u człowieka.
  await page.waitForTimeout(1000);
  await button(page, /jest dopasowanie/).click();
  await button(page, 'Napisz pierwszą wiadomość').click({ timeout: 15_000 });
  await page.getByRole('textbox', { name: 'Treść wiadomości' }).fill('Cześć Bartek! Też lubisz góry?');
  await button(page, 'Wyślij').click();
  await page.getByText('Cześć Bartek! Też lubisz góry?').first().waitFor();

  // Bartek dostaje wiadomość i odpisuje; odpowiedź pojawia się w rozmowie Ali
  const sparks = (await api('GET', '/api/iskry', { token: bartek.token })).data as { matchId: string; name: string }[];
  const matchId = sparks.find((s) => s.name === 'Ala')!.matchId;
  const msgs = (await api('GET', `/api/wiadomosci?match=${encodeURIComponent(matchId)}`, { token: bartek.token })).data as { body: string }[];
  expect(msgs.map((m) => m.body)).toContain('Cześć Bartek! Też lubisz góry?');
  await api('POST', '/api/wiadomosci', { token: bartek.token, body: { matchId, body: 'Cześć Ala! Uwielbiam 🏔️' } });
  await page.getByText('Cześć Ala! Uwielbiam 🏔️').first().waitFor({ timeout: 25_000 });
  await snap(page, 'rozmowa');

  // Ustawienia: klucz dostępu i powiadomienia w przeglądarce (12.12.2026)
  await page.goto(`${nexo.url}/menu/settings`);
  await page.getByText('Klucz dostępu').first().waitFor({ timeout: 15_000 });
  await button(page, 'Dodaj klucz dostępu').waitFor();
  await snap(page, 'ustawienia');
  await page.getByText('Nowe dopasowania, wiadomości i propozycje (najwyżej co kilka godzin). Bez reklam.').first().waitFor();

  // Profil osoby: zgłoszenie bez rozmowy (np. wygląda na niepełnoletnią)
  await page.goto(`${nexo.url}/similarity/${bartek.id}`);
  await page.getByText('Wygląda na niepełnoletnią osobę?').first().click({ timeout: 15_000 });
  await page.getByText('Zgłoś: Bartek').first().waitFor();
  await snap(page, 'zgloszenie-z-profilu');
  await button(page, 'Anuluj').click();

  // „Zabezpiecz konto” w Odkrywaj – dzień po założeniu konta, bez klucza dostępu
  await nexo.env.DB!.prepare('UPDATE profiles SET created_at = ? WHERE id = ?').bind(new Date(Date.now() - 2 * 864e5).toISOString(), ala!.id).run();
  await page.goto(`${nexo.url}/discover`);
  await page.getByText('Zabezpiecz konto Face ID').first().waitFor({ timeout: 20_000 });
  await snap(page, 'zabezpiecz-konto');

  expect(errors).toEqual([]);
});

test('panel: nowe zdjęcie do przejrzenia i profil przykładowy na premierę', async () => {
  const cezary = await registerByApi('Cezary');
  const photo = fs.readFileSync(path.join(process.cwd(), 'assets/people/szymon/01.jpg'));
  expect((await api('POST', '/api/zdjecie', { token: cezary.token, raw: photo })).status).toBe(200);
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, locale: 'pl-PL' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${nexo.url}/admin`);
  await page.getByRole('textbox', { name: 'Hasło panelu' }).fill('haslo-panelu');
  await button(page, 'Odblokuj').click();
  await page.getByRole('tab', { name: /^Nowe zdjęcia/ }).first().click({ timeout: 20_000 });
  await page.getByText('Cezary').first().waitFor();
  await snap(page, 'panel-nowe-zdjecia');
  await button(page, 'W porządku').click();
  await page.getByText('Nic nie czeka na przejrzenie.').first().waitFor();
  expect((await api('GET', '/api/panel/zdjecia-nowe', { admin: true })).data).toEqual([]);

  // profil przykładowy: przełącznik w karcie „Przed premierą”
  await page.getByRole('switch', { name: 'Profil przykładowy włączony' }).click();
  await page.getByText('Profil przykładowy wyłączony').first().waitFor();
  expect((await api('GET', '/api/status')).data.przyklad).toBe(false);
  await snap(page, 'panel-przed-premiera');
  expect(errors).toEqual([]);
});
