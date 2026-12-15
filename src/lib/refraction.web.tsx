import { useEffect, useRef } from 'react';
import { Image } from 'react-native';
import { glassPrefs, glassVersion } from './glassPrefs';

/**
 * Prawdziwe szkło zamiast samego rozmycia (14.12.2026, z nagrań właściciela „CSS blur vs real glass” – „w tym stylu Liquid Glass
 * wyspę i dolny pasek…”). Każde szkło (`GlassTint` z „liquid glass”) ma przy brzegu pasek, w którym tło jest załamane jak w grubym
 * szkle: obraz spod spodu zagina się do środka, przy samej krawędzi odwraca, a kolory rozszczepiają się (tęczowy brzeg).
 * Od 14.12.2026 (zrzut właściciela – poszarpane tęczowe smugi przy brzegu, „ma być takie jak na propozycjach”): gdy pod szkłem jest
 * tylko to, co zna scena, całe szkło jest jedną soczewką (środek lekko powiększony i rozmyty o „Rozmycie środka”, brzeg gładko zagina
 * obraz, kolory rozszczepiają się widmem, bliki z dwóch stron) – `lensOk`. Gdy na szkło zachodzi coś innego, środek z `backdrop-filter` i same bliki.
 *
 * Przeglądarka nie daje zajrzeć pod element (Safari nie ma filtrów SVG w `backdrop-filter`), więc „to, co pod spodem” składamy
 * sami na płótnie wielkości ekranu (`scene`): tło aplikacji (`zachod-gwiazdy`, jak w `GlowBackground`) i duże zdjęcia ze strony
 * (karta w Odkrywaj, profil – `document.images`, tylko z tej samej domeny). Jeden wspólny kontekst WebGL rysuje brzeg każdego
 * szkła i kopiuje go na jego własne płótno (`RefractRim`). Pętla co klatkę porównuje położenie szkieł i zdjęć – rysuje tylko zmienione.
 */

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
type Item = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; key: string; lens: boolean; probed: number; probeKey: string };

/** Szerokość załamanego paska przy brzegu (px CSS), najwyżej taka część krótszego boku. */
/** Szerokość brzegu, siła i rozszczepienie – stałe z `glassPrefs` (jedno „Liquid Glass”, 15.12.2026). */
const BAND_PART = 0.2;
/** Zdjęcia mniejsze niż to pole (px²) pomijamy – kółka z avatarami, miniatury. */
const MIN_IMAGE_AREA = 20000;
const BACKDROP_BASE = '#3a1020';
/** Jak `saturate(180%)` w backdrop-filter środka – brzeg ma ten sam kolor co środek. */
const SATURATE = 1.8;

