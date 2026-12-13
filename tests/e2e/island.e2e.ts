/**
 * @jest-environment node
 */
// Własna wyspa (13.12.2026): otwarta wyspa → „Edytuj wyspę” → kafelek z szuflady (dotknięciem i przeciągnięciem) →
// wybór zamkniętej pigułki → „Gotowe” → pigułka i wyspa po nowemu, ułożenie zapisane na koncie.
import { startLocalNexo, type LocalNexo } from './localServer';
import { handle } from '../../server/app';

type Locator = { click(o?: { timeout?: number; force?: boolean }): Promise<void>; first(): Locator; waitFor(o?: { timeout?: number; state?: string }): Promise<void>; count(): Promise<number>; boundingBox(): Promise<{ x: number; y: number; width: number; height: number } | null> };
type Page = {
  goto(u: string): Promise<unknown>; screenshot(o: { path: string }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>;
  getByRole(r: string, o?: { name?: string | RegExp; exact?: boolean }): Locator; getByText(t: string | RegExp, o?: { exact?: boolean }): Locator;
  on(e: string, cb: (x: Error) => void): void; addInitScript(fn: (token: string) => void, arg: string): Promise<void>;
  mouse: { move(x: number, y: number, o?: { steps?: number }): Promise<void>; down(): Promise<void>; up(): Promise<void> };
};
type Browser = { newContext(o: object): Promise<{ newPage(): Promise<Page> }>; close(): Promise<void> };
const { chromium } = require('playwright') as { chromium: { launch(o?: object): Promise<Browser> } };

const builtin = (process as unknown as { getBuiltinModule(n: string): unknown }).getBuiltinModule;
const fs = builtin('node:fs') as { existsSync(p: string): boolean; mkdirSync(p: string, o: object): void };
const path = builtin('node:path') as { join(...p: string[]): string };
const DIST = path.join(process.cwd(), 'dist');
const SHOTS = process.env.E2E_SHOTS;

let nexo: LocalNexo;
let browser: Browser;

async function api(method: string, p: string, opts: { token?: string; body?: unknown; admin?: boolean } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.admin) headers['X-Admin-Key'] = 'haslo-panelu';
  const r = await handle(new Request(`http://localhost${p}`, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined }), nexo.env);
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}

async function snap(page: Page, name: string) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(SHOTS, `wyspa-${name}.png`) });
}

beforeAll(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('Brak dist/ – uruchom `npm run e2e` (buduje stronę bez demo).');
  nexo = await startLocalNexo(DIST);
  browser = await chromium.launch();
  await api('POST', '/api/panel/rejestracja', { admin: true, body: { open: true } });
});
afterAll(async () => {
  await browser?.close();
  await nexo?.close();
});

