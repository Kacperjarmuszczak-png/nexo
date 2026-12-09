import { Platform } from 'react-native';

/**
 * „Liquid Glass” (9.12.2026, z kodu i zrzutów właściciela – „Glass stays sharp. Refraction and color at every rim”):
 * szkło w środku ostre, a przy krawędziach mocno załamuje tło jak wypukła soczewka, z rozszczepieniem kolorów
 * (czerwony, zielony, niebieski przesunięte o trochę inną odległość).
 *
 * Każdy kształt (szerokość × wysokość × zaokrąglenie) dostaje własny filtr SVG z mapą przesunięć narysowaną
 * na kanwie (odległość od zaokrąglonego prostokąta → kierunek i siła załamania przy brzegu). Filtr działa
 * w `backdrop-filter: url(#…)` – tylko w Chromium (Chrome, Edge, Samsung Internet). Safari na iPhonie
 * nie zna `url()` w `backdrop-filter` i zostaje przy zwykłym rozmyciu (z kolorowymi obwódkami, `RIM`).
 *
 * Domyślnie włączone; `?szklo=zwykle` w adresie wraca do zwykłego szkła na tym urządzeniu (localStorage
 * `nexo-szklo`), `?szklo=plynne` włącza z powrotem.
 */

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
  // Tylko Chromium zna -webkit-app-region (ten sam test co w przykładzie) – i tylko on obsługuje url() w backdrop-filter.
  return typeof CSS !== 'undefined' && CSS.supports('-webkit-app-region', 'inherit');
}

const ON = wanted();
/** Załamanie przy krawędziach (Chromium). */
export const LIQUID_GLASS = ON && supported();
/** Jasne i kolorowe obwódki szkła – w każdej przeglądarce (też na iPhonie). */
export const LIQUID_RIM = ON;

let defs: SVGDefsElement | null = null;
function svgDefs(): SVGDefsElement {
  if (defs) return defs;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  defs = document.createElementNS(NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  return defs;
}

/** Odległość ze znakiem od zaokrąglonego prostokąta (ujemna w środku). */
function sdf(px: number, py: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(px) - (hw - r);
  const qy = Math.abs(py) - (hh - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Mapa przesunięć: R/G = kierunek próbkowania (do środka), siła rośnie przy brzegu jak na wypukłej krawędzi. */
function displacementMap(w: number, h: number, r: number, bevel: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(w, h);
  const hw = w / 2, hh = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw, py = y + 0.5 - hh;
      const d = -sdf(px, py, hw, hh, r); // odległość od brzegu do środka
      let dx = 0, dy = 0;
      if (d < bevel) {
        // Normalna (na zewnątrz) z różnicy odległości.
        const nx = sdf(px + 1, py, hw, hh, r) - sdf(px - 1, py, hw, hh, r);
        const ny = sdf(px, py + 1, hw, hh, r) - sdf(px, py - 1, hw, hh, r);
        const len = Math.hypot(nx, ny) || 1;
        const t = Math.min(1, Math.max(0, 1 - d / bevel));
        // Profil wypukłej krawędzi: nachylenie rośnie stromo tuż przy brzegu.
        const mag = 1 - Math.sqrt(1 - t * t);
        dx = (-nx / len) * mag;
        dy = (-ny / len) * mag;
      }
      const i = (y * w + x) * 4;
      img.data[i] = Math.round(128 + dx * 127);
      img.data[i + 1] = Math.round(128 + dy * 127);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

const cache = new Map<string, string>();
const MAX_FILTERS = 80;

/** Id filtra SVG dla kształtu (tworzy go raz; najstarsze ponad limit znikają). */
export function liquidFilter(width: number, height: number, radius: number): string | null {
  if (!LIQUID_GLASS) return null;
  const w = Math.round(width), h = Math.round(height);
  if (w < 8 || h < 8) return null;
  const r = Math.max(0, Math.min(Math.round(radius), Math.floor(Math.min(w, h) / 2)));
  const key = `${w}x${h}r${r}`;
  const known = cache.get(key);
  if (known) {
    cache.delete(key);
    cache.set(key, known); // ostatnio używany na koniec
    return known;
  }
  const bevel = Math.max(6, Math.min(26, Math.min(w, h) * 0.32));
  const href = displacementMap(w, h, r, bevel);
  if (!href) return null;
  const scale = bevel * 1.5; // najwyżej ok. 0,75 szerokości krawędzi przesunięcia
  const id = `nexo-lg-${key}`;
  const NS = 'http://www.w3.org/2000/svg';
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('x', '0');
  f.setAttribute('y', '0');
  f.setAttribute('width', String(w));
  f.setAttribute('height', String(h));
  f.setAttribute('filterUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  const ch = (name: string, k: number, row: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${(scale * k).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d${name}"/>` +
    `<feColorMatrix in="d${name}" type="matrix" values="${row} 0 0 0 1 0" result="${name}"/>`;
  f.innerHTML =
    `<feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="raw"/>` +
    '<feGaussianBlur in="raw" stdDeviation="1" result="map"/>' +
    ch('r', 1, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0') +
    ch('g', 1.035, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0') +
    ch('b', 1.07, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0') +
    '<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>';
  svgDefs().appendChild(f);
  cache.set(key, id);
  while (cache.size > MAX_FILTERS) {
    const [oldKey, oldId] = cache.entries().next().value as [string, string];
    cache.delete(oldKey);
    document.getElementById(oldId)?.remove();
  }
  return id;
}

/** Promień zaokrąglenia rodzica (px; 50% itp. przeliczone z rozmiaru). */
export function radiusOf(el: HTMLElement, w: number, h: number): number {
  const parent = el.parentElement;
  if (!parent) return 0;
  const raw = getComputedStyle(parent).borderTopLeftRadius || '0';
  const v = parseFloat(raw);
  if (raw.endsWith('%')) return (Math.min(w, h) * v) / 100;
  return Number.isFinite(v) ? v : 0;
}
