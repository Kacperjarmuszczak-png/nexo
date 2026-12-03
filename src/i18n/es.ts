import { CONTENT } from './es/content';
import { ERRORS } from './es/errors';
import { SCREENS } from './es/screens';
import { SHARED } from './es/shared';
import { COMPONENTS } from './es/components';

/** Słownik hiszpański: polski tekst → hiszpański. Podzielony na części według miejsc w aplikacji. */
export const ES: Record<string, string> = {
  ...CONTENT,
  ...ERRORS,
  ...COMPONENTS,
  ...SHARED,
  ...SCREENS,
};
