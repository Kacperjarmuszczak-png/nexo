import {
  GENDERS,
  ageFromBirthdate,
  incompatibilityReason,
  isAdult,
  isAgeAllowed,
  isVisibleAsCandidate,
  orientationCompatible,
  type Gender,
} from '../supabase/functions/_shared/matching/index.ts';
import { G, person } from './helpers';

describe('orientacja: kim jestem + kogo szukam', () => {
  test('para hetero: kobieta szukająca mężczyzn i mężczyzna szukający kobiet', () => {
    expect(orientationCompatible({ gender: 'kobieta', seeking: G('mezczyzna') }, { gender: 'mezczyzna', seeking: G('kobieta') })).toBe(true);
  });

  test('para lesbijek i para gejów', () => {
    expect(orientationCompatible({ gender: 'kobieta', seeking: G('kobieta') }, { gender: 'kobieta', seeking: G('kobieta') })).toBe(true);
    expect(orientationCompatible({ gender: 'mezczyzna', seeking: G('mezczyzna') }, { gender: 'mezczyzna', seeking: G('mezczyzna') })).toBe(true);
  });

  test('gej nie trafia do mężczyzny hetero (i odwrotnie)', () => {
    const gay = { gender: 'mezczyzna' as Gender, seeking: G('mezczyzna') };
    const hetero = { gender: 'mezczyzna' as Gender, seeking: G('kobieta') };
    expect(orientationCompatible(gay, hetero)).toBe(false);
    expect(orientationCompatible(hetero, gay)).toBe(false);
  });

  test('lesbijka nie trafia do mężczyzny, nawet jeśli on szuka kobiet', () => {
    expect(orientationCompatible({ gender: 'kobieta', seeking: G('kobieta') }, { gender: 'mezczyzna', seeking: G('kobieta') })).toBe(false);
  });

  test('osoba bi pasuje do każdej osoby, która szuka jej płci', () => {
    const bi = { gender: 'kobieta' as Gender, seeking: G('kobieta', 'mezczyzna') };
    expect(orientationCompatible(bi, { gender: 'mezczyzna', seeking: G('kobieta') })).toBe(true);
    expect(orientationCompatible(bi, { gender: 'kobieta', seeking: G('kobieta') })).toBe(true);
    expect(orientationCompatible(bi, { gender: 'kobieta', seeking: G('mezczyzna') })).toBe(false);
  });

  test('osoby niebinarne i „inne” trafiają tylko do tych, którzy ich szukają', () => {
    const nb = { gender: 'niebinarna' as Gender, seeking: G('kobieta', 'niebinarna') };
    expect(orientationCompatible(nb, { gender: 'kobieta', seeking: G('niebinarna') })).toBe(true);
    expect(orientationCompatible(nb, { gender: 'kobieta', seeking: G('mezczyzna') })).toBe(false);
    expect(orientationCompatible({ gender: 'inna', seeking: G('inna') }, { gender: 'inna', seeking: G('inna') })).toBe(true);
    expect(orientationCompatible({ gender: 'inna', seeking: G('kobieta') }, { gender: 'kobieta', seeking: G('niebinarna') })).toBe(false);
  });

  test('pełna macierz: zgodność jest symetryczna i równoważna obustronnemu „szukam”', () => {
    const seekSets: Gender[][] = [];
    for (let mask = 1; mask < 1 << GENDERS.length; mask++) seekSets.push(GENDERS.filter((_, i) => mask & (1 << i)));
    for (const ga of GENDERS) for (const sa of seekSets) for (const gb of GENDERS) for (const sb of seekSets) {
      const a = { gender: ga, seeking: sa };
      const b = { gender: gb, seeking: sb };
      const r = orientationCompatible(a, b);
      expect(r).toBe(orientationCompatible(b, a));
      expect(r).toBe(sa.includes(gb) && sb.includes(ga));
    }
  });
});

