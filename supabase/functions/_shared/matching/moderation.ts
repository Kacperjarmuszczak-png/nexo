/**
 * Prosta detekcja nadużyć w wiadomościach. Ta sama normalizacja jest w SQL
 * (funkcja nexo_normalize_text) – zmieniaj obie jednocześnie.
 */
const DIACRITICS: Record<string, string> = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

export function normalizeText(input: string): string {
  let s = input.toLowerCase();
  s = [...s].map((c) => DIACRITICS[c] ?? LEET[c] ?? c).join('');
  s = s.replace(/[^a-z\s]/g, ''); // k.u.r.w.a → kurwa
  s = s.replace(/(.)\1+/g, '$1'); // powtórzenia liter
  return s.replace(/\s+/g, ' ').trim();
}

export interface AbuseCheck {
  flagged: boolean;
  matched: string[];
}

/** Skleja ciągi pojedynczych liter: „k u r w a” → „kurwa”. */
export function joinSpacedLetters(normalized: string): string {
  const out: string[] = [];
  let run = '';
  for (const tok of normalized.split(' ')) {
    if (tok.length === 1) {
      run += tok;
      continue;
    }
    if (run) out.push(run);
    run = '';
    if (tok) out.push(tok);
  }
  if (run) out.push(run);
  return out.join(' ');
}

/** Termin pasuje, gdy któreś słowo (lub fraza) wiadomości ZACZYNA SIĘ od niego. */
export function detectAbuse(text: string, terms: readonly string[]): AbuseCheck {
  const norm = ` ${joinSpacedLetters(normalizeText(text))}`;
  const matched = new Set<string>();
  for (const raw of terms) {
    const term = normalizeText(raw);
    if (term && norm.includes(` ${term}`)) matched.add(raw);
  }
  return { flagged: matched.size > 0, matched: [...matched] };
}
