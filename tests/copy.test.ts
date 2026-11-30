import { messagesLabel } from '../src/content/copy';

test('licznik wiadomości – odmiana', () => {
  expect(messagesLabel(0)).toBe('0 wiadomości');
  expect(messagesLabel(1)).toBe('1 wiadomość');
  expect(messagesLabel(2)).toBe('2 wiadomości');
  expect(messagesLabel(5)).toBe('5 wiadomości');
  expect(messagesLabel(22)).toBe('22 wiadomości');
});

describe('opis typu zdaniami', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { describeSeeking } = require('../src/content/copy');
  test('kogo szukasz, wiek, wygląd i styl życia – bez „Bez znaczenia”', () => {
    const text = describeSeeking({
      seeking: ['mezczyzna'], minAge: 20, maxAge: 30,
      lookPrefs: { wlosy: ['blond', 'brazowe'], zarost: ['brak', 'lekki'], wzrost: ['sredni', 'wysoki'], tatuaze: ['kilka'], okulary: ['tak', 'nie'], palenie: ['nie'], sport: ['regularnie'] },
    });
    expect(text).toBe('Szukasz mężczyzn w wieku 20–30 lat. Podobają Ci się osoby z blond lub brązowymi włosami, gładko ogolone lub z lekkim zarostem, o wzroście 165–180 cm lub ponad 180 cm i z kilkoma tatuażami. Najlepiej niepalące i regularnie uprawiające sport.');
  });
  test('bez gustu – tylko kogo i w jakim wieku', () => {
    expect(describeSeeking({ seeking: ['kobieta', 'niebinarna'], minAge: 18, maxAge: 35, lookPrefs: {} })).toBe('Szukasz kobiet i osób niebinarnych w wieku 18–35 lat.');
  });
});
