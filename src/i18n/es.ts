import { CONTENT } from './es/content';
import { ERRORS } from './es/errors';
import { SCREENS } from './es/screens';
import { SHARED } from './es/shared';
import { COMPONENTS } from './es/components';
import { FEATURES } from './es/features';
import { NOVELTIES } from './es/novelties';
import { UNIQUE } from './es/unique';
import { PHOTOS } from './es/photos';
import { SAFETY } from './es/safety';
import { ISLAND } from './es/island';

/** Słownik hiszpański: polski tekst → hiszpański. Podzielony na części według miejsc w aplikacji. */
export const ES: Record<string, string> = {
  ...CONTENT,
  ...ERRORS,
  ...COMPONENTS,
  ...SHARED,
  ...SCREENS,
  ...FEATURES,
  ...NOVELTIES,
  ...UNIQUE,
  ...PHOTOS,
  ...SAFETY,
  ...ISLAND,
};
