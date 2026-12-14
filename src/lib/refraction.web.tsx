import { useEffect, useRef } from 'react';
import { Image } from 'react-native';
import { glassPrefs, glassVersion } from './glassPrefs';

/**
 * Prawdziwe szkło zamiast samego rozmycia (14.12.2026, z nagrań właściciela „CSS blur vs real glass” – „w tym stylu Liquid Glass
 * wyspę i dolny pasek…”). Każde szkło (`GlassTint` z „liquid glass”) ma przy brzegu pasek, w którym tło jest załamane jak w grubym
 * szkle: obraz spod spodu zagina się do środka, przy samej krawędzi odwraca, a kolory rozszczepiają się (tęczowy brzeg).
 * Środek zostaje rozmyty jak dotąd (`backdrop-filter`) – napisy na szkle czytelne.
 *
 * Przeglądarka nie daje zajrzeć pod element (Safari nie ma filtrów SVG w `backdrop-filter`), więc „to, co pod spodem” składamy
 * sami na płótnie wielkości ekranu (`scene`): tło aplikacji (`zachod-gwiazdy`, jak w `GlowBackground`) i duże zdjęcia ze strony
 * (karta w Odkrywaj, profil – `document.images`, tylko z tej samej domeny). Jeden wspólny kontekst WebGL rysuje brzeg każdego
 * szkła i kopiuje go na jego własne płótno (`RefractRim`). Pętla co klatkę porównuje położenie szkieł i zdjęć – rysuje tylko zmienione.
 */

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
type Item = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; key: string };

/** Szerokość załamanego paska przy brzegu (px CSS), najwyżej taka część krótszego boku. */
/** Szerokość brzegu, siła i rozszczepienie – z „Liquid Glass” (`glassPrefs`, domyślnie wybór właściciela z podglądu). */
const BAND_PART = 0.25;
/** Zdjęcia mniejsze niż to pole (px²) pomijamy – kółka z avatarami, miniatury. */
const MIN_IMAGE_AREA = 20000;
const BACKDROP_BASE = '#3a1020';

