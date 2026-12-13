/**
 * @jest-environment node
 */
// „¡Es un match!” w każdym kształcie baniek obok wyspy (13.12.2026): kula, 2 kule, prostokąt, 2 w prostokącie, kula z inną funkcją.
// „Tak” dla profilu przykładowego (Szymon) daje dopasowanie od razu – bańki rozbłyskują w tym kształcie, który ktoś ustawił.
import { startLocalNexo, type LocalNexo } from './localServer';
import { handle } from '../../server/app';

type Locator = { click(o?: { timeout?: number }): Promise<void>; first(): Locator; waitFor(o?: { timeout?: number }): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>; screenshot(o: { path: string }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>;
  getByRole(r: string, o?: { name?: string | RegExp; exact?: boolean }): Locator; getByText(t: string | RegExp, o?: { exact?: boolean }): Locator;
  on(e: string, cb: (x: Error) => void): void; addInitScript(fn: (token: string) => void, arg: string): Promise<void>;
};
type Browser = { newContext(o: object): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>; close(): Promise<void> };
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

const SHAPES = [
  ['1-kula', { shape: 'ball', items: ['typ'] }],
  ['1-kula-odliczanie', { shape: 'ball', items: ['odlicz'] }],
  ['2-kule', { shape: 'ball', items: ['typ', 'oczek'] }],
  ['1-prostokat', { shape: 'capsule', items: ['odlicz'] }],
  ['2-w-prostokacie', { shape: 'capsule', items: ['odlicz', 'typ'] }],
] as const;

test('„¡Es un match!” w każdym kształcie baniek', async () => {
  const { token } = (await api('POST', '/api/konto/nowe')).data as { token: string };
  await api('POST', '/api/wiek', { token, body: { birthdate: '1999-05-12', specialCategory: true, ageDeclaration: true, version: 'v1' } });
  await api('POST', '/api/profil', { token, body: { displayName: 'Ala', bio: 'Kawa i góry.', city: 'Gdańsk', gender: 'kobieta', seeking: ['mezczyzna'], minAge: 18, maxAge: 35 } });
  await api('POST', '/api/quiz', { token, body: { answers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], tags: ['góry'] } });
  await api('POST', '/api/jak-to-dziala', { token });

  for (const [name, bubbles] of SHAPES) {
    expect((await api('POST', '/api/wyspa', { token, body: { tiles: ['odkrywaj', 'oczekujace', 'gust', 'ustawienia'], pill: 'live', bubbles } })).status).toBe(200);
    // nowe okno = czysta pamięć urządzenia, więc Szymon znów czeka w Odkrywaj
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, locale: 'pl-PL' });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((tk) => localStorage.setItem('nexo-token', tk), token);
    await page.goto(`${nexo.url}/discover`);
    await page.getByText('Szymon').first().waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: /Otwórz menu$/ }).first().waitFor();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Tak – jest dopasowanie', exact: true }).first().click();
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      for (const [i, ms] of [[1, 450], [2, 350], [3, 500], [4, 2000]] as const) {
        await page.waitForTimeout(ms);
        await page.screenshot({ path: path.join(SHOTS, `match-${name}-${i}.png`) });
      }
    }
    await page.getByRole('button', { name: 'Odkrywaj dalej' }).first().waitFor({ timeout: 10_000 });
    expect(errors).toEqual([]);
    await ctx.close();
  }
});
