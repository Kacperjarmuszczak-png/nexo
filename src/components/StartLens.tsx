import type { ReactNode } from 'react';

/** Szklana kula na starcie jest tylko w wersji webowej (`StartLens.web.tsx`, WebGL); w aplikacji natywnej zwykły start. */
export const START_LENS = false;

export function StartLens(_: { children: ReactNode }) {
  return null;
}
