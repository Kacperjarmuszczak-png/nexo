/** Wersja demo (ekran początkowy) pamięta stan między uruchomieniami – w localStorage przeglądarki. */
function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

function loadDemo() {
  let api: typeof import('../src/lib/api/demo').demoApi;
  jest.isolateModules(() => {
    api = require('../src/lib/api/demo').demoApi;
  });
  return api!;
}

describe('pamięć wersji demo', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: unknown }).localStorage = fakeStorage();
  });
  afterEach(() => {
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
  });

  test('po „ponownym uruchomieniu” konto i postęp rejestracji zostają', async () => {
    const first = loadDemo();
    await first.sendCode('ola@przyklad.pl');
    await first.verifyCode('ola@przyklad.pl', '123456');
    await first.submitAgeAndConsents({ birthdate: '1995-05-12', specialCategory: true, ageDeclaration: true });

    const second = loadDemo();
    expect(await second.hasSession()).toBe(true);
    const me = await second.getMe();
    expect(me?.onboardingStep).toBe('profile');
    expect(me?.birthdate).toBe('1995-05-12');
    expect((await second.getConsents()).map((c) => c.kind)).toContain('special_category');
  });

  test('usunięcie konta czyści zapis', async () => {
    const first = loadDemo();
    await first.verifyCode('a@b.pl', '123456');
    await first.deleteAccount();
    const second = loadDemo();
    expect(await second.hasSession()).toBe(false);
  });

  test('bez localStorage demo działa w pamięci', async () => {
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    const api = loadDemo();
    await api.verifyCode('a@b.pl', '123456');
    expect(await api.hasSession()).toBe(true);
  });
});
