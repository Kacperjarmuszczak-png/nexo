import type { Gender, MatchPerson } from './types.ts';
import { GENDERS } from './types.ts';

export const MIN_AGE = 18;
/** Nexo jest dla osób w wieku 18–35 lat. */
export const MAX_AGE = 35;

/** Wiek w pełnych latach na dany dzień (data w formacie RRRR-MM-DD). */
export function ageFromBirthdate(birthdate: string, today: Date = new Date()): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthdate);
  if (!m) throw new Error('Nieprawidłowa data urodzenia');
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new Error('Nieprawidłowa data urodzenia');
  }
  let age = today.getUTCFullYear() - y;
  const beforeBirthday = today.getUTCMonth() + 1 < mo || (today.getUTCMonth() + 1 === mo && today.getUTCDate() < d);
  if (beforeBirthday) age--;
  return age;
}

/** Czy wiek mieści się w przedziale Nexo (18–35). */
export function isAgeAllowed(birthdate: string, today: Date = new Date()): boolean {
  const age = ageFromBirthdate(birthdate, today);
  return age >= MIN_AGE && age <= MAX_AGE;
}

export function isAdult(birthdate: string, today: Date = new Date()): boolean {
  return ageFromBirthdate(birthdate, today) >= MIN_AGE;
}

export function isGender(x: unknown): x is Gender {
  return typeof x === 'string' && (GENDERS as readonly string[]).includes(x);
}

/**
 * Orientacja w Nexo = „kim jestem” + „kogo szukam”. Para jest możliwa tylko,
 * gdy OBIE strony szukają dokładnie płci drugiej osoby. Dzięki temu nikt nie trafia
 * do kogoś, kto go nie szuka – mniej niezręcznych sytuacji, zero pola do homofobii.
 */
export function orientationCompatible(a: Pick<MatchPerson, 'gender' | 'seeking'>, b: Pick<MatchPerson, 'gender' | 'seeking'>): boolean {
  return a.seeking.includes(b.gender) && b.seeking.includes(a.gender);
}

export function ageRangeCompatible(a: Pick<MatchPerson, 'age' | 'minAge' | 'maxAge'>, b: Pick<MatchPerson, 'age' | 'minAge' | 'maxAge'>): boolean {
  return b.age >= a.minAge && b.age <= a.maxAge && a.age >= b.minAge && a.age <= b.maxAge;
}

/**
 * Karencja nowego konta: przez pewien czas od założenia Nexo nikomu tej osoby nie proponuje
 * (mniej fałszywych i jednorazowych kont). Sama osoba może w tym czasie już przeglądać propozycje.
 * Na czas testów (decyzja właściciela 29.11.2026) WYŁĄCZONA – nowe konta są proponowane od razu.
 * Przed startem przywrócić: NEW_ACCOUNT_GRACE_MS = LAUNCH_GRACE_MS.
 */
export const LAUNCH_GRACE_MS = 60 * 60 * 1000;
export const NEW_ACCOUNT_GRACE_MS = 0;

export function isVisibleAsCandidate(p: Pick<MatchPerson, 'createdAt'>, now: Date = new Date(), graceMs = NEW_ACCOUNT_GRACE_MS): boolean {
  if (!p.createdAt || graceMs <= 0) return true;
  const created = Date.parse(p.createdAt);
  return Number.isNaN(created) || now.getTime() - created >= graceMs;
}

export type IncompatibilityReason = 'self' | 'too_new' | 'inactive' | 'underage' | 'too_old' | 'orientation' | 'age_range' | 'excluded';

/**
 * Zwraca null, gdy B można zaproponować osobie A, albo powód odrzucenia
 * (przydatne w testach i logach bez danych osobowych).
 */
export function incompatibilityReason(
  a: MatchPerson,
  b: MatchPerson,
  excluded: ReadonlySet<string> = new Set(),
  now: Date = new Date(),
): IncompatibilityReason | null {
  if (a.id === b.id) return 'self';
  if (!isVisibleAsCandidate(b, now)) return 'too_new';
  if (a.status !== 'active' || b.status !== 'active') return 'inactive';
  if (a.age < MIN_AGE || b.age < MIN_AGE) return 'underage';
  if (a.age > MAX_AGE || b.age > MAX_AGE) return 'too_old';
  if (!orientationCompatible(a, b)) return 'orientation';
  if (!ageRangeCompatible(a, b)) return 'age_range';
  if (excluded.has(b.id)) return 'excluded';
  return null;
}

export function isMutuallyCompatible(a: MatchPerson, b: MatchPerson, excluded?: ReadonlySet<string>, now?: Date): boolean {
  return incompatibilityReason(a, b, excluded, now) === null;
}
