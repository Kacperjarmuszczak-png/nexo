/**
 * Godzina z samych cyfr (8.12.2026, z nagrania właściciela – klawiatura numeryczna iPhone'a nie ma „:”):
 * „1930” → 19:30, „930” → 9:30, „103” → 10:3 (w trakcie pisania), „10” → 10. Dwukropek dopisuje się sam.
 */
export function formatTime(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d;
  // 4 cyfry = GG:MM; 3 cyfry – „103” to 10:3 w trakcie pisania, „930” to 9:30
  const twoDigitHour = d.length === 4 || Number(d.slice(0, 2)) <= 23 && Number(d[0]) <= 2 && Number(d[2]) <= 5;
  return twoDigitHour ? `${d.slice(0, 2)}:${d.slice(2)}` : `${d[0]}:${d.slice(1)}`;
}

/** Godzina i minuty z pola („10” = 10:00, „9:3” odrzucone), albo null. */
export function parseTime(value: string): [number, number] | null {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(formatTime(value));
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  return [Number(m[1]), Number(m[2] ?? 0)];
}
