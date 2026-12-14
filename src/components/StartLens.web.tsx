import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, useFonts } from '@expo-google-fonts/instrument-serif';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { reducedMotion } from '../lib/motion';
import { setRefractBackdrop } from '../lib/refraction';
import { screenShown } from '../lib/startup';
import { t } from '../i18n';

/**
 * Start ze szklaną kulą (14.12.2026, z nagrania właściciela – „Ma być to samo”, ciemne tło z artefaktu
 * „Nexo – szklana kula na start”). Tylko web (WebGL); w aplikacji natywnej zwykły start.
 *
 * Na dole leży duża, prawie przezroczysta kula. Dotknięcie: kula się spłaszcza, dolny brzeg świeci na niebiesko-fioletowo,
 * pierwszy napis gaśnie. Ciągnięta w górę robi się mniejsza i niesie „Poznaj nexo.” – w środku powiększa, przy brzegu obraz
 * zawija się do środka (jak w szklanej kuli), każdy kolor trochę inaczej – tęczowe łuki. Puszczona wyżej niż `RELEASE_AT`
 * maleje do małej bańki, napis zostaje, z bańki wylatują bańki z emotkami, pojawiają się przyciski (`children`).
 * Samo dotknięcie bez przeciągania odtwarza ruch. Raz odsłonięta w tej karcie – dalej od razu stan końcowy (`SEEN_KEY`).
 */

const SEEN_KEY = 'nexo-start-kula';
/** Rozmiar płótna kuli w px CSS (skalowane do bieżącego promienia). */
const LC = 260;
/** Rozmiar płótna źródłowego (to, co kula „widzi”: 2 promienie w każdą stronę). */
const SD = 512;
const INK = '#f6e9ef';
const SUB = 'rgba(246,233,239,0.6)';
const BUBS = ['🔥', '🍩', '👾', '🎧', '☕', '🌿', '🎨', '🍕', '🐶', '🎬'];
/** Miejsca baniek względem małej bańki (przesunięcie w px; w pionie skalowane na niskich ekranach). */
const SPOTS: [number, number][] = [[0, -42], [-20, -70], [18, -86], [-6, -108], [-36, -118], [32, -124], [4, -142], [-24, -158], [30, -166], [-2, -182]];
/** Puszczona kula domyka się, gdy jest wyżej niż ta część dostępnej wysokości. */
const RELEASE_AT = 0.78;

const SERIF = 'InstrumentSerif_400Regular, Georgia, serif';
const SERIF_I = 'InstrumentSerif_400Regular_Italic, Georgia, serif';

