import { PREVIEW_ID, PREVIEW_MATCH, setPreviewDisabled, withPreview } from '../src/lib/api/preview';
import type { Card, Me, NexoApi, Spark } from '../src/lib/api/types';

/** Atrapa prawdziwego API: zapisuje, co trafiło na serwer. */
function fakeBase() {
  const calls: string[] = [];
  const me = { id: 'u1', answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], tags: ['teatr'], target: null, likedTags: [], confidence: 0, samples: 0, gender: 'kobieta', birthdate: '2000-01-01' } as unknown as Me;
  const other: Card = { id: 'u2', name: 'Ola', age: 25, bio: null, city: null, photoUrl: null, hue: 0, score: 50, breakdown: {} as Card['breakdown'], sharedTags: [] };
  const spark = { matchId: 'm1', otherId: 'u2' } as Spark;
  const base = {
    getMe: async () => me,
    getDiscover: async () => [other],
    getCard: async () => other,
    decide: async (id: string) => { calls.push(`decide:${id}`); return { matchId: null }; },
    listSparks: async () => [spark],
    block: async (id: string) => { calls.push(`block:${id}`); },
    signOut: async () => { calls.push('signOut'); },
  } as unknown as NexoApi;
  return { base, calls };
}

describe('profil podglądowy na prawdziwej stronie', () => {
  test('jest w Odkrywaj i w Czatach, a decyzja nie trafia na serwer i go nie usuwa', async () => {
    const { base, calls } = fakeBase();
    const api = withPreview(base);
    const cards = await api.getDiscover();
    expect(cards.map((c) => c.id)).toEqual(['u2', PREVIEW_ID]);
    expect(cards[1].name).toBe('Szymon');
    expect(cards[1].score).toBeGreaterThan(0);

    await api.decide(PREVIEW_ID, 'reject');
    expect(calls).toEqual([]);
    expect((await api.getDiscover()).some((c) => c.id === PREVIEW_ID)).toBe(true);

    const sparks = await api.listSparks();
    expect(sparks.map((s) => s.matchId)).toEqual(['m1', PREVIEW_MATCH]);
  });

  test('wyłączony w panelu znika z Odkrywaj i Czatów, włączony wraca (12.12.2026)', async () => {
    const { base } = fakeBase();
    const api = withPreview(base);
    setPreviewDisabled(true);
    expect((await api.getDiscover()).map((c) => c.id)).toEqual(['u2']);
    expect((await api.listSparks()).map((s) => s.matchId)).toEqual(['m1']);
    expect(await api.getCard(PREVIEW_ID)).toBeNull();
    setPreviewDisabled(false);
    expect((await api.getDiscover()).map((c) => c.id)).toEqual(['u2', PREVIEW_ID]);
  });

  test('rozmowa działa od razu (bez zasad): wiadomość i odpowiedź', async () => {
    jest.useFakeTimers();
    const { base } = fakeBase();
    const api = withPreview(base);
    expect((await api.listSparks()).find((x) => x.matchId === PREVIEW_MATCH)?.status).toBe('active');
    const got: string[] = [];
    const stop = api.subscribeMessages(PREVIEW_MATCH, (m) => got.push(m.senderId));
    await api.sendMessage(PREVIEW_MATCH, 'Cześć!');
    // „pisze…” do chwili odpowiedzi (10.12.2026: odpowiedź po 3 s)
    expect((await api.chatState(PREVIEW_MATCH)).typing).toBe(true);
    jest.advanceTimersByTime(3100);
    expect(got).toEqual(['u1', PREVIEW_ID]);
    expect((await api.chatState(PREVIEW_MATCH)).typing).toBe(false);
    expect((await api.listMessages(PREVIEW_MATCH)).length).toBe(2);
    stop();
    jest.useRealTimers();
  });

  test('blokada ukrywa go tylko na urządzeniu, wylogowanie przywraca', async () => {
    const { base, calls } = fakeBase();
    const api = withPreview(base);
    await api.block(PREVIEW_ID);
    expect(calls).toEqual([]);
    expect((await api.getDiscover()).some((c) => c.id === PREVIEW_ID)).toBe(false);
    expect((await api.listSparks()).some((s) => s.matchId === PREVIEW_MATCH)).toBe(false);
    await api.signOut();
    expect((await api.getDiscover()).some((c) => c.id === PREVIEW_ID)).toBe(true);
  });
});
