import { scamWarning } from '../shared/scam.ts';
import { PAIR_QUESTIONS, pairQuestionIndex } from '../shared/pairQuestions.ts';

describe('ostrzeżenie przed oszustwem (8.12.2026)', () => {
  test.each([
    ['Pożycz mi stówę, oddam jutro', 'money'],
    ['Wyślij kod BLIK, proszę', 'money'],
    ['Zainwestuj w krypto, 20% dziennie', 'money'],
    ['Potrzebuję 500 zł na bilet', 'money'],
    ['Kup mi kartę podarunkową', 'money'],
    ['¿Me haces un Bizum de 50 euros?', 'money'],
    ['Nr konta 61 1090 1014 0000 0712 1981 2874', 'account'],
    ['Podaj numer karty i CVV', 'account'],
    ['ES91 2100 0418 4502 0005 1332', 'account'],
    ['Wejdź na https://bit.ly/abc', 'link'],
    ['zobacz moje zdjęcia na hot-photos.xyz', 'link'],
  ])('%s → %s', (text, kind) => expect(scamWarning(text)).toBe(kind));

  test.each([
    'Kasia mówiła, że lubisz góry', 'Mam 2 koty i psa', 'Mój numer: 600 700 800', 'Spotkajmy się o 19:30',
    'Kasa w Biedronce była zamknięta haha', 'Pieczemy ciasto?', 'Instagram: @ola.nowak', 'Mam 26 lat i 180 cm wzrostu',
  ])('bez ostrzeżenia: %s', (text) => expect(scamWarning(text)).toBeNull());
});

describe('pytanie dnia', () => {
  test('po 4 odpowiedzi; kolejne dni bez powtórek przez cały zestaw', () => {
    expect(PAIR_QUESTIONS.every((q) => q.options.length === 4)).toBe(true);
    const days = Array.from({ length: PAIR_QUESTIONS.length }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10));
    expect(new Set(days.map((d) => pairQuestionIndex('m-1', d))).size).toBe(PAIR_QUESTIONS.length);
  });
});

import { formatTime, parseTime } from '../src/lib/timeInput';
describe('godzina randki z samych cyfr', () => {
  test.each([['10', '10', [10, 0]], ['1030', '10:30', [10, 30]], ['930', '9:30', [9, 30]], ['1930', '19:30', [19, 30]], ['19:30', '19:30', [19, 30]], ['7', '7', [7, 0]], ['2500', '25:00', null]])(
    '%s → %s', (raw, shown, parsed) => {
      expect(formatTime(raw)).toBe(shown);
      expect(parseTime(raw)).toEqual(parsed);
    });
});
