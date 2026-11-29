import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Na webie: gdy ekran otwarto w aplikacji bez przeładowania strony, podmieniamy manifest i nazwę,
 * żeby „Do ekranu początkowego” dodało osobną ikonę (np. „Nexo Panel”) otwierającą od razu ten ekran.
 * Przy bezpośrednim wejściu na adres to samo robią pliki admin.html / testy.html (scripts/prepare-pages.py).
 */
export function useOwnManifest(file: 'panel' | 'testy', title: string) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const meta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    const href = link?.getAttribute('href') ?? null;
    if (link && href) link.setAttribute('href', href.replace(/manifest(-\w+)?\.webmanifest/, `manifest-${file}.webmanifest`));
    if (meta) meta.content = title;
    document.title = title;
    return () => {
      if (link && href) link.setAttribute('href', href.replace(/manifest(-\w+)?\.webmanifest/, 'manifest.webmanifest'));
      if (meta) meta.content = 'Nexo';
      document.title = 'Nexo – Ktoś, kto ma podobnie.';
    };
  }, [file, title]);
}

/**
 * Przejście do ekranu z własną ikoną (/testy, /admin). Na webie pełne wczytanie adresu: iPhone czyta manifest
 * tylko przy wczytaniu strony, więc bez tego „Do ekranu początkowego” dodałoby ikonę głównej aplikacji.
 */
export function openOwnApp(path: '/testy' | '/admin', push: (p: '/testy' | '/admin') => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(path);
    return;
  }
  push(path);
}