const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;
uniform float FORCE;uniform float CHROMA;uniform float SAT;uniform float soft_px;uniform float lens;uniform float sharp;
uniform sampler2D scene;uniform sampler2D soft;uniform vec4 rect;uniform vec2 view;uniform vec2 res;uniform float rad;uniform float band;uniform float dpr;
vec2 uv(vec2 p){vec2 v=rect.xy+p;return vec2(v.x/view.x,1.0-v.y/view.y);}
// rozmyte tło (zmniejszona scena + kilka próbek) – po wewnętrznej stronie brzegu takie jak backdrop-filter środka
vec3 softAt(vec2 p){
  vec2 o=vec2(soft_px*0.5,0.0);
  return (texture2D(soft,uv(p)).rgb*2.0+texture2D(soft,uv(p+o)).rgb+texture2D(soft,uv(p-o)).rgb+texture2D(soft,uv(p+o.yx)).rgb+texture2D(soft,uv(p-o.yx)).rgb)/6.0;
}
vec3 at(vec2 p,float sh){return mix(softAt(p),texture2D(scene,uv(p)).rgb,sh);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr;
  vec2 c=rect.zw*0.5;
  vec2 rel=p-c;
  vec2 q=abs(rel)-(c-vec2(rad));
  float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-rad;
  float depth=-d;
  if(depth<-1.0||(lens<0.5&&depth>band)){gl_FragColor=vec4(0.0);return;}
  // pełne krycie aż do samej krawędzi (zrzut właściciela: półprzezroczysty skrajny piksel dawał drugą linię obok ramki)
  float aa=clamp(depth*dpr+1.5,0.0,1.0);
  if(lens<0.5){
    // nie wiemy, co jest pod szkłem – same bliki na grubej krawędzi, bez zgadywanego obrazu
    vec2 nn;
    if(q.x>0.0&&q.y>0.0) nn=normalize(q)*sign(rel); else if(q.x>q.y) nn=vec2(sign(rel.x),0.0); else nn=vec2(0.0,sign(rel.y));
    float ee=clamp(1.0-max(depth,0.0)/band,0.0,1.0);
    vec2 LL=normalize(vec2(-0.6,-0.8));
    float h=pow(max(dot(nn,LL),0.0),2.5)*pow(ee,9.0)*0.7+pow(max(dot(nn,-LL),0.0),2.5)*pow(ee,12.0)*0.3+0.08*pow(ee,5.0);
    h=clamp(h,0.0,1.0)*aa;
    gl_FragColor=vec4(vec3(h),h);
    return;
  }
  // całe szkło jako soczewka: środek lekko powiększony (jak gruba tafla), dalej to samo co przy brzegu
  // ostre szkło (bez rozmycia) – czyste jak tafla: prawie bez powiększenia i bez podbijania kolorów, jak „REAL GLASS” na nagraniu
  float S=lens>0.5?mix(SAT,1.12,sharp):SAT;
  vec2 pz=c+rel*(1.0-mix(0.045,0.13,sharp)*lens);
  if(depth>band){
    vec3 m=at(pz,sharp);
    float gm=dot(m,vec3(0.2126,0.7152,0.0722));
    gl_FragColor=vec4(clamp(mix(vec3(gm),m,S),0.0,1.0)*aa,aa);
    return;
  }
  vec2 n;
  if(q.x>0.0&&q.y>0.0) n=normalize(q)*sign(rel);
  else if(q.x>q.y) n=vec2(sign(rel.x),0.0);
  else n=vec2(0.0,sign(rel.y));
  // e: 1 na samej krawędzi, 0 tam, gdzie brzeg przechodzi w środek
  float e=clamp(1.0-max(depth,0.0)/band,0.0,1.0);
  // zaokrąglona krawędź grubego szkła: przesunięcie rośnie gładko od zera (bez schodka przy środku),
  // przy samej krawędzi tak duże, że obraz się odwraca – jak w kuli z nagrania
  float k=band*FORCE*e*e*(0.35+0.65*e);
  // im bliżej krawędzi, tym ostrzej (szkło przy brzegu jest przejrzyste), ale nigdy całkiem ostro – drobne światła nie szumią
  float sh=lens>0.5?mix(sharp,max(sharp,0.6),smoothstep(0.15,0.85,e)):0.6*smoothstep(0.15,0.85,e);
  // rozszczepienie gładkim widmem (5 próbek), nie trzema kopiami obrazu
  vec3 col=vec3(0.0);
  vec3 w0=vec3(0.95,0.08,0.0),w1=vec3(0.55,0.45,0.0),w2=vec3(0.08,0.85,0.12),w3=vec3(0.0,0.45,0.58),w4=vec3(0.0,0.08,0.95);
  // rozrzut widma mały (zrzut właściciela 15.12.2026: przy ±10 px brzeg był mlecznie rozmazany) – ostre wygięte linie z cienką tęczą jak na nagraniu
  float sp=CHROMA*0.4;
  col+=w0*at(pz-n*k*(1.0-sp),sh);
  col+=w1*at(pz-n*k*(1.0-sp*0.5),sh);
  col+=w2*at(pz-n*k,sh);
  col+=w3*at(pz-n*k*(1.0+sp*0.5),sh);
  col+=w4*at(pz-n*k*(1.0+sp),sh);
  col/=(w0+w1+w2+w3+w4);
  // to samo nasycenie co backdrop-filter środka (saturate 180%)
  float g=dot(col,vec3(0.2126,0.7152,0.0722));
  col=max(mix(vec3(g),col,S),0.0);
  // grubość szkła: lekko ciemniejszy pierścień w głębi brzegu, jaśniej przy krawędzi (Fresnel)
  // ostre szkło jak na nagraniu: prawie bez ciemnego pierścienia i białej poświaty – widać samo wygięcie obrazu
  float clear=lens*sharp;
  col*=1.0-mix(0.14,0.04,clear)*smoothstep(0.3,0.55,e)*(1.0-smoothstep(0.6,0.85,e));
  float fres=pow(e,mix(5.0,9.0,clear));
  col=col*(1.0+mix(0.25,0.08,clear)*fres)+vec3(mix(0.07,0.02,clear)*fres);
  // bliki: mocny z lewej góry, słabszy naprzeciwko (prawy dół)
  vec2 L=normalize(vec2(-0.6,-0.8));
  float s1=pow(max(dot(n,L),0.0),2.5)*pow(e,9.0);
  float s2=pow(max(dot(n,-L),0.0),2.5)*pow(e,12.0);
  col+=vec3(s1*0.75+s2*0.3)*mix(1.0,0.4,clear);
  float a=(lens>0.5?1.0:smoothstep(0.0,0.6,e))*aa;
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
let softScene: HTMLCanvasElement | null = null;
let half: HTMLCanvasElement | null = null;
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
  c.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, true);
  // 0 – ostra scena, 1 – rozmyta (do wewnętrznej strony brzegu)
  for (const unit of [1, 0]) {
    c.activeTexture(c.TEXTURE0 + unit);
    c.bindTexture(c.TEXTURE_2D, c.createTexture());
    for (const [k, v] of [[c.TEXTURE_MIN_FILTER, c.LINEAR], [c.TEXTURE_MAG_FILTER, c.LINEAR], [c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE]]) c.texParameteri(c.TEXTURE_2D, k, v);
  }
  for (const n of ['rect', 'view', 'res', 'rad', 'band', 'dpr', 'FORCE', 'CHROMA', 'SAT', 'soft_px', 'lens', 'sharp', 'scene', 'soft']) U[n] = c.getUniformLocation(prog, n);
  c.uniform1i(U.scene, 0); c.uniform1i(U.soft, 1);
  gl = c;
  return true;
}

