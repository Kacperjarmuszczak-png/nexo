/** Zgłoszenia problemów, nabór testerów i panel moderatora w wersji demo. */
import { testersCsv, timeAgo } from '../src/lib/feedback';

function loadDemo() {
  let api: typeof import('../src/lib/api/demo').demoApi;
  jest.isolateModules(() => {
    api = require('../src/lib/api/demo').demoApi;
  });
  return api!;
}

describe('zgłoszenia i testerzy (demo)', () => {
  it('nowe zgłoszenie trafia na górę listy w panelu', async () => {
    const api = loadDemo();
    await api.submitFeedback({ kind: 'blad', message: 'Nie działa czat', contactEmail: ' Ja@Example.com ', platform: 'web', appVersion: '0.1.0' });
    const [first] = await api.admin.listFeedback();
    expect(first).toMatchObject({ kind: 'blad', message: 'Nie działa czat', contactEmail: 'ja@example.com', status: 'nowe' });
    await api.admin.setFeedbackStatus(first.id, 'zamkniete', 'Naprawione');
    expect((await api.admin.listFeedback())[0]).toMatchObject({ status: 'zamkniete', notes: 'Naprawione' });
  });

  it('puste zgłoszenie jest odrzucane', async () => {
    const api = loadDemo();
    await expect(api.submitFeedback({ kind: 'inne', message: ' a ', contactEmail: '', platform: '', appVersion: '' })).rejects.toMatchObject({ code: 'NEXO_FEEDBACK_EMPTY' });
  });

  it('zapis testera: bez duplikatów, wymaga zgody i poprawnego e-maila', async () => {
    const api = loadDemo();
    const base = { name: 'Ala', platform: 'ios' as const, device: 'iPhone 13', city: '', motivation: '', consent: true };
    const before = (await api.admin.listTesters()).length;
    await api.signupTester({ ...base, email: 'Nowa@Example.com' });
    await api.signupTester({ ...base, email: 'nowa@example.com', platform: 'android' });
    const list = await api.admin.listTesters();
    expect(list).toHaveLength(before + 1);
    expect(list[0]).toMatchObject({ email: 'nowa@example.com', platform: 'ios', status: 'nowy' });
    await expect(api.signupTester({ ...base, email: 'zly' })).rejects.toMatchObject({ code: 'NEXO_INVALID_EMAIL' });
    await expect(api.signupTester({ ...base, email: 'a@b.pl', consent: false })).rejects.toMatchObject({ code: 'NEXO_CONSENT_REQUIRED' });
    await expect(api.signupTester({ ...base, email: 'c@d.pl', device: ' ' })).rejects.toMatchObject({ code: 'NEXO_DEVICE_REQUIRED' });
  });

  it('rozpatrzona sprawa moderacji nie może być rozpatrzona drugi raz', async () => {
    const api = loadDemo();
    const open = (await api.admin.listModeration()).find((m) => m.status === 'open')!;
    await api.admin.resolveModeration(open.id, 'banned', 'Groźby', false);
    expect((await api.admin.listModeration()).find((m) => m.id === open.id)).toMatchObject({ status: 'banned', userStatus: 'banned' });
    await expect(api.admin.resolveModeration(open.id, 'cleared', '', false)).rejects.toMatchObject({ code: 'NEXO_QUEUE_ITEM_NOT_OPEN' });
  });
});

describe('pomocnicze', () => {
  it('CSV escapuje cudzysłowy i przecinki', () => {
    const csv = testersCsv([{ email: 'a@b.pl', name: 'Ala "A", B', platform: 'ios', device: null, city: 'Łódź', status: 'nowy', createdAt: '2026-11-29T10:00:00Z' }]);
    expect(csv.split('\n')[1]).toBe('"a@b.pl","Ala ""A"", B","ios","","Łódź","nowy","2026-11-29"');
  });
  it('czas względny', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(timeAgo('2026-11-29T11:59:50Z', now)).toBe('przed chwilą');
    expect(timeAgo('2026-11-29T09:00:00Z', now)).toBe('3 godz. temu');
    expect(timeAgo('2026-11-28T12:00:00Z', now)).toBe('wczoraj');
  });
});
