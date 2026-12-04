/**
 * @jest-environment node
 */
import { icebreakers } from '../src/lib/icebreakers';
import { setLang } from '../src/i18n';
import type { Card } from '../src/lib/api';

const card = (over: Partial<Card> = {}): Card => ({
  id: 'x', name: 'Ola', age: 25, bio: null, city: 'Gdańsk', photoUrl: null, hue: 0, score: 80,
  breakdown: { tempo: 50, humor: 50, rozmowa: 50, granice: 50 }, sharedTags: [], ...over,
});

describe('podpowiedzi pierwszej wiadomości', () => {
  afterEach(() => setLang('pl'));

  test('zawsze 3 różne propozycje, także bez karty', () => {
    const out = icebreakers(null, null, 'm1');
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
  });

  test('wspólne zainteresowanie, to samo miasto i humor idą pierwsze', () => {
    const out = icebreakers(card({ sharedTags: ['góry'], breakdown: { tempo: 50, humor: 90, rozmowa: 50, granice: 50 } }), 'gdańsk ', 'm1');
    expect(out[0]).toBe('Też lubisz góry? Gdzie było ostatnio najpiękniej?');
    expect(out[1]).toMatch(/z okolicy/);
    expect(out[2]).toMatch(/poczucie humoru/);
  });

  test('ten sam zestaw dla tej samej rozmowy; po hiszpańsku', () => {
    const c = card({ sharedTags: ['jazz', 'kawa', 'psy'] });
    expect(icebreakers(c, null, 'abc')).toEqual(icebreakers(c, null, 'abc'));
    setLang('es');
    expect(icebreakers(card({ sharedTags: ['góry'] }), null, 'm1')[0]).toBe('¿También te gusta la montaña? ¿Dónde fue lo más bonito últimamente?');
  });
});
