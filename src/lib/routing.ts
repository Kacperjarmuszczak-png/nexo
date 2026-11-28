import type { Href } from 'expo-router';
import type { Me } from './api';

/** Dokąd skierować osobę po zalogowaniu – wznawiamy rejestrację tam, gdzie została przerwana. */
export function routeFor(me: Me | null): Href {
  if (!me) return '/';
  switch (me.onboardingStep) {
    case 'age': return '/onboarding/age-consent';
    case 'profile': return '/onboarding/profile';
    case 'quiz': return '/onboarding/quiz';
    case 'how': return '/onboarding/how-it-works';
    case 'training': return '/onboarding/training';
    default: return '/discover';
  }
}
