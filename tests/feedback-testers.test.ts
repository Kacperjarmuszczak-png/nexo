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
    const shot = [{ uri: 'blob:zrzut', video: false }];
    // bez zdjęcia ani nagrania – odmowa
    await expect(api.submitFeedback({ kind: 'blad', message: 'Nie działa czat', contactEmail: '', platform: 'web', appVersion: '0.1.0' }, [])).rejects.toMatchObject({ code: 'NEXO_FEEDBACK_MEDIA' });
    await api.submitFeedback({ kind: 'blad', message: 'Nie działa czat', contactEmail: ' Ja@Example.com ', platform: 'web', appVersion: '0.1.0' }, shot);
    const [first] = await api.admin.listFeedback();
    expect(first).toMatchObject({ kind: 'blad', message: 'Nie działa czat', contactEmail: 'ja@example.com', status: 'nowe', photos: ['blob:zrzut'] });
    await api.admin.setFeedbackStatus(first.id, 'zamkniete', 'Naprawione');
    expect((await api.admin.listFeedback())[0]).toMatchObject({ status: 'zamkniete', notes: 'Naprawione' });
    // pomysł bez plików przechodzi
    await api.submitFeedback({ kind: 'pomysl', message: 'Tryb ciemny w panelu', contactEmail: '', platform: 'web', appVersion: '0.1.0' }, []);
    expect((await api.admin.listFeedback())[0]).toMatchObject({ kind: 'pomysl', photos: [] });
  });

  it('zgłoszenie bez opisu (min. 10 znaków) jest odrzucane', async () => {
    const api = loadDemo();
    await expect(api.submitFeedback({ kind: 'inne', message: ' krótko ', contactEmail: '', platform: '', appVersion: '' }, [{ uri: 'x', video: true }])).rejects.toMatchObject({ code: 'NEXO_FEEDBACK_EMPTY' });
  });

  it('zapis testera: bez e-maila, wymaga imienia, urządzenia i zgody', async () => {
    const api = loadDemo();
    const base = { name: 'ala b 22', password: 'tajne123', platform: 'ios' as const, device: 'iPhone 13', city: '', motivation: '', consent: true };
    const before = (await api.admin.listTesters()).length;
    await api.signupTester(base);
    const list = await api.admin.listTesters();
    expect(list).toHaveLength(before + 1);
    expect(list[0]).toMatchObject({ name: 'AlaB22', platform: 'ios', device: 'iPhone 13', status: 'nowy' });
    expect(list[0]).not.toHaveProperty('email');
    await expect(api.signupTester({ ...base, name: '  ' })).rejects.toMatchObject({ code: 'NEXO_NAME_REQUIRED' });
    await expect(api.signupTester({ ...base, consent: false })).rejects.toMatchObject({ code: 'NEXO_CONSENT_REQUIRED' });
    await expect(api.signupTester({ ...base, device: ' ' })).rejects.toMatchObject({ code: 'NEXO_DEVICE_REQUIRED' });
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
    const csv = testersCsv([{ name: 'Ala "A", B', platform: 'ios', device: null, city: 'Łódź', status: 'nowy', createdAt: '2026-11-29T10:00:00Z' }]);
    expect(csv.split('\n')[0]).toBe('imie,platforma,urzadzenie,miasto,status,zapis');
    expect(csv.split('\n')[1]).toBe('"Ala ""A"", B","ios","","Łódź","nowy","2026-11-29"');
  });
  it('czas względny', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(timeAgo('2026-11-29T11:59:50Z', now)).toBe('przed chwilą');
    expect(timeAgo('2026-11-29T09:00:00Z', now)).toBe('3 godz. temu');
    expect(timeAgo('2026-11-28T12:00:00Z', now)).toBe('wczoraj');
  });
});

describe('nick testera', () => {
  const { normalizeTesterNick } = require('../shared/testerNick.ts');
  it('imię + litera nazwiska + wiek, dowolna wielkość liter i spacje', () => {
    expect(normalizeTesterNick('WiktoriaN20')).toBe('WiktoriaN20');
    expect(normalizeTesterNick(' wiktoria n 20 ')).toBe('WiktoriaN20');
    expect(normalizeTesterNick('ŁUCJAŻ35')).toBe('ŁucjaŻ35');
    for (const bad of ['Wiktoria', 'WiktoriaN', 'WiktoriaN17', 'WiktoriaN36', 'WiktoriaN2', 'W N20', 'Wiktoria N 20 lat']) expect(normalizeTesterNick(bad)).toBeNull();
  });
});