type Layer = { img?: HTMLImageElement; grad?: [string, number][]; r: DOMRect; id: string; el: Element };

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
      out.push({ img: el, r, id: src, el });
    } else {
      let grad: [string, number][];
      try { grad = JSON.parse(el.dataset.refractGrad ?? '[]'); } catch { continue; }
      out.push({ grad, r, id: el.dataset.refractGrad ?? '', el });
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

/** Gęstość sceny: jak ekran (iPhone ×3), ale tekstura nie większa niż pozwala WebGL. */
function sceneDpr(vw: number, vh: number): number {
  const max = (gl?.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 4096;
  const want = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  return Math.max(1, Math.min(want, max / Math.max(vw, vh)));
}

/** Składa „to, co pod szkłem” – tylko gdy coś się zmieniło (rozmiar ekranu, położenie zdjęć, tło). */
let layerEls: Element[] = [];

function updateScene(vw: number, vh: number, blur: number): boolean {
  const layers = sceneLayers(vw, vh);
  layerEls = layers.map((l) => l.el);
  const key = `${vw}x${vh}@${sceneDpr(vw, vh)}|${blur}|${backdropPaint ? 'own' : backdropImg?.complete ? 'bg' : '-'}|` + layers.map(({ id, r }) => `${id}@${r.left | 0},${r.top | 0},${r.width | 0},${r.height | 0}`).join(';');
  if (key === sceneKey && scene) return false;
  sceneKey = key;
  // 15.12.2026 (zrzut właściciela z iPhone'a – zdjęcie w szkle rozmazane i w pikselach, obok ostre): scena w rozdzielczości ekranu
  // (×devicePixelRatio, najwyżej ×3 i do granicy tekstury), a nie w punktach CSS – inaczej na iPhonie była 3 razy mniej ostra niż strona.
  const sd = sceneDpr(vw, vh);
  if (!scene) scene = document.createElement('canvas');
  const sw = Math.round(vw * sd), sh = Math.round(vh * sd);
  if (scene.width !== sw || scene.height !== sh) { scene.width = sw; scene.height = sh; }
  const ctx = scene.getContext('2d')!;
  ctx.setTransform(sd, 0, 0, sd, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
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
    ctx.setTransform(sd, 0, 0, sd, 0, 0);
    ctx.fillStyle = BACKDROP_BASE; ctx.fillRect(0, 0, vw, vh);
    if (backdropImg?.complete) drawCover(ctx, backdropImg, 0, 0, vw, vh, true);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, scene);
  }
  uploadSoft(vw, vh, blur);
  sceneVersion += 1;
  return true;
}

/**
 * Rozmyta scena (14.12.2026, ze zrzutu właściciela – ostry, poszarpany tęczowy pasek obok rozmytego środka): zmniejszona
 * kilkukrotnie (każde zmniejszenie o połowę uśrednia piksele), w shaderze jeszcze kilka próbek – mniej więcej jak `blur()` środka.
 */
function uploadSoft(vw: number, vh: number, blur: number) {
  // scena jest ×sceneDpr – o tyle zmniejszeń więcej, żeby rozmycie w punktach CSS zostało takie samo
  const extra = Math.round(Math.log2(scene!.width / vw));
  const steps = Math.max(1, Math.min(4, Math.round(Math.log2(Math.max(2, blur))))) + Math.max(0, extra);
  let src: HTMLCanvasElement = scene!;
  let w = scene!.width, h = scene!.height;
  if (!half) half = document.createElement('canvas');
  if (!softScene) softScene = document.createElement('canvas');
  for (let i = 0; i < steps; i += 1) {
    w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2));
    const dst = i % 2 === 0 ? softScene : half;
    if (dst.width !== w || dst.height !== h) { dst.width = w; dst.height = h; }
    const c = dst.getContext('2d')!;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.clearRect(0, 0, w, h);
    c.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
    src = dst;
  }
  gl!.activeTexture(gl!.TEXTURE1);
  gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, src);
  gl!.activeTexture(gl!.TEXTURE0);
}

