import { useEffect, useRef, type CSSProperties } from 'react';
import { StyleSheet, View } from 'react-native';
import { GLASS_BLUR } from './GlassCard';
import type { LiquidGlassProps } from './LiquidGlass';
import { radius, space } from '../theme/tokens';
import { usePalette } from '../theme/palette';
import { reducedMotion } from '../lib/motion';

/**
 * „Liquid Glass” na webie (9.12.2026): szkło Nexo (te same tokeny co `GlassFill` – `GLASS_BLUR`, `glassTint`, `glassRim`)
 * plus to, czego zwykły glassmorphism nie ma:
 *  1. załamanie tła – filtr SVG (szum → `feDisplacementMap`) podpięty pod `backdrop-filter: url(#…)`;
 *  2. połysk krawędzi (specular) – jasny obrys od strony światła i miękka plama światła pod kursorem / palcem;
 *  3. zapas dla przeglądarek bez filtrów SVG w `backdrop-filter` (Safari, Firefox, Chrome na iPhonie = WebKit):
 *     zwykłe rozmycie `GLASS_BLUR` jak w reszcie aplikacji, a bez `backdrop-filter` w ogóle – ciemne, prawie pełne tło,
 *     żeby tekst był czytelny.
 * Nic nie trafia do globalnego CSS: filtr SVG jest wstawiany raz do <body>, style są lokalne.
 */

const FILTER_ID = 'nexo-liquid-glass';
/** Przy załamaniu rozmycie słabsze niż `GLASS_BLUR` – inaczej rozmycie po filtrze zmazuje załamanie (wzór: 10 px przy 30). */
const LIQUID_BLUR = Math.round(GLASS_BLUR / 3);

type Mode = 'liquid' | 'blur' | 'solid';

let mode: Mode | null = null;
/** Jaki wariant szkła umie ta przeglądarka (liczone raz). */
function glassMode(): Mode {
  if (mode) return mode;
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) return (mode = 'blur');
  const blur = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
  if (!blur) return (mode = 'solid');
  // `@supports (backdrop-filter: url(#…))` kłamie: Safari i Firefox przyjmują taki zapis, ale filtra SVG nie rysują
  // (Safari potrafi wtedy zgubić całe rozmycie). Rysuje go tylko Chromium – a na iPhonie/iPadzie każda przeglądarka to WebKit.
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const chromium = /Chrome\/|Chromium\//.test(ua) && !/Firefox\//.test(ua);
  const url = CSS.supports('backdrop-filter', `url(#${FILTER_ID}) blur(1px)`);
  return (mode = url && chromium && !apple ? 'liquid' : 'blur');
}

/** Filtr SVG (jeden na stronę), wstawiany do <body> przy pierwszym użyciu. */
function ensureFilter(scale: number): string {
  const id = `${FILTER_ID}-${scale}`;
  if (typeof document === 'undefined' || document.getElementById(id)) return id;
  const ns = 'http://www.w3.org/2000/svg';
  let svg = document.getElementById(FILTER_ID) as SVGSVGElement | null;
  if (!svg) {
    svg = document.createElementNS(ns, 'svg');
    svg.id = FILTER_ID;
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.style.pointerEvents = 'none';
    svg.appendChild(document.createElementNS(ns, 'defs'));
    document.body.appendChild(svg);
  }
  (svg.firstChild as Element).insertAdjacentHTML('beforeend',
    `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">` +
    '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.012" numOctaves="2" seed="3" result="noise" />' +
    `<feDisplacementMap in="SourceGraphic" in2="noise" scale="${scale}" xChannelSelector="R" yChannelSelector="G" />` +
    '</filter>');
  return id;
}

/** Spoczynek: światło z lewego górnego rogu (jak połysk w `GlassFill`). */
const REST = { x: 22, y: 0, o: 0.55 };

