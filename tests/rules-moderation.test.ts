import { RULE_QUESTIONS, canSendMessage, detectAbuse, mergeRules, normalizeText, ruleLabel } from '../shared/matching/index.ts';

describe('zasady rozmowy', () => {
  test('obowiązuje wolniejsze tempo i zgoda obu stron na zdjęcia/wideo', () => {
    expect(mergeRules({ tempo: 'szybko', photos: true, video: true }, { tempo: 'powoli', photos: true, video: false })).toMatchObject({
      tempo: 'powoli', photos: true, video: false,
    });
    expect(mergeRules({ tempo: 'swobodnie', photos: false, video: true }, { tempo: 'szybko', photos: true, video: true })).toMatchObject({
      tempo: 'swobodnie', photos: false, video: true,
    });
  });
  test('nowe zasady: ostrożniejsza odpowiedź wygrywa, brak odpowiedzi = ostrożnie', () => {
    const a = { tempo: 'szybko' as const, photos: true, video: true, voice: true, socials: true, night: true, exes: false, heavyTopics: true, meet: 'szybko' as const };
    const b = { tempo: 'szybko' as const, photos: true, video: true, voice: true, socials: false, night: true, exes: true, heavyTopics: true, meet: 'po_rozmowie' as const };
    expect(mergeRules(a, b)).toEqual({ tempo: 'szybko', meet: 'po_rozmowie', photos: true, video: true, voice: true, socials: false, night: true, exes: false, heavyTopics: true });
    expect(mergeRules(a, { tempo: 'szybko', photos: true, video: true })).toMatchObject({ voice: false, meet: 'bez_presji' });
    expect(ruleLabel('voice', a)).toBe('Głosówki OK');
    expect(RULE_QUESTIONS.length).toBeGreaterThanOrEqual(9);
  });
  test('wiadomości bez limitu przy każdym tempie', () => {
    for (const tempo of ['powoli', 'swobodnie', 'szybko'] as const) expect(canSendMessage({ tempo, photos: false, video: false }, 10_000)).toBe(true);
  });
});

describe('moderacja', () => {
  const terms = ['kurw', 'zabije cie', 'spierdalaj', 'cwel'];

  test('normalizacja: wielkość liter, ogonki, leet, kropki, powtórzenia', () => {
    expect(normalizeText('KUUURWA')).toBe('kurwa');
    expect(normalizeText('k.u.r.w.a')).toBe('kurwa');
    expect(normalizeText('Zabiję Cię!!!')).toBe('zabije cie');
    expect(normalizeText('$p13rd4l4j')).toBe('spierdalaj');
  });

  test('wykrywa obelgi i groźby w różnych zapisach', () => {
    expect(detectAbuse('ty kurwo', terms).flagged).toBe(true);
    expect(detectAbuse('ZABIJĘ CIĘ', terms).matched).toEqual(['zabije cie']);
    expect(detectAbuse('k u r w a', terms).flagged).toBe(true);
    expect(detectAbuse('C-W-E-L', terms).flagged).toBe(true);
  });

  test('nie oznacza zwykłych wiadomości (brak fałszywych alarmów w środku słów)', () => {
    expect(detectAbuse('Cześć! Lubisz góry?', terms).flagged).toBe(false);
    expect(detectAbuse('Mam kurtkę w kratę', terms).flagged).toBe(false);
    expect(detectAbuse('zabiję czas przy kawie', terms).flagged).toBe(false);
  });
});
