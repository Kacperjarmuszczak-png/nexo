/**
 * Prawdziwe zdjęcia udostępnione za zgodą (bez metadanych, zmniejszone) – galeria jedynego profilu
 * przykładowego „Szymon” (t-m09). Konta bez zdjęcia dostają rysowany portret (Portrait).
 */
const REAL: Record<string, number[]> = {
  't-m09': [
    require('../../assets/people/szymon/01.jpg'), require('../../assets/people/szymon/02.jpg'),
    require('../../assets/people/szymon/03.jpg'),
  ],
};

/** Galeria zdjęć profilu przykładowego (id t-…, demo-t-…) albo null. */
export function realPhotosFor(seed: string | undefined): number[] | null {
  if (!seed) return null;
  return REAL[seed.replace(/^demo-/, '')] ?? null;
}
