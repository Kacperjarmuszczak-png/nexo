/**
 * Ostrzeżenie przed oszustwem (8.12.2026): wiadomość z prośbą o pieniądze, numerem konta/karty albo linkiem
 * dochodzi normalnie, ale odbiorca widzi pod nią ostrzeżenie. Nic nie blokuje i nikogo nie zawiesza –
 * od tego jest `detectAbuse` (obraźliwe treści). Polski i hiszpański.
 */
export type ScamWarning = 'account' | 'money' | 'link';

const plain = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Numer konta, karty lub prośba o dane do płatności (najpoważniejsze). */
const ACCOUNT = [
  /\b[a-z]{2}\d{2}(?:[ -]?\d{4}){4,7}\b/, // IBAN (PL61 1090 1014 …, ES91 2100 …)
  /(?:^|[^\d])\d(?:[ -]?\d){15,25}(?:[^\d]|$)/, // 16–26 cyfr: karta albo numer konta
  /\b(?:numer|nr\.?|numero de) ?(?:konta|karty|rachunku|cuenta|tarjeta)\b/,
  /\bcvv\b|\bcvc\b|\bkod(?:u|em)? (?:sms|z sms|weryfikacyjn)/,
  /\bdane (?:do )?(?:karty|logowania|przelewu)\b|\bhaslo do (?:banku|konta)\b/,
];

/** Pieniądze: pożyczka, przelew, BLIK, kryptowaluty, karty podarunkowe, kwoty. */
const MONEY = [
  /\bblik\w*/, /\bprzelew\w*/, /\bprzelej\w*/, /\bpozycz\w*/, /\bpieni[ae]dz\w*/, /\bkas[ey]\b/, /\bhajs\w*/,
  /\bwyslij mi (?:troche |kilka |\d)/, /\bdoladowan\w*/, /\bwestern union\b/, /\bpaypal\b/, /\brevolut\b/, /\bbizum\b/,
  /\bkrypto\w*/, /\bbitcoin\w*/, /\bbtc\b/, /\busdt\b/, /\binwestyc\w*/, /\binwestuj\w*/, /\bzysk\w* (?:dzienn|gwarant)/,
  /\bkart\w* podarunkow\w*/, /\bgift ?card\w*/, /\btarjeta\w* regalo\b/,
  /\d+(?:[.,]\d+)? ?(?:zl|pln|zlotych|eur|euro|euros|usd|\$|€)(?![a-z])/, /(?:\$|€) ?\d/,
  /\bdinero\b/, /\bprest(?:amo|ame|ar|as)\b/, /\btransferencia\w*/, /\binversion\w*/, /\binvierte\w*/,
];

/** Linki i adresy stron. */
const LINK = [
  /https?:\/\//, /\bwww\./,
  /\b[a-z0-9-]{2,}\.(?:com|pl|net|org|io|me|ly|xyz|link|app|info|es|ru|site|online|shop|top|click|biz|cc|gg|co|to)(?:\/|\b)/,
];

/** Rodzaj ostrzeżenia dla wiadomości albo null. Najpoważniejsze wygrywa: konto/karta > pieniądze > link. */
export function scamWarning(text: string): ScamWarning | null {
  const s = plain(text);
  if (ACCOUNT.some((r) => r.test(s))) return 'account';
  if (MONEY.some((r) => r.test(s))) return 'money';
  if (LINK.some((r) => r.test(s))) return 'link';
  return null;
}