const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;varying vec2 v;uniform sampler2D t;uniform float sp;uniform float glow;
float fold(float r,float k){float e=smoothstep(0.46,1.0,r);return r-k*e*e*r;}
vec2 at(float k){float r=length(v);return v*(fold(r,k)/max(r,1e-4))/1.4;}
void main(){
  float r=length(v);
  float a=smoothstep(1.0,0.985,r);
  if(a<=0.0){gl_FragColor=vec4(0.0);return;}
  float k=0.66+0.08*sp;
  vec3 s1=texture2D(t,0.5+at(k*0.84)/4.0).rgb;
  vec3 s2=texture2D(t,0.5+at(k)/4.0).rgb;
  vec3 s3=texture2D(t,0.5+at(k*1.20)/4.0).rgb;
  vec3 d=vec3(s1.r,s2.g,s3.b)-s2;
  float rim=smoothstep(0.5,0.95,r);
  vec3 col=s2+d*(1.0+2.2*rim);
  float l=dot(d,d);
  vec3 hue=0.5+0.5*cos(6.2831*(atan(v.y,v.x)/6.2831+r*1.7+vec3(0.0,0.33,0.67)));
  col=mix(col,hue*0.95,clamp(l*9.0,0.0,0.65)*rim);
  float ring=smoothstep(0.93,0.985,r)*smoothstep(1.0,0.985,r);
  col=mix(col,vec3(1.0),ring*0.55);
  float band=smoothstep(0.74,0.93,r)*smoothstep(1.0,0.95,r)*smoothstep(-0.1,-0.7,v.y);
  vec3 gc=mix(vec3(0.20,0.30,1.0),vec3(0.70,0.35,1.0),smoothstep(0.1,0.7,abs(v.x)));
  col=mix(col,gc,clamp(band*glow*1.25,0.0,1.0));
  gl_FragColor=vec4(clamp(col,0.0,1.0)*a,a);
}`;

const CSS = `
@keyframes nexo-kula-fl{to{translate:var(--fx,2px) var(--fy,-5px)}}
@keyframes nexo-kula-up{50%{transform:translateY(-5px) rotate(45deg)}}
.nexo-kula-bub{position:absolute;left:0;top:0;border-radius:50%;display:grid;place-items:center;overflow:hidden;background:rgba(255,255,255,.25);box-shadow:0 3px 8px rgba(0,0,0,.25)}
.nexo-kula-bub:after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 33% 27%,rgba(255,255,255,.85),rgba(255,255,255,0) 22%),radial-gradient(circle,rgba(255,255,255,0) 60%,rgba(255,255,255,.6) 100%)}
.nexo-kula-bub span{display:block;line-height:1;filter:saturate(1.25)}
.nexo-kula-fl{position:absolute;left:0;top:0;animation:nexo-kula-fl var(--d,3s) ease-in-out infinite alternate}
.nexo-kula-hint:before{content:"";display:block;margin:0 auto 6px;width:9px;height:9px;border-left:2px solid currentColor;border-top:2px solid currentColor;transform:rotate(45deg);animation:nexo-kula-up 1.4s ease-in-out infinite}
@media(prefers-reduced-motion:reduce){.nexo-kula-fl,.nexo-kula-hint:before{animation:none}}
`;

/** Tło: ciemna śliwka z bordową poświatą – to samo w CSS i na płótnie, które widzi kula. */
function backdropCss(): string {
  return 'radial-gradient(ellipse 90% 55% at 50% 46%,#3d1027 0%,#1a0710 55%,#0a0306 100%)';
}
function paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.translate(w / 2, h * 0.46);
  ctx.scale(1, (0.55 * h) / (0.9 * w));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.9);
  g.addColorStop(0, '#3d1027'); g.addColorStop(0.55, '#1a0710'); g.addColorStop(1, '#0a0306');
  ctx.fillStyle = g;
  ctx.fillRect(-w * 3, -h * 3, w * 6, h * 6);
  ctx.restore();
}

function seenBefore(): boolean {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}

export const START_LENS = true;

export function StartLens({ children }: { children: ReactNode }) {
  const [fonts] = useFonts({ InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic });
  const [revealed, setRevealed] = useState(() => seenBefore() || reducedMotion());
  const root = useRef<HTMLDivElement>(null);
  const cta = useRef<HTMLDivElement>(null);

  useEffect(() => {
    screenShown();
    // szkło przycisków załamuje to samo ciemne tło, a nie zachód słońca
    setRefractBackdrop(paintBackdrop);
    return () => setRefractBackdrop(null);
  }, []);

  useEffect(() => {
    const el = root.current, box = cta.current;
    if (!fonts || !el || !box) return;
    return mount(el, box, revealed, () => setRevealed(true));
    // Montowane raz po wczytaniu czcionek; `revealed` czytane tylko na starcie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts]);

  return (
    <div
      ref={root}
      style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: backdropCss(), touchAction: revealed ? 'auto' : 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 1 }}
    >
      <style>{CSS}</style>
      <div
        ref={cta}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 7, padding: '0 24px calc(env(safe-area-inset-bottom) + 16px)',
          display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 520, margin: '0 auto',
          opacity: revealed ? 1 : 0, transform: revealed ? 'none' : 'translateY(14px)', pointerEvents: revealed ? 'auto' : 'none',
          transition: 'opacity .7s ease, transform .7s cubic-bezier(.2,.8,.2,1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Cała scena (DOM + WebGL) poza Reactem – ruch co klatkę bez renderów. Zwraca sprzątanie. */
function mount(el: HTMLDivElement, box: HTMLDivElement, startRevealed: boolean, onReveal: () => void): () => void {
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  let W = el.clientWidth, H = el.clientHeight;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const nodes: HTMLElement[] = [];
  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string) => {
    const n = document.createElement(tag); n.style.cssText = css; if (text != null) n.textContent = text;
    el.insertBefore(n, box); nodes.push(n); return n;
  };

  // układ: treść w miejscu nad przyciskami
  const layout = () => {
    const avail = H - box.offsetHeight;
    const titleY = Math.max(190, Math.min(avail * 0.66, avail - 64));
    const seedY = titleY - 62;
    return {
      titleY, seedY, taY: titleY - 34,
      fy: Math.max(0.45, Math.min(1, (seedY - 60) / 190)),
      rest: { x: W / 2, y: H - 30, r: Math.min(122, W * 0.31) },
      dragR: Math.min(84, W * 0.215),
    };
  };
  let L = layout();

  const text = 'position:absolute;left:0;right:0;text-align:center;white-space:nowrap;pointer-events:none;color:' + INK;
  const ta = add('div', `${text};font:27px/1.12 ${SERIF};transform:translateY(-50%);transition:opacity .45s,filter .45s`);
  ta.append(t('Ktoś, kto ma podobnie,'), document.createElement('br'), t('już tu jest.'));
  const tb = add('div', `${text};font:38px/1.1 ${SERIF};transform:translateY(-50%);opacity:0`);
  const nexo = document.createElement('span'); nexo.style.fontFamily = SERIF_I; nexo.textContent = 'nexo.';
  tb.append(t('Poznaj') + ' ', nexo);
  const sub = add('div', `${text};white-space:normal;padding:0 40px;font:19px/1.25 ${SERIF};color:${SUB};opacity:0`);
  sub.append(t('Randki od tego, kim jesteś,'), document.createElement('br'), t('a nie tylko od zdjęcia.'));
  const hint = add('div', `${text};bottom:calc(env(safe-area-inset-bottom) + 22px);color:${SUB};font:500 14px/1.2 PlusJakartaSans_500Medium,sans-serif;z-index:6;transition:opacity .3s`, t('Przeciągnij kulę w górę'));
  hint.className = 'nexo-kula-hint';
  const place = () => {
    ta.style.top = L.taY + 'px';
    tb.style.top = L.titleY + 'px';
    sub.style.top = L.titleY + 26 + 'px';
  };
  place();

  // ---------- WebGL ----------
  const lens = add('canvas', `position:absolute;left:0;top:0;width:${LC}px;height:${LC}px;margin:${-LC / 2}px 0 0 ${-LC / 2}px;pointer-events:none;z-index:5`) as HTMLCanvasElement;
  lens.width = lens.height = Math.round(LC * dpr);
  const src = document.createElement('canvas'); src.width = src.height = SD;
  const sx = src.getContext('2d');
  const gl = lens.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  let uSp: WebGLUniformLocation | null = null, uGlow: WebGLUniformLocation | null = null;
  const glOk = !!gl && !!sx && (() => {
    const sh = (type: number, code: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, code); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    uSp = gl.getUniformLocation(prog, 'sp'); uGlow = gl.getUniformLocation(prog, 'glow');
    gl.viewport(0, 0, lens.width, lens.height);
    return true;
  })();

  type Phase = 'rest' | 'press' | 'drag' | 'end';
  let phase: Phase = 'rest';
  const st = { x: L.rest.x, y: L.rest.y, r: L.rest.r, tx: L.rest.x, ty: L.rest.y, tr: L.rest.r, speed: 0, glow: 0, tglow: 0, sqx: 1, sqy: 1, ta: 1, tta: 1, carry: 0, tcarry: 0 };

  const drawTitle = (ctx: CanvasRenderingContext2D, cx: number, cy: number, alpha: number) => {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const a = t('Poznaj') + ' ', b = 'nexo.';
    ctx.font = `38px ${SERIF}`; const wa = ctx.measureText(a).width;
    ctx.font = `38px ${SERIF_I}`; const wb = ctx.measureText(b).width;
    const x0 = cx - (wa + wb) / 2;
    ctx.font = `38px ${SERIF}`; ctx.fillText(a, x0, cy);
    ctx.font = `38px ${SERIF_I}`; ctx.fillText(b, x0 + wa, cy);
    ctx.globalAlpha = 1;
  };

  const render = () => {
    if (!glOk || !gl || !sx) return;
    const r = st.r, k = SD / (4 * r);
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, SD, SD);
    sx.setTransform(k, 0, 0, k, -(st.x - 2 * r) * k, -(st.y - 2 * r) * k);
    paintBackdrop(sx, W, H);
    if (st.ta > 0.01) {
      sx.globalAlpha = st.ta; sx.fillStyle = INK; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = `27px ${SERIF}`;
      sx.fillText(t('Ktoś, kto ma podobnie,'), W / 2, L.taY - 15); sx.fillText(t('już tu jest.'), W / 2, L.taY + 15); sx.globalAlpha = 1;
    }
    drawTitle(sx, st.x, st.y, st.carry);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.uniform1f(uSp, Math.min(1, st.speed)); gl.uniform1f(uGlow, st.glow);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const s = r / (LC / 2);
    lens.style.transform = `translate(${st.x}px,${st.y}px) scale(${s * st.sqx},${s * st.sqy})`;
  };

  // ruch: sprężyna do celu; pętla stoi, gdy wszystko na miejscu
  let raf = 0;
  const step = () => {
    raf = 0;
    const ease = phase === 'drag' ? 0.28 : 0.14;
    const dx = st.tx - st.x, dy = st.ty - st.y;
    st.x += dx * ease; st.y += dy * ease;
    st.r += (st.tr - st.r) * 0.12;
    st.glow += (st.tglow - st.glow) * 0.15;
    st.ta += (st.tta - st.ta) * 0.12;
    st.carry += (st.tcarry - st.carry) * 0.12;
    if (st.tcarry === 0 && st.carry < 0.03) st.carry = 0;
    st.speed += (Math.min(1, Math.hypot(dx, dy) / 30) - st.speed) * 0.25;
    const press = phase === 'press' ? 1 : 0;
    const tsx = 1 + press * 0.12 + st.speed * 0.06, tsy = 1 - press * 0.42 + st.speed * 0.04;
    st.sqx += (tsx - st.sqx) * 0.18; st.sqy += (tsy - st.sqy) * 0.18;
    ta.style.opacity = String(st.ta);
    ta.style.filter = `blur(${(1 - st.ta) * 6}px)`;
    hint.style.opacity = phase === 'rest' ? String(st.ta) : '0';
    render();
    const moving = Math.abs(dx) + Math.abs(dy) + Math.abs(st.tr - st.r) + Math.abs(st.tglow - st.glow) + Math.abs(st.tta - st.ta) + Math.abs(st.tcarry - st.carry)
      + Math.abs(tsx - st.sqx) + Math.abs(tsy - st.sqy) + st.speed > 0.02;
    if (moving || phase === 'drag') kick();
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

  const at = (ms: number, f: () => void) => { timers.push(setTimeout(f, ms)); };
  const anim = (n: Element, kf: Keyframe[], o: KeyframeAnimationOptions) => n.animate(kf, { fill: 'forwards', easing: 'cubic-bezier(.2,.8,.2,1)', ...o });

  const bubble = (i: number, animate: boolean) => {
    const s = 26 + (i * 7) % 12, [ox, oy] = SPOTS[i], x = W / 2 + ox, y = L.seedY + oy * L.fy;
    const fl = add('div', `--d:${(1.8 + Math.random() * 1.6).toFixed(2)}s;--fx:${((Math.random() - 0.5) * 6).toFixed(1)}px;--fy:${(-2 - Math.random() * 5).toFixed(1)}px;z-index:6`);
    fl.className = 'nexo-kula-fl';
    const b = document.createElement('div'); b.className = 'nexo-kula-bub';
    b.style.cssText = `width:${s}px;height:${s}px;position:relative;font-size:${s * 0.9}px;transform:translate(${x - s / 2}px,${y - s / 2}px)`;
    const em = document.createElement('span'); em.textContent = BUBS[i]; b.append(em); fl.append(b);
    if (animate) {
      anim(b, [{ transform: `translate(${W / 2 - s / 2}px,${L.seedY - s / 2}px) scale(.2)`, opacity: 0 },
               { transform: `translate(${W / 2 - s / 2}px,${L.seedY - s / 2 - 16}px) scale(.8)`, opacity: 1, offset: 0.25 },
               { transform: `translate(${x - s / 2}px,${y - s / 2}px) scale(1)`, opacity: 1 }],
           { duration: 900, easing: 'cubic-bezier(.3,1.15,.4,1)' });
    }
  };

  const toSeed = () => { st.tx = W / 2; st.ty = L.seedY; st.tr = 21; st.tcarry = 0; st.tta = 0; };

  const finish = () => {
    phase = 'end';
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* bez pamięci karty */ }
    el.style.touchAction = 'auto';
    toSeed(); kick();
    at(380, () => anim(tb, [{ opacity: 0, filter: 'blur(8px)', transform: 'translateY(calc(-50% - 14px))' }, { opacity: 1, filter: 'blur(0)', transform: 'translateY(-50%)' }], { duration: 650 }));
    at(700, () => anim(sub, [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 650 }));
    at(1100, onReveal);
    BUBS.forEach((_, i) => at(1300 + i * 230, () => bubble(i, true)));
  };

  // od razu stan końcowy (już widziane w tej karcie, „Ogranicz ruch”, bez WebGL)
  if (startRevealed || !glOk) {
    phase = 'end';
    toSeed(); Object.assign(st, { x: st.tx, y: st.ty, r: st.tr, ta: 0, carry: 0 });
    ta.style.opacity = '0'; hint.style.opacity = '0'; tb.style.opacity = '1'; sub.style.opacity = '1';
    render();
    BUBS.forEach((_, i) => bubble(i, false));
    if (!startRevealed) onReveal();
  } else render();

  // ---------- dotyk ----------
  const pt = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  let pointer: { y0: number; moved: boolean } | null = null;
  let auto = false;
  const press = (y: number) => { phase = 'press'; st.tglow = 1; st.tta = 0; st.ty = H - 118; pointer = { y0: y, moved: false }; kick(); };
  const move = (q: { x: number; y: number }) => {
    if (!pointer) return;
    if (phase === 'press' && pointer.y0 - q.y > 14) { phase = 'drag'; pointer.moved = true; st.tglow = 0; st.tr = L.dragR; st.tcarry = 1; }
    if (phase === 'drag') { st.tx = q.x - 34; st.ty = Math.max(150, q.y + 46); }
    kick();
  };
  const release = () => {
    const p = pointer; pointer = null;
    if (!p) return;
    if (phase === 'drag' && st.ty < (H - box.offsetHeight) * RELEASE_AT + 40) return finish();
    if (!p.moved && !auto) return play();
    phase = 'rest'; st.tx = L.rest.x; st.ty = L.rest.y; st.tr = L.rest.r; st.tglow = 0; st.tta = 1; st.tcarry = 0; kick();
  };
  // samo dotknięcie (albo Enter na kuli): udawany palec wyciąga kulę
  const play = () => {
    auto = true;
    const x0 = W / 2 + 66, y0 = H - 52, yEnd = L.seedY + 20;
    const pts: [number, number, number][] = [[0, x0, y0], [380, x0, y0], [700, x0 - 12, y0 - (y0 - yEnd) * 0.4], [1000, x0 + 6, y0 - (y0 - yEnd) * 0.7], [1300, x0 - 26, y0 - (y0 - yEnd) * 0.85], [1650, x0, yEnd - 10], [2000, x0 - 18, yEnd + 10], [2300, x0 - 26, yEnd]];
    const t0 = performance.now();
    press(y0);
    const tick = (now: number) => {
      if (phase === 'end') return;
      const tt = now - t0;
      let i = 0; while (i < pts.length - 2 && tt > pts[i + 1][0]) i++;
      const [a0, xa, ya] = pts[i], [b0, xb, yb] = pts[i + 1], u = Math.min(1, (tt - a0) / (b0 - a0)), e = u * u * (3 - 2 * u);
      move({ x: xa + (xb - xa) * e, y: ya + (yb - ya) * e });
      if (tt < pts[pts.length - 1][0]) requestAnimationFrame(tick);
      else finish();
    };
    requestAnimationFrame(tick);
  };

  const down = (e: PointerEvent) => {
    if (auto || phase !== 'rest') return;
    const q = pt(e);
    if (Math.hypot(q.x - st.x, q.y - st.y) > st.r + 40 && q.y < H - 260) return;
    el.setPointerCapture?.(e.pointerId);
    press(q.y);
  };
  const mv = (e: PointerEvent) => { if (!auto) move(pt(e)); };
  const up = () => { if (!auto) release(); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  // dostępność: kula jako przycisk (Enter / VoiceOver odtwarza ruch)
  const btn = add('button', `position:absolute;left:50%;bottom:0;width:${L.rest.r * 2}px;height:${L.rest.r}px;margin-left:${-L.rest.r}px;opacity:0;border:0;background:none;z-index:4`) as HTMLButtonElement;
  btn.setAttribute('aria-label', t('Przeciągnij kulę w górę'));
  btn.onclick = (e) => { if (e.detail === 0 && phase === 'rest' && !auto) play(); };
  if (phase === 'end') btn.remove();

  const ro = new ResizeObserver(() => {
    W = el.clientWidth; H = el.clientHeight; L = layout(); place();
    if (phase === 'rest') { st.tx = L.rest.x; st.ty = L.rest.y; st.tr = L.rest.r; }
    if (phase === 'end') toSeed();
    kick();
  });
  ro.observe(el); ro.observe(box);

  return () => {
    cancelAnimationFrame(raf); timers.forEach(clearTimeout); ro.disconnect();
    el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', mv);
    el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
    nodes.forEach((n) => n.remove());
  };
}