describe('wiek', () => {
  const today = new Date(Date.UTC(2027, 3, 1)); // 1 kwietnia 2027
  test('liczy pełne lata z uwzględnieniem urodzin', () => {
    expect(ageFromBirthdate('2009-04-01', today)).toBe(18);
    expect(ageFromBirthdate('2009-04-02', today)).toBe(17);
    expect(ageFromBirthdate('1990-12-31', today)).toBe(36);
  });
  test('18+ dokładnie w dniu urodzin', () => {
    expect(isAdult('2009-04-01', today)).toBe(true);
    expect(isAdult('2009-04-02', today)).toBe(false);
  });
  test('odrzuca nieistniejące daty', () => {
    expect(() => ageFromBirthdate('2001-02-30', today)).toThrow();
    expect(() => ageFromBirthdate('01.02.2001', today)).toThrow();
  });
});

describe('filtry twarde', () => {
  const a = person({ gender: 'kobieta', seeking: G('mezczyzna'), age: 30, minAge: 28, maxAge: 40 });
  const b = person({ gender: 'mezczyzna', seeking: G('kobieta'), age: 35, minAge: 25, maxAge: 35 });

  test('para spełniająca wszystkie warunki', () => {
    expect(incompatibilityReason(a, b)).toBeNull();
  });
  test('ta sama osoba', () => expect(incompatibilityReason(a, a)).toBe('self'));
  test('konto zawieszone lub w trakcie rejestracji', () => {
    expect(incompatibilityReason(a, { ...b, status: 'suspended' })).toBe('inactive');
    expect(incompatibilityReason(a, { ...b, status: 'onboarding' })).toBe('inactive');
    expect(incompatibilityReason({ ...a, status: 'banned' }, b)).toBe('inactive');
  });
  test('osoba niepełnoletnia nigdy nie trafia do puli', () => {
    expect(incompatibilityReason(a, { ...b, age: 17, minAge: 18 })).toBe('underage');
  });
  test('Nexo jest dla osób 18–35: starsze konta nie trafiają do puli', () => {
    expect(incompatibilityReason(a, { ...b, age: 36 })).toBe('too_old');
    expect(incompatibilityReason({ ...a, age: 36 }, b)).toBe('too_old');
    const today = new Date(Date.UTC(2027, 3, 1));
    expect(isAgeAllowed('2009-04-01', today)).toBe(true);
    expect(isAgeAllowed('1991-04-02', today)).toBe(true);
    expect(isAgeAllowed('1991-04-01', today)).toBe(false);
    expect(isAgeAllowed('2009-04-02', today)).toBe(false);
  });
  test('przedział wieku musi pasować w obie strony', () => {
    expect(incompatibilityReason(a, { ...b, age: 27 })).toBe('age_range');
    expect(incompatibilityReason(a, { ...b, minAge: 31 })).toBe('age_range');
  });
  test('wykluczenia (decyzje, blokady, zgłoszenia, istniejące pary)', () => {
    expect(incompatibilityReason(a, b, new Set([b.id]))).toBe('excluded');
  });
});

describe('karencja nowego konta (1 godzina)', () => {
  const now = new Date('2027-04-01T12:00:00Z');
  const a = person({ gender: 'kobieta', seeking: G('mezczyzna') });
  const b = (minutesAgo: number) =>
    person({ gender: 'mezczyzna', seeking: G('kobieta'), createdAt: new Date(now.getTime() - minutesAgo * 60_000).toISOString() });

  test('konto młodsze niż godzina nie jest nikomu proponowane', () => {
    expect(incompatibilityReason(a, b(59), new Set(), now)).toBe('too_new');
    expect(isVisibleAsCandidate(b(0), now)).toBe(false);
  });
  test('po godzinie osoba trafia do propozycji', () => {
    expect(incompatibilityReason(a, b(60), new Set(), now)).toBeNull();
    expect(incompatibilityReason(a, b(24 * 60), new Set(), now)).toBeNull();
  });
  test('nowa osoba sama może już dostawać propozycje (karencja dotyczy tylko bycia proponowanym)', () => {
    const fresh = { ...a, createdAt: now.toISOString() };
    expect(incompatibilityReason(fresh, b(120), new Set(), now)).toBeNull();
  });
  test('brak daty założenia = konto traktowane jako starsze', () => {
    expect(isVisibleAsCandidate({}, now)).toBe(true);
  });
});
