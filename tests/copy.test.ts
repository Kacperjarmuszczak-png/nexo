import { messagesLabel } from '../src/content/copy';

test('licznik wiadomości – odmiana', () => {
  expect(messagesLabel(0)).toBe('0 wiadomości');
  expect(messagesLabel(1)).toBe('1 wiadomość');
  expect(messagesLabel(2)).toBe('2 wiadomości');
  expect(messagesLabel(5)).toBe('5 wiadomości');
  expect(messagesLabel(22)).toBe('22 wiadomości');
});
