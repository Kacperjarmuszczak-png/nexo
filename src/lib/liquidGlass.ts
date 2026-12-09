import { Platform } from 'react-native';

/**
 * „Liquid Glass” (9.12.2026, z kodu właściciela): szkło, które załamuje tło jak soczewka
 * (filtr SVG feTurbulence + feDisplacementMap w `backdrop-filter`). Działa tylko w przeglądarkach
 * z silnikiem Chromium (Chrome, Edge, Samsung Internet); Safari na iPhonie nie obsługuje `url()`
 * w `backdrop-filter` i zostaje przy zwykłym rozmyciu.
 * Domyślnie włączone; `?szklo=zwykle` w adresie wraca do zwykłego szkła na tym urządzeniu (zapis w localStorage
 * `nexo-szklo`), `?szklo=plynne` włącza z powrotem.
 */
export const LIQUID_FILTER_ID = 'nexo-liquid-glass';

function wanted(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('szklo');
    if (q === 'plynne') localStorage.removeItem('nexo-szklo');
    if (q === 'zwykle') localStorage.setItem('nexo-szklo', 'zwykle');
    return localStorage.getItem('nexo-szklo') !== 'zwykle';
  } catch {
    return true;
  }
}

function supported(): boolean {
  // Ten sam test co w przykładzie: tylko Chromium zna -webkit-app-region.
  return typeof CSS !== 'undefined' && CSS.supports('-webkit-app-region', 'inherit');
}

export const LIQUID_GLASS = wanted() && supported();

if (LIQUID_GLASS && typeof document !== 'undefined' && !document.getElementById(LIQUID_FILTER_ID)) {
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><filter id="${LIQUID_FILTER_ID}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.015 0.015" numOctaves="2" seed="3" result="noise"/>
<feGaussianBlur in="noise" stdDeviation="4" result="smoothNoise"/>
<feDisplacementMap in="SourceGraphic" in2="smoothNoise" scale="28" xChannelSelector="R" yChannelSelector="G"/>
</filter></svg>`;
  document.body.appendChild(holder);
}
