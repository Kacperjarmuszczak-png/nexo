/**
 * Nick do zapisu na testy (3.12.2026): imię + pierwsza litera nazwiska + wiek, np. „WiktoriaN20”.
 * Wielkość liter i spacje dowolne („wiktoria n 20”) – zwracamy postać kanoniczną albo null, gdy nick nie pasuje.
 * Wiek 18–35 (jak w naborze).
 */
export const NICK_MIN_AGE = 18;
export const NICK_MAX_AGE = 35;

export function normalizeTesterNick(input: string): string | null {
  const m = /^(\p{L}{2,30})(\p{L})(\d{2})$/u.exec(input.replace(/[\s._-]/g, ''));
  if (!m) return null;
  const age = Number(m[3]);
  if (age < NICK_MIN_AGE || age > NICK_MAX_AGE) return null;
  const name = m[1].toLocaleLowerCase('pl');
  return `${name.charAt(0).toLocaleUpperCase('pl')}${name.slice(1)}${m[2].toLocaleUpperCase('pl')}${age}`;
}