const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;
uniform float FORCE;uniform float CHROMA;
uniform sampler2D scene;uniform vec4 rect;uniform vec2 view;uniform vec2 res;uniform float rad;uniform float band;uniform float dpr;
vec3 at(vec2 p){vec2 v=rect.xy+p;return texture2D(scene,vec2(v.x/view.x,1.0-v.y/view.y)).rgb;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr;
  vec2 c=rect.zw*0.5;
  vec2 rel=p-c;
  vec2 q=abs(rel)-(c-vec2(rad));
  float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-rad;
  float depth=-d;
  if(depth>band||depth<-1.0){gl_FragColor=vec4(0.0);return;}
  vec2 n;
  if(q.x>0.0&&q.y>0.0) n=normalize(q)*sign(rel);
  else if(q.x>q.y) n=vec2(sign(rel.x),0.0);
  else n=vec2(0.0,sign(rel.y));
  float t=clamp(1.0-depth/band,0.0,1.0);
  // im bliżej krawędzi, tym dalej do środka sięga – przy samej krawędzi obraz się odwraca
  float k=pow(t,1.5)*band*FORCE;
  // 14.12.2026 (ze zrzutu właściciela – tęczowe smugi świateł przez pół wyspy): każdy kolor uśredniony z 3 próbek wzdłuż brzegu,
  // słabsze nasycenie i pasek widoczny głównie przy samej krawędzi – przechodzi łagodnie w rozmyty środek
  vec2 tg=vec2(-n.y,n.x)*2.0;
  vec3 col=vec3(0.0);
  for(int i=-1;i<=1;i++){
    vec2 o=tg*float(i);
    col+=vec3(at(p+o-n*k*(1.0-CHROMA)).r,at(p+o-n*k).g,at(p+o-n*k*(1.0+CHROMA*1.1)).b);
  }
  col/=3.0;
  float g=dot(col,vec3(0.333));
  col=mix(vec3(g),col,1.12);
  // blik od światła z góry z lewej
  float spec=pow(max(dot(n,normalize(vec2(-0.55,-0.83))),0.0),2.0)*pow(t,6.0);
  col+=vec3(spec*0.45);
  float a=smoothstep(0.25,0.85,t)*clamp(depth*dpr+0.5,0.0,1.0);
  gl_FragColor=vec4(clamp(col,0.0,1.0)*a,a);
}`;

let backdropPaint: Paint | null = null;
let backdropImg: HTMLImageElement | null = null;
const items = new Set<Item>();
let gl: WebGLRenderingContext | null = null;
let glCanvas: HTMLCanvasElement | null = null;
let failed = false;
let U: Record<string, WebGLUniformLocation | null> = {};
let scene: HTMLCanvasElement | null = null;
let sceneKey = '';
let sceneVersion = 0;
let raf = 0;
const radiusCache = new WeakMap<HTMLCanvasElement, { w: number; h: number; r: number }>();

function backdropUri(): string | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require('../../assets/bg/zachod-gwiazdy.jpg') as unknown as string | { uri?: string; default?: string } | number;
  if (typeof m === 'string') return m;
  if (m && typeof m === 'object') return m.uri ?? m.default ?? null;
  return Image.resolveAssetSource?.(m as number)?.uri ?? null;
}

/** Ekran z własnym tłem (start ze szklaną kulą) podaje, jak je narysować; `null` – zwykłe tło aplikacji. */
export function setRefractBackdrop(paint: Paint | null) {
  backdropPaint = paint;
  sceneKey = '';
}

function setupGl(): boolean {
  if (gl) return true;
  if (failed) return false;
  glCanvas = document.createElement('canvas');
  const c = glCanvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
  if (!c) { failed = true; return false; }
  const sh = (type: number, code: string) => { const s = c.createShader(type)!; c.shaderSource(s, code); c.compileShader(s); return s; };
  const prog = c.createProgram()!;
  c.attachShader(prog, sh(c.VERTEX_SHADER, VS)); c.attachShader(prog, sh(c.FRAGMENT_SHADER, FS)); c.linkProgram(prog);
  if (!c.getProgramParameter(prog, c.LINK_STATUS)) { failed = true; return false; }
  c.useProgram(prog);
  c.bindBuffer(c.ARRAY_BUFFER, c.createBuffer());
  c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), c.STATIC_DRAW);
  const loc = c.getAttribLocation(prog, 'a'); c.enableVertexAttribArray(loc); c.vertexAttribPointer(loc, 2, c.FLOAT, false, 0, 0);
  c.bindTexture(c.TEXTURE_2D, c.createTexture());
  c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, true);
  for (const [k, v] of [[c.TEXTURE_MIN_FILTER, c.LINEAR], [c.TEXTURE_MAG_FILTER, c.LINEAR], [c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE]]) c.texParameteri(c.TEXTURE_2D, k, v);
  for (const n of ['rect', 'view', 'res', 'rad', 'band', 'dpr', 'FORCE', 'CHROMA']) U[n] = c.getUniformLocation(prog, n);
  gl = c;
  return true;
}

type Layer = { img?: HTMLImageElement; grad?: [string, number][]; r: DOMRect; id: string };

/**
 * Warstwy pod szkłem w kolejności ze strony: duże wczytane zdjęcia z tej samej domeny i pionowe gradienty (`LinearGradient`
 * z `Gradient.tsx` – cienie na karcie, osłona pod wyspą, przyciemnienie rozmowy). Bez tego, co leży w samym szkle (kółka w wyspie).
 */
function sceneLayers(vw: number, vh: number): Layer[] {
  const out: Layer[] = [];
  const hosts: Element[] = [];
  for (const it of items) if (it.canvas.parentElement) hosts.push(it.canvas.parentElement);
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('img, [data-refract-grad]'))) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;
    if (hosts.some((h) => h.contains(el))) continue;
    if (el instanceof HTMLImageElement) {
      if (!el.complete || !el.naturalWidth || r.width * r.height < MIN_IMAGE_AREA) continue;
      const src = el.currentSrc || el.src;
      if (!(src.startsWith(location.origin) || src.startsWith('data:') || src.startsWith('blob:'))) continue;
      out.push({ img: el, r, id: src });
    } else {
      let grad: [string, number][];
      try { grad = JSON.parse(el.dataset.refractGrad ?? '[]'); } catch { continue; }
      out.push({ grad, r, id: el.dataset.refractGrad ?? '' });
    }
  }
  return out;
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, alignTop = false) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, alignTop ? y : y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/** Składa „to, co pod szkłem” – tylko gdy coś się zmieniło (rozmiar ekranu, położenie zdjęć, tło). */
function updateScene(vw: number, vh: number): boolean {
  const layers = sceneLayers(vw, vh);
  const key = `${vw}x${vh}|${backdropPaint ? 'own' : backdropImg?.complete ? 'bg' : '-'}|` + layers.map(({ id, r }) => `${id}@${r.left | 0},${r.top | 0},${r.width | 0},${r.height | 0}`).join(';');
  if (key === sceneKey && scene) return false;
  sceneKey = key;
  if (!scene) scene = document.createElement('canvas');
  if (scene.width !== vw || scene.height !== vh) { scene.width = vw; scene.height = vh; }
  const ctx = scene.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (backdropPaint) backdropPaint(ctx, vw, vh);
  else {
    ctx.fillStyle = BACKDROP_BASE; ctx.fillRect(0, 0, vw, vh);
    if (backdropImg?.complete && backdropImg.naturalWidth) drawCover(ctx, backdropImg, 0, 0, vw, vh, true);
  }
  for (const { img, grad, r } of layers) {
    if (img) drawCover(ctx, img, r.left, r.top, r.width, r.height);
    else if (grad?.length) {
      const g = ctx.createLinearGradient(0, r.top, 0, r.bottom);
      try { for (const [c, at] of grad) g.addColorStop(Math.min(1, Math.max(0, at)), c); } catch { continue; }
      ctx.fillStyle = g; ctx.fillRect(r.left, r.top, r.width, r.height);
    }
  }
  try {
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, scene);
  } catch {
    // zdjęcie z innej domeny „zabrudziło” płótno – zostaje samo tło
    sceneKey = '';
    ctx.fillStyle = BACKDROP_BASE; ctx.fillRect(0, 0, vw, vh);
    if (backdropImg?.complete) drawCover(ctx, backdropImg, 0, 0, vw, vh, true);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, scene);
  }
  sceneVersion += 1;
  return true;
}

function radiusOf(item: Item, w: number, h: number): number {
  const cached = radiusCache.get(item.canvas);
  if (cached && cached.w === w && cached.h === h) return cached.r;
  const host = item.canvas.parentElement;
  const raw = host ? parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0 : 0;
  const r = Math.min(raw, w / 2, h / 2);
  radiusCache.set(item.canvas, { w, h, r });
  return r;
}

function frame() {
  raf = 0;
  if (!items.size) return;
  raf = requestAnimationFrame(frame);
  if (document.hidden || !gl || !glCanvas) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  updateScene(vw, vh);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const prefs = glassPrefs(), ver = glassVersion();
  for (const item of items) {
    const r = item.canvas.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 4 || h < 4 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    const rad = radiusOf(item, w, h);
    const key = `${sceneVersion}|${ver}|${r.left.toFixed(1)},${r.top.toFixed(1)},${w},${h},${rad}`;
    if (key === item.key) continue;
    item.key = key;
    if (!prefs.real) { item.ctx.clearRect(0, 0, item.canvas.width, item.canvas.height); continue; }
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (glCanvas.width !== pw || glCanvas.height !== ph) { glCanvas.width = pw; glCanvas.height = ph; }
    if (item.canvas.width !== pw || item.canvas.height !== ph) { item.canvas.width = pw; item.canvas.height = ph; }
    gl.viewport(0, 0, pw, ph);
    gl.uniform4f(U.rect, r.left, r.top, w, h);
    gl.uniform2f(U.view, vw, vh);
    gl.uniform2f(U.res, pw, ph);
    gl.uniform1f(U.rad, rad);
    gl.uniform1f(U.band, Math.min(prefs.band, Math.min(w, h) * BAND_PART));
    gl.uniform1f(U.FORCE, prefs.force); gl.uniform1f(U.CHROMA, prefs.chroma);
    gl.uniform1f(U.dpr, dpr);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    item.ctx.clearRect(0, 0, pw, ph);
    item.ctx.drawImage(glCanvas, 0, 0);
  }
}

function register(canvas: HTMLCanvasElement): () => void {
  if (!setupGl()) return () => undefined;
  if (!backdropImg) {
    const uri = backdropUri();
    if (uri) { backdropImg = new window.Image(); backdropImg.onload = () => { sceneKey = ''; }; backdropImg.src = uri; }
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;
  const item: Item = { canvas, ctx, key: '' };
  items.add(item);
  if (!raf) raf = requestAnimationFrame(frame);
  return () => { items.delete(item); };
}

/** Załamany brzeg szkła – kładzie się na całe szkło (zaokrąglenie bierze od rodzica). */
export function RefractRim() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? register(ref.current) : undefined), []);
  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 'inherit', pointerEvents: 'none' }}
    />
  );
}
