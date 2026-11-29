import { ageFromBirthdate, MAX_AGE, MIN_AGE } from './matching';

/**
 * Weryfikacja wieku. W MVP: data urodzenia + oświadczenie (self_declaration).
 * Przed startem można podpiąć dostawcę (np. Veriff, Persona, mObywatel) implementując ten interfejs –
 * wynik zapisuje się w profile_private.age_verification_method / age_verified_at (po stronie serwera).
 */
export interface AgeVerificationResult {
  ok: boolean;
  method: 'self_declaration' | 'document' | 'mobywatel';
  reason?: 'underage' | 'too_old' | 'invalid_date' | 'declined';
}

export interface AgeVerificationProvider {
  verify(input: { birthdate: string; declaration: boolean }): Promise<AgeVerificationResult>;
}

export const selfDeclarationProvider: AgeVerificationProvider = {
  async verify({ birthdate, declaration }) {
    if (!declaration) return { ok: false, method: 'self_declaration', reason: 'declined' };
    try {
      const age = ageFromBirthdate(birthdate);
      if (age < MIN_AGE) return { ok: false, method: 'self_declaration', reason: 'underage' };
      if (age > MAX_AGE) return { ok: false, method: 'self_declaration', reason: 'too_old' };
      return { ok: true, method: 'self_declaration' };
    } catch {
      return { ok: false, method: 'self_declaration', reason: 'invalid_date' };
    }
  },
};

export const ageVerification: AgeVerificationProvider = selfDeclarationProvider;