test('własna wyspa: edytor, szuflada, zamknięta pigułka, zapis na koncie', async () => {
  const { token } = (await api('POST', '/api/konto/nowe')).data as { token: string };
  await api('POST', '/api/wiek', { token, body: { birthdate: '1999-05-12', specialCategory: true, ageDeclaration: true, version: 'v1' } });
  await api('POST', '/api/profil', { token, body: { displayName: 'Ala', bio: 'Kawa i góry.', city: 'Gdańsk', gender: 'kobieta', seeking: ['mezczyzna'], minAge: 18, maxAge: 35 } });
  await api('POST', '/api/quiz', { token, body: { answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], tags: ['góry'] } });
  await api('POST', '/api/jak-to-dziala', { token });

  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, locale: 'pl-PL' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((tk) => localStorage.setItem('nexo-token', tk), token);
  await page.goto(`${nexo.url}/discover`);

  await page.getByRole('button', { name: /^Menu\. Teraz/ }).first().click();
  await page.getByRole('button', { name: 'Edytuj wyspę', exact: true }).first().click();
  await page.getByText('Edytujesz wyspę').first().waitFor();
  await snap(page, '1-edytor');

  // kafelki: „Otwarta wyspa – kafelki” na makiecie przełącza zakładkę (styl 4 + 5)
  await page.getByRole('button', { name: 'Otwarta wyspa – kafelki', exact: true }).first().click();

  // dotknięcie kafelka w szufladzie dodaje go do wyspy, „−” chowa
  await page.getByRole('button', { name: 'Dodaj do wyspy: Czaty', exact: true }).first().click();
  await page.getByRole('button', { name: 'Schowaj z wyspy: Czaty', exact: true }).first().waitFor();
  // kafelki w wyspie się trzęsą (tryb edycji) – Playwright nie czeka, aż „staną”
  await page.getByRole('button', { name: 'Schowaj z wyspy: Ustawienia', exact: true }).first().click({ force: true });

  // przytrzymanie i przeciągnięcie z szuflady na wyspę
  const from = await page.getByRole('button', { name: 'Dodaj do wyspy: Pytania', exact: true }).first().boundingBox();
  const to = await page.getByText('Upuść tutaj').first().boundingBox();
  if (!from || !to) throw new Error('brak kafelka albo miejsca');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await snap(page, '2-przeciaganie');
  await page.mouse.up();
  await page.getByRole('button', { name: 'Schowaj z wyspy: Pytania', exact: true }).first().waitFor();

  // pigułka: dotknięcie pigułki na makiecie otwiera zakładkę „Pigułka”
  await page.getByRole('button', { name: 'Zmień, co pokazuje pigułka', exact: true }).first().click();
  await page.getByRole('radio', { name: 'Twój typ', exact: true }).first().click();
  // bańki obok pigułki: dwie kule – do „Twój typ” dochodzi pierwsza wolna funkcja (Oczekujące)
  await page.getByRole('tab', { name: 'Obok wyspy', exact: true }).first().click();
  await page.getByRole('radio', { name: 'Dwie bańki', exact: true }).first().click();
  // miejsce 1 → Oczekujące: stoi już na miejscu 2, więc się zamieniają (Oczekujące, Twój typ)
  await page.getByRole('button', { name: /^Miejsce 1: Twój typ\. Zmień$/ }).first().click();
  await page.getByRole('radio', { name: 'Miejsce 1: Oczekujące', exact: true }).first().click();
  await snap(page, '3-po-zmianach');
  // zaznaczenie samo przeszło na miejsce 2 → Odliczanie
  await page.getByRole('radio', { name: 'Miejsce 2: Odliczanie', exact: true }).first().click();
  await page.getByRole('button', { name: 'Miejsce 2: Odliczanie. Zmień', exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Gotowe', exact: true }).first().click();

  // zamknięta pigułka pokazuje „Twój typ · X%”, otwarta wyspa – nowe kafelki
  await page.getByText(/Twój typ · \d+%$/).first().waitFor();
  await page.getByRole('button', { name: /^Oczekujące: 0 · \d+ dni do testów\. Otwórz menu$/ }).first().waitFor();
  await snap(page, '4-pigulka');
  await page.getByRole('button', { name: /^Menu\. Teraz/ }).first().click();
  await page.getByRole('button', { name: /^Czaty\./ }).first().waitFor();
  expect(await page.getByRole('button', { name: /^Ustawienia\./ }).count()).toBe(0);
  await snap(page, '5-wyspa');

  const island = (await api('GET', '/api/ja', { token })).data.island;
  expect(island).toEqual({ tiles: ['odkrywaj', 'oczekujace', 'gust', 'czaty', 'pytania'], pill: 'type', bubbles: { shape: 'ball', items: ['oczek', 'odlicz'] } });

  // pozostałe kształty – tylko zrzuty do obejrzenia (E2E_SHOTS)
  if (SHOTS) {
    for (const [name, bubbles] of [['1-prostokat', { shape: 'capsule', items: ['typ'] }], ['prostokat-2-funkcje', { shape: 'capsule', items: ['oczek', 'odlicz'] }], ['1-kula-randka', { shape: 'ball', items: ['randka'] }]] as const) {
      await api('POST', '/api/wyspa', { token, body: { ...island, bubbles } });
      await page.goto(`${nexo.url}/discover`);
      await page.getByRole('button', { name: /Otwórz menu$/ }).first().waitFor();
      await snap(page, `6-${name}`);
      if (name === 'prostokat-2-funkcje') {
        await page.getByRole('button', { name: /^Menu\. Teraz/ }).first().click();
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(SHOTS, 'wyspa-7-otwieranie.png') });
        await snap(page, '7-otwarta');
      }
    }
  }
  expect(errors).toEqual([]);
});
