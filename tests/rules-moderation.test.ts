import { detectAbuse, normalizeText } from '../shared/matching/index.ts';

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
