/** Test w przeglądarce (12.12.2026): `npm run e2e` – buduje stronę bez demo i przechodzi ścieżkę główną na lokalnym serwerze. */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/e2e/**/*.e2e.ts'],
  testTimeout: 240_000,
};