let frameNo = 0;

/** Czy element sam coś rysuje (napis, kolor, obraz, ramka) – wtedy pod szkłem jest coś, czego scena nie zna. */
function paints(el: Element): boolean {
  const tag = el.tagName;
  if (tag === 'CANVAS' || tag === 'VIDEO' || tag === 'svg' || tag === 'SVG' || tag === 'IMG') return true;
  for (const n of Array.from(el.childNodes)) if (n.nodeType === 3 && n.textContent?.trim()) return true;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.opacity === '0') return false;
  if (cs.backgroundImage !== 'none') return true;
  const bg = cs.backgroundColor;
  if (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg)) return true;
  if (parseFloat(cs.borderTopWidth) > 0 && !/rgba\([^)]*,\s*0\)$/.test(cs.borderTopColor)) return true;
  return false;
}

/**
 * Soczewka czy same bliki (14.12.2026, ze zrzutu właściciela – „ma być takie jak na propozycjach”): gdy pod szkłem jest tylko to,
 * co zna scena (tło, duże zdjęcie, cienie z `Gradient.tsx`), WebGL rysuje całe szkło jak jedną soczewkę – jak na nagraniu.
 * Gdy na szkło zachodzi coś innego (lista czatów pod paskiem zakładek, inne szkło, napisy, warstwa „o mnie” z rozmyciem),
 * środek zostaje z `backdrop-filter`, a WebGL dokłada same bliki – inaczej pokazałby ostre zdjęcie tam, gdzie go nie widać.
 *
 * 15.12.2026 (nagranie właściciela – po wysunięciu „o mnie” pasek i karty pomarańczowe, w pigułce ostra bluza): sprawdzanie
 * geometryczne zamiast `elementsFromPoint`, które pomija warstwy z `pointer-events: none` (rozmycie „o mnie”, zasłony, osłony).
 */
type Painter = { el: Element; r: DOMRect };
let painters: Painter[] = [];
let paintersAt = -999;
let paintersKey = '';

/** Przezroczystość elementu razem z rodzicami (zasłona z kopią tła ma rodzica z opacity 0). */
function shown(el: Element, cache: Map<Element, boolean>): boolean {
  const hit = cache.get(el);
  if (hit !== undefined) return hit;
  const cs = getComputedStyle(el);
  let ok = cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.02;
  if (ok && el.parentElement && el.parentElement !== document.body) ok = shown(el.parentElement, cache);
  cache.set(el, ok);
  return ok;
}

/** Elementy, które coś rysują i zachodzą na któreś szkło – raz na kilka klatek dla wszystkich szkieł naraz. */
function collectPainters(glass: DOMRect[], hosts: Element[], layers: Element[]) {
  const srcs = layers.filter((l): l is HTMLImageElement => l instanceof HTMLImageElement).map((i) => i.currentSrc || i.src);
  const vis = new Map<Element, boolean>();
  const out: Painter[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    if (hosts.some((h) => h.contains(el))) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (!glass.some((g) => r.left < g.right - 1 && r.right > g.left + 1 && r.top < g.bottom - 1 && r.bottom > g.top + 1)) continue;
    if (layers.includes(el)) continue;
    if (el instanceof HTMLElement && (el.dataset.refractGrad !== undefined || el.dataset.refractBg !== undefined)) continue;
    if (!paints(el)) continue;
    if (el.tagName !== 'IMG' && layers.some((l) => el.contains(l))) {
      // obudowa zdjęcia ze sceny (tło pod zdjęciem) – znana, o ile nie ma własnego napisu
      let text = false;
      for (const n of Array.from(el.childNodes)) if (n.nodeType === 3 && n.textContent?.trim()) text = true;
      if (!text) continue;
    }
    if (srcs.length && el instanceof HTMLElement) {
      // Image z react-native-web pokazuje zdjęcie jako tło sąsiedniego `div` (sam `img` jest niewidoczny) – to samo zdjęcie co w scenie
      const bi = getComputedStyle(el).backgroundImage;
      if (bi.startsWith('url(') && srcs.some((u) => bi.includes(u))) continue;
    }
    if (!shown(el, vis)) continue;
    out.push({ el, r });
  }
  painters = out;
}

