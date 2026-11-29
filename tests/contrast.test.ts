import { CONTRAST_PAIRS, MIN_TOUCH, colors, contrastRatio } from '../src/theme/tokens';

describe('dostępność tokenów', () => {
  test.each(CONTRAST_PAIRS)('%s na %s ma kontrast ≥ 4,5:1', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
  test('glassSolid jest co najmniej tak jasne jak 6% bieli na tle #1d0810 (wariant najgorszy dla kontrastu)', () => {
    const mix = (c: number) => Math.round(c * 0.94 + 255 * 0.06);
    const expected = [0x1d, 0x08, 0x10].map(mix);
    const actual = [1, 3, 5].map((i) => parseInt(colors.glassSolid.slice(i, i + 2), 16));
    actual.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(expected[i]));
  });
  test('minimalny cel dotyku 44 px', () => expect(MIN_TOUCH).toBeGreaterThanOrEqual(44));
});

describe('motyw „Grafit i złoto” (nabór, zgłoszenia, panel)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GOLD_PALETTE: g } = require('../src/theme/palette');
  const pairs: [string, string][] = [
    ['text', 'bgTop'], ['text', 'bgBottom'], ['text', 'glassSolid'], ['textMuted', 'bgTop'], ['textMuted', 'glassSolid'],
    ['accent', 'bgTop'], ['accent', 'glassSolid'], ['textOnAccent', 'accent'], ['danger', 'bgTop'], ['success', 'bgTop'],
  ];
  test.each(pairs)('%s na %s ma kontrast ≥ 4,5:1', (fg, bg) => {
    expect(contrastRatio(g[fg], g[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
