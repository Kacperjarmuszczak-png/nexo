import type { Gender, MatchPerson } from '../supabase/functions/_shared/matching/index.ts';

let n = 0;
export function person(overrides: Partial<MatchPerson> = {}): MatchPerson {
  n += 1;
  return {
    id: `u${String(n).padStart(3, '0')}`,
    status: 'active',
    gender: 'kobieta',
    seeking: ['mezczyzna'],
    age: 30,
    minAge: 18,
    maxAge: 99,
    answers: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    tags: [],
    ...overrides,
  };
}

export const G = (...g: Gender[]) => g;
