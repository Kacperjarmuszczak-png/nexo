import { Platform } from 'react-native';
import { shortDevice } from '../src/lib/errorReport';

// Opis urządzenia przy kluczu dostępu i błędach z telefonów (12.12.2026: iOS 27.3 pokazywał się jako „iOS 18.7”).
describe('shortDevice', () => {
  const os = Platform.OS;
  beforeAll(() => { (Platform as { OS: string }).OS = 'web'; });
  afterAll(() => { (Platform as { OS: string }).OS = os; });

  test('Safari od iOS 26: wersja z „Version/”, bo „iPhone OS 18_7” jest zamrożone', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1';
    expect(shortDevice(ua)).toMatch(/^iOS 27\.3 · Safari/);
  });
  test('starszy iOS: wersja z „iPhone OS”', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
    expect(shortDevice(ua)).toMatch(/^iOS 17\.5 · Safari/);
  });
  test('Chrome na iPhonie bez „Version/” – bez numeru zamiast złego', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
    expect(shortDevice(ua)).toMatch(/^iOS · Chrome/);
  });
  test('Android', () => {
    expect(shortDevice('Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')).toMatch(/^Android 15 · Chrome/);
  });
});