/**
 * Pasy kryjące (`EdgeCover`, data-refract-cover="góra,dół" w px): kopia tła nad treścią – to, co pod nimi, nie zmienia obrazu pod szkłem.
 */
function coverBands(vh: number): { el: Element; top: number; bottom: number }[] {
  const out: { el: Element; top: number; bottom: number }[] = [];
  for (const el of Array.from(document.querySelectorAll('[data-refract-cover]'))) {
    if (!(el instanceof HTMLElement)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1) continue;
    const [t, b] = (el.dataset.refractCover ?? '0,0').split(',').map(Number);
    out.push({ el, top: r.top + (t || 0), bottom: (b || 0) > 0 ? r.bottom - b : vh + 1 });
  }
  return out;
}
let covers: { el: Element; top: number; bottom: number }[] = [];

function lensOk(host: Element, r: DOMRect): boolean {
  for (const { el, r: o } of painters) {
    if (el.contains(host)) continue;
    // dalej w dokumencie = rysuje się nad szkłem (podświetlenie zakładki, napis) – nie zmienia tego, co pod spodem
    if (host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) continue;
    if (o.left < r.right - 1 && o.right > r.left + 1 && o.top < r.bottom - 1 && o.bottom > r.top + 1) {
      // część pod szkłem w całości pod kryjącym pasem kopii tła (dalej w dokumencie niż ta treść) – jakby jej nie było
      const y0 = Math.max(o.top, r.top), y1 = Math.min(o.bottom, r.bottom);
      const hidden = covers.some((c) => (el.compareDocumentPosition(c.el) & Node.DOCUMENT_POSITION_FOLLOWING) && (y1 <= c.top + 0.5 || y0 >= c.bottom - 0.5));
      if (!hidden) return false;
    }
  }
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
  frameNo += 1;
  const vw = window.innerWidth, vh = window.innerHeight;
  const prefs = glassPrefs(), ver = glassVersion();
  updateScene(vw, vh, prefs.blur);
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  // co najwyżej co 6 klatek (i po każdej zmianie sceny / położenia szkieł) – co zachodzi na szkło
  const rects: DOMRect[] = [], hosts: Element[] = [];
  for (const it of items) if (it.canvas.parentElement) { hosts.push(it.canvas.parentElement); rects.push(it.canvas.getBoundingClientRect()); }
  const pk = sceneVersion + '|' + rects.map((g) => `${g.left | 0},${g.top | 0},${g.width | 0},${g.height | 0}`).join(';');
  if (frameNo - paintersAt >= 30 || (pk !== paintersKey && frameNo - paintersAt >= 6)) {
    paintersAt = frameNo; paintersKey = pk;
    collectPainters(rects, hosts, layerEls);
    covers = coverBands(vh);
    for (const it of items) it.probed = -999;
  }
  for (const item of items) {
    const r = item.canvas.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 4 || h < 4 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    const rad = radiusOf(item, w, h);
    const host = item.canvas.parentElement;
    const pos = `${sceneVersion}|${r.left | 0},${r.top | 0},${w},${h}`;
    // co ok. pół sekundy albo po ruchu – sprawdza, co leży pod szkłem
    if (host && (pos !== item.probeKey || item.probed < 0)) {
      item.probeKey = pos; item.probed = frameNo;
      item.lens = lensOk(host, r);
    }
    const key = `${sceneVersion}|${ver}|${item.lens ? 'L' : 'R'}|${r.left.toFixed(1)},${r.top.toFixed(1)},${w},${h},${rad}`;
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
    gl.uniform1f(U.lens, item.lens ? 1 : 0);
    gl.uniform1f(U.sharp, Math.min(1, Math.max(0, 1 - prefs.blur / 6)));
    gl.uniform1f(U.SAT, SATURATE); gl.uniform1f(U.soft_px, Math.max(1, prefs.blur));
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
  const item: Item = { canvas, ctx, key: '', lens: false, probed: -999, probeKey: '' };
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
