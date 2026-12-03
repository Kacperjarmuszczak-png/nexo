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
    const code = await first.createAccount();
    await first.submitAgeAndConsents({ birthdate: '1995-05-12', specialCategory: true, ageDeclaration: true });

    const second = loadDemo();
    expect(await second.hasSession()).toBe(true);
    // wylogowanie i ponowne wejście kodem konta
    await second.signOut();
    await expect(second.signInWithCode('NEXO-AAAA-BBBB-CCCC')).rejects.toMatchObject({ code: 'NEXO_INVALID_CODE' });
    await second.signInWithCode(code.toLowerCase());
    const me = await second.getMe();
    expect(me?.onboardingStep).toBe('profile');
    expect(me?.birthdate).toBe('1995-05-12');
    expect((await second.getConsents()).map((c) => c.kind)).toContain('special_category');
  });

  test('usunięcie konta czyści zapis', async () => {
    const first = loadDemo();
    await first.createAccount();
    await first.deleteAccount();
    const second = loadDemo();
    expect(await second.hasSession()).toBe(false);
  });

  test('bez localStorage demo działa w pamięci', async () => {
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    const api = loadDemo();
    await api.createAccount();
    expect(await api.hasSession()).toBe(true);
  });

  test('bez treningu: po „Jak to działa” konto jest aktywne, a w Odkrywaj jest tylko Szymon', async () => {
    const api = loadDemo();
    await api.createAccount();
    await api.submitAgeAndConsents({ birthdate: '1998-05-12', specialCategory: true, ageDeclaration: true });
    await api.saveProfile({ displayName: 'Ola', bio: '', city: '', gender: 'kobieta', seeking: ['mezczyzna'], minAge: 18, maxAge: 35 });
    await api.saveQuiz([2, 2, 2, 2, 2, 2, 2, 2, 2, 2], ['kawa']);
    await api.markHowItWorksSeen();
    const me = await api.getMe();
    expect(me?.status).toBe('active');
    expect(me?.onboardingStep).toBe('done');
    const names = [...(await api.getDiscover()), ...(await api.getPending())].map((c) => c.name);
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names)).toEqual(new Set(['Szymon']));
  });

  test('Szymon jest proponowany dalej po każdym wyborze, „Tak” prowadzi do stałej iskry z nim (animacja), a nowe iskry nie powstają', async () => {
    const api = loadDemo();
    await api.createAccount();
    await api.submitAgeAndConsents({ birthdate: '1998-05-12', specialCategory: true, ageDeclaration: true });
    await api.saveProfile({ displayName: 'Ola', bio: '', city: '', gender: 'kobieta', seeking: ['mezczyzna'], minAge: 18, maxAge: 35 });
    await api.saveQuiz([2, 2, 2, 2, 2, 2, 2, 2, 2, 2], ['kawa']);
    await api.markHowItWorksSeen();
    for (const decision of ['approve', 'reject', 'approve'] as const) {
      const [card] = await api.getDiscover();
      expect(card?.name).toBe('Szymon');
      expect((await api.decide(card.id, decision)).matchId).toBe(decision === 'approve' ? 'match-demo-t-m09' : null);
    }
    expect((await api.getDiscover())[0]?.name).toBe('Szymon');
    expect((await api.listSparks()).map((x) => x.name)).toEqual(['Szymon']);
  });

  test('Szymon wraca także przy starym zapisie z wcześniejszą decyzją', async () => {
    const card = { id: 'demo-t-m09', name: 'Szymon', age: 28, bio: '', city: 'Lublin', photoUrl: null, hue: 1, score: 70, breakdown: {}, sharedTags: [] };
    (globalThis as unknown as { localStorage: Storage }).localStorage.setItem('nexo-demo-v1', JSON.stringify({
      email: 'a@b.pl', signedIn: true, swipes: [], decisions: [['demo-t-m09', 'reject']],
      suggestions: [['demo-t-m09', { kind: 'discover', status: 'rejected', card }]],
      me: { displayName: 'Ola', birthdate: '1998-01-01', gender: 'kobieta', seeking: ['mezczyzna'], onboardingStep: 'done', status: 'active', answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], tags: [] },
    }));
    const api = loadDemo();
    expect((await api.getDiscover()).map((c) => c.name)).toEqual(['Szymon']);
  });

  test('Szymon jest do wyboru niezależnie od tego, kogo szukasz', async () => {
    (globalThis as unknown as { localStorage: Storage }).localStorage.setItem('nexo-demo-v1', JSON.stringify({
      email: 'a@b.pl', signedIn: true, swipes: [],
      me: { displayName: 'Kuba', birthdate: '1998-01-01', gender: 'mezczyzna', seeking: ['kobieta'], minAge: 18, maxAge: 22, onboardingStep: 'done', status: 'active', answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], tags: [] },
    }));
    const api = loadDemo();
    expect((await api.getDiscover()).map((c) => c.name)).toEqual(['Szymon']);
  });

  test('iskra z Szymonem jest w zakładce Czaty i zostaje po ponownym uruchomieniu (stare iskry znikają)', async () => {
    const old = ['match-demo-t-m01', { matchId: 'match-demo-t-m01', otherId: 'demo-t-m01', name: 'Kuba', photoUrl: null, hue: 1, status: 'active', score: 70, foundRequestBy: null }];
    (globalThis as unknown as { localStorage: Storage }).localStorage.setItem('nexo-demo-v1', JSON.stringify({
      email: 'a@b.pl', signedIn: true, swipes: [], sparks: [old],
      me: { displayName: 'Ola', birthdate: '1998-01-01', gender: 'kobieta', seeking: ['mezczyzna'], onboardingStep: 'done', status: 'active', answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], tags: [] },
    }));
    const api = loadDemo();
    const sparks = await api.listSparks();
    // bez ustalania zasad: rozmowa jest od razu otwarta, a wiadomości zostają po ponownym uruchomieniu
    expect(sparks.map((x) => [x.name, x.otherId, x.status])).toEqual([['Szymon', 'demo-t-m09', 'active']]);
    await api.sendMessage(sparks[0].matchId, 'Cześć!');
    const again = loadDemo();
    expect((await again.listMessages(sparks[0].matchId)).map((m) => m.body)).toContain('Cześć!');
    await new Promise((r) => setTimeout(r, 1300)); // odpowiedź Szymona (timer demo) przed końcem testu
  });
});