export function LiquidGlass({ shape = 'card', padded = true, refraction = 18, interactive = true, style, children, ...rest }: LiquidGlassProps) {
  const p = usePalette();
  const root = useRef<HTMLElement>(null);
  const kind = glassMode();
  const filterId = kind === 'liquid' ? ensureFilter(refraction) : null;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const cur = { ...REST };
    let goal = { ...REST };
    let frame = 0;
    const paint = () => {
      el.style.setProperty('--lg-x', `${cur.x}%`);
      el.style.setProperty('--lg-y', `${cur.y}%`);
      el.style.setProperty('--lg-o', `${cur.o}`);
      // Kąt gradientu obrysu: najjaśniej po stronie światła (CSS: 0deg = w górę, zgodnie z zegarem).
      const a = (Math.atan2(50 - cur.x, cur.y - 50) * 180) / Math.PI;
      el.style.setProperty('--lg-a', `${a}deg`);
    };
    paint();
    if (!interactive) return;
    const step = () => {
      // Miękkie dojście do celu – światło „płynie” za kursorem, a nie skacze.
      cur.x += (goal.x - cur.x) * 0.16;
      cur.y += (goal.y - cur.y) * 0.16;
      cur.o += (goal.o - cur.o) * 0.16;
      paint();
      const done = Math.abs(goal.x - cur.x) < 0.2 && Math.abs(goal.y - cur.y) < 0.2 && Math.abs(goal.o - cur.o) < 0.01;
      frame = done ? 0 : requestAnimationFrame(step);
    };
    const aim = (g: typeof goal) => {
      goal = g;
      if (reducedMotion()) { Object.assign(cur, g); paint(); return; }
      if (!frame) frame = requestAnimationFrame(step);
    };
    const move = (e: PointerEvent) => {
      if (reducedMotion()) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const clamp = (v: number) => Math.max(-10, Math.min(110, v));
      aim({ x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100), o: 1 });
    };
    const leave = () => aim({ ...REST });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
    };
  }, [interactive]);

  const backdrop: CSSProperties =
    kind === 'liquid'
      ? { backdropFilter: `url(#${filterId}) blur(${LIQUID_BLUR}px) saturate(170%) brightness(1.08)` }
      : kind === 'blur'
        ? {
          backdropFilter: `blur(${GLASS_BLUR}px) saturate(160%) brightness(1.12)`,
          WebkitBackdropFilter: `blur(${GLASS_BLUR}px) saturate(160%) brightness(1.12)`,
        }
        // Bez backdrop-filter: tło prawie pełne (kolor spod obrazu tła), żeby tekst nie ginął na zdjęciu.
        : { backgroundColor: p.backdropBase, opacity: 0.88 };

  return (
    <View
      {...rest}
      ref={root as never}
      style={[styles.root, { borderColor: p.glassRim, borderRadius: shape === 'pill' ? radius.pill : radius.lg }, padded && styles.padded, style]}
    >
      <div aria-hidden style={{ ...layer, ...backdrop }} />
      {/* Przy słabszym rozmyciu (wariant z załamaniem) odrobinę gęstsze szkło – tekst czytelny także na jasnym fragmencie zdjęcia. */}
      <div aria-hidden style={{ ...layer, backgroundColor: p.glassTint }} />
      {kind === 'liquid' ? <div aria-hidden style={{ ...layer, backgroundColor: 'rgba(20,4,14,0.10)' }} /> : null}
      <div aria-hidden style={{ ...layer, backgroundImage: SHEEN }} />
      {/* Plama światła pod kursorem / palcem. Bez mix-blend-mode: w Chrome wyłącza on backdrop-filter warstwy obok (szkło robi się przezroczyste). */}
      <div aria-hidden style={{ ...layer, backgroundImage: SPOT, opacity: 'var(--lg-o)' as unknown as number }} />
      {/* Połysk obrysu (specular): gradient w ramce 1,5 px, najjaśniej od strony światła. */}
      <div aria-hidden style={{ ...layer, ...RIM }} />
      {/* Wewnętrzne podświetlenie krawędzi – nad warstwami szkła (inset na samym kontenerze zakryłyby warstwy). */}
      <div aria-hidden style={{ ...layer, boxShadow: INNER }} />
      {children}
    </View>
  );
}

const layer: CSSProperties = { position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none' };

const SHEEN = 'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 32%, rgba(255,255,255,0) 70%, rgba(255,255,255,0.05) 100%)';
const SPOT = 'radial-gradient(circle at var(--lg-x, 22%) var(--lg-y, 0%), rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.07) 30%, rgba(255,255,255,0) 60%)';
const INNER = 'inset 0 1px 1px rgba(255,255,255,0.65), inset 0 -1px 2px rgba(255,255,255,0.18)';
const RIM_MASK = 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)';
const RIM: CSSProperties = {
  padding: 1.5,
  backgroundImage: 'linear-gradient(var(--lg-a, 135deg), rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.18) 32%, rgba(255,255,255,0.04) 55%, rgba(255,255,255,0.32) 100%)',
  WebkitMask: RIM_MASK,
  WebkitMaskComposite: 'xor',
  mask: RIM_MASK,
  maskComposite: 'exclude',
};

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    // Cień zewnętrzny z wzoru – lekki, żeby szkło odrywało się od zdjęcia.
    boxShadow: '0 12px 32px rgba(0,0,0,0.18)',
  },
  padded: { padding: space.lg },
});
