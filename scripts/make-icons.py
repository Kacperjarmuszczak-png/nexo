"""Ikony aplikacji z grafiki assets/icon-source.png (neonowe „nexo” z serduszkiem, 3.12.2026).

python3 scripts/make-icons.py – zapisuje ikonę Expo, ekran startowy, favicon, ikony Androida i PWA (assets/web/).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

A = Path(__file__).resolve().parent.parent / 'assets'
src = Image.open(A / 'icon-source.png').convert('RGB')
BG = (23, 2, 13)  # kolor tła grafiki w rogach


def size(n):
    return src.resize((n, n), Image.LANCZOS)


def faded(n, scale, bg=None):
    """Grafika zmniejszona do `scale` i miękko wygaszona na brzegach – na tło `bg` albo przezroczyste."""
    inner = int(n * scale)
    img = size(inner).convert('RGBA')
    mask = Image.new('L', (inner, inner), 0)
    pad = int(inner * 0.03)
    ImageDraw.Draw(mask).rounded_rectangle((pad, pad, inner - pad, inner - pad), radius=inner // 5, fill=255)
    img.putalpha(mask.filter(ImageFilter.GaussianBlur(inner // 30)))
    out = Image.new('RGBA', (n, n), (*bg, 255) if bg else (0, 0, 0, 0))
    out.alpha_composite(img, ((n - inner) // 2, (n - inner) // 2))
    return out


size(1024).save(A / 'icon.png')
faded(1024, 0.7, (0, 0, 0)).convert('RGB').save(A / 'splash-icon.png')  # tło ekranu startowego jest czarne
size(48).save(A / 'favicon.png')
faded(512, 0.68).save(A / 'android-icon-foreground.png')  # Android przycina środek 66%
Image.new('RGB', (512, 512), BG).save(A / 'android-icon-background.png')
web = A / 'web'
for name, n in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    size(n).save(web / name)
faded(512, 0.82, BG).convert('RGB').save(web / 'icon-maskable-512.png')  # maskowalna: margines na koło
print('ikony zapisane w', A)
