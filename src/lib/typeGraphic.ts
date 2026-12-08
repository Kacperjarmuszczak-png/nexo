/**
 * Grafika „Mój typ według Nexo” do relacji na Instagramie (8.12.2026): 1080 × 1920 rysowane w przeglądarce (canvas),
 * tło jak w aplikacji, procent „ile Nexo zna mój typ”, cechy typu, cechy własne i zainteresowania.
 * Bez płci i tego, kogo ktoś szuka (dane szczególne) – tylko to, co ktoś sam chce pokazać.
 */
import { describeType, toVector } from './matching';
import type { Me } from './api';
import { t } from '../i18n';

const W = 1080;
const H = 1920;
const PINK = '#FF7DB0';
const PEACH = '#FFB38A';
const SANS = (weight: number, size: number) => `${weight} ${size}px PlusJakartaSans_${weight === 800 ? '800ExtraBold' : weight === 700 ? '700Bold' : weight === 600 ? '600SemiBold' : '400Regular'}, system-ui, sans-serif`;

export interface TypeGraphicData { pct: number; seek: string[]; self: string[]; likes: string[] }

/** Co trafi na grafikę – osobno, żeby dało się to pokazać na ekranie i przetestować. */
export function typeGraphicData(me: Pick<Me, 'confidence' | 'target' | 'answers' | 'tags'>): TypeGraphicData {
  const seek = me.target ? describeType({ target: me.target, likedTags: [] }, 4).map((l) => t(l)) : [];
  const self = me.answers?.length ? describeType({ target: toVector(me.answers), likedTags: [] }, 3).map((l) => t(l)) : [];
  const likes = (me.tags ?? []).slice(0, 6).map((tag) => { const x = t(tag); return x.charAt(0).toUpperCase() + x.slice(1); });
  return { pct: Math.round((me.confidence ?? 0) * 100), seek, self, likes };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Szklane pigułki z zawijaniem do kolejnych wierszy; zwraca y pod ostatnim wierszem. */
function chips(c: CanvasRenderingContext2D, items: string[], y: number, accent: boolean): number {
  c.font = SANS(600, 40);
  const padX = 34;
  const h = 76;
  const gap = 16;
  const rows: string[][] = [[]];
  let width = 0;
  for (const it of items) {
    const w = c.measureText(it).width + padX * 2;
    if (rows[rows.length - 1].length && width + gap + w > W - 160) {
      rows.push([]);
      width = 0;
    }
    width += (rows[rows.length - 1].length ? gap : 0) + w;
    rows[rows.length - 1].push(it);
  }
  for (const row of rows) {
    const total = row.reduce((a, it) => a + c.measureText(it).width + padX * 2, 0) + gap * (row.length - 1);
    let x = (W - total) / 2;
    for (const it of row) {
      const w = c.measureText(it).width + padX * 2;
      roundRect(c, x, y, w, h, h / 2);
      c.fillStyle = accent ? 'rgba(255,125,176,0.28)' : 'rgba(255,255,255,0.14)';
      c.fill();
      c.strokeStyle = accent ? 'rgba(255,125,176,0.8)' : 'rgba(255,255,255,0.35)';
      c.lineWidth = 2.5;
      c.stroke();
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(it, x + w / 2, y + h / 2 + 2);
      x += w + gap;
    }
    y += h + gap;
  }
  return y;
}

function heading(c: CanvasRenderingContext2D, text: string, y: number) {
  c.font = SANS(700, 30);
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  // wersaliki z odstępami, jak etykiety w aplikacji
  const spaced = text.toUpperCase().split('').join(' ');
  c.fillText(spaced, W / 2, y);
}

/** Rysuje grafikę i zwraca PNG. Tylko w przeglądarce. */
export async function renderTypeGraphic(d: TypeGraphicData, name: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  // Czcionki z aplikacji wczytują się dopiero przy użyciu – canvas musi o nie poprosić sam.
  const fonts = (document as Document & { fonts?: { load(f: string): Promise<unknown>; ready: Promise<unknown> } }).fonts;
  await Promise.all(['92px Pacifico_400Regular', SANS(800, 96), SANS(700, 40), SANS(600, 40), SANS(400, 36)].map((f) => fonts?.load(f).catch(() => undefined)));
  await fonts?.ready;

  // Tło: zachód słońca z gwiazdami (jak w aplikacji), przycięte do pionu, przyciemnione u góry i na dole.
  const bg = await loadImage('/zachod-gwiazdy.jpg');
  c.fillStyle = '#2b0a1c';
  c.fillRect(0, 0, W, H);
  if (bg) {
    const s = Math.max(W / bg.width, H / bg.height);
    c.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
  }
  const shade = c.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(10,2,8,0.55)');
  shade.addColorStop(0.5, 'rgba(10,2,8,0.25)');
  shade.addColorStop(1, 'rgba(10,2,8,0.7)');
  c.fillStyle = shade;
  c.fillRect(0, 0, W, H);

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff';
  c.font = SANS(800, 96);
  c.fillText('nexo', W / 2, 190);

  c.font = '400 88px Pacifico_400Regular, PlusJakartaSans_800ExtraBold, sans-serif';
  const title = c.createLinearGradient(160, 0, W - 160, 0);
  title.addColorStop(0, PINK);
  title.addColorStop(1, PEACH);
  c.fillStyle = title;
  c.fillText(t('Mój typ'), W / 2, 370);
  c.font = SANS(600, 44);
  c.fillStyle = '#fff';
  c.fillText(t('według Nexo'), W / 2, 450);

  // Pierścień: ile Nexo zna mój typ
  const cx = W / 2;
  const cy = 650;
  const r = 135;
  c.lineCap = 'round';
  c.lineWidth = 26;
  c.strokeStyle = 'rgba(255,255,255,0.16)';
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();
  const arc = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  arc.addColorStop(0, PINK);
  arc.addColorStop(1, PEACH);
  c.strokeStyle = arc;
  c.beginPath();
  c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, d.pct / 100));
  c.stroke();
  c.fillStyle = '#fff';
  c.font = SANS(800, 96);
  c.textBaseline = 'middle';
  c.fillText(`${d.pct}%`, cx, cy + 4);
  c.textBaseline = 'alphabetic';
  c.font = SANS(400, 36);
  c.fillStyle = 'rgba(255,255,255,0.8)';
  c.fillText(t('tyle Nexo już wie o moim typie'), W / 2, cy + r + 76);

  let y = cy + r + 165;
  const sections: [string, string[], boolean][] = [
    [t('Przyciąga mnie'), d.seek, true],
    [t('Ja w związku'), d.self, false],
    [t('Lubię'), d.likes, false],
  ];
  for (const [label, items, accent] of sections) {
    if (!items.length || y > H - 330) continue;
    heading(c, label, y);
    y = chips(c, items, y + 28, accent) + 40;
  }

  c.font = SANS(700, 40);
  c.fillStyle = '#fff';
  c.fillText(name ? t('{name} · a jaki jest Twój typ?', { name }) : t('A jaki jest Twój typ?'), W / 2, H - 170);
  c.font = SANS(400, 34);
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.fillText('nexo-1sr.pages.dev', W / 2, H - 112);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'));
}
