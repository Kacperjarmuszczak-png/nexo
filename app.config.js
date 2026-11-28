// Rozszerza app.json. EXPO_BASE_URL ustawia podścieżkę dla wersji web (np. /nexo na GitHub Pages).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...(config.experiments ?? {}), ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
