#!/usr/bin/env python3
"""Przygotowuje eksport web do publikacji (Cloudflare Pages; dawniej też GitHub Pages pod /nexo).

Użycie: python3 scripts/prepare-pages.py dist /nexo            (podścieżka, np. dawne GitHub Pages)
        python3 scripts/prepare-pages.py dist / cloudflare       (Cloudflare Pages, prawdziwa wersja)
- język, tytuł, kolor motywu i tło strony,
- 404.html = index.html, żeby odświeżenie podstrony (np. /nexo/discover) otwierało aplikację,
- .nojekyll, bo Jekyll pomija katalogi zaczynające się od „_” (np. _expo),
- ikony i manifest, żeby stronę można było dodać do ekranu początkowego
  (Safari: Udostępnij → Do ekranu początkowego) i uruchamiać jak aplikację.
"""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

out, base = Path(sys.argv[1]), sys.argv[2].rstrip('/')
cloudflare = len(sys.argv) > 3 and sys.argv[3] == 'cloudflare'
opis = 'Darmowa aplikacja randkowa.' if cloudflare else 'Darmowa aplikacja randkowa (wersja demo).'
icons_src = Path(__file__).resolve().parent.parent / 'assets' / 'web'
for icon in icons_src.glob('*.png'):
    shutil.copy(icon, out / icon.name)
# Ekrany startowe iPhone'a (7.12.2026, z nagrania właściciela – po dotknięciu ikony był czarny ekran, potem różowe tło):
# obraz tła aplikacji przycięty jak w GlowBackground (cover, środek, od góry) dla każdego rozmiaru ekranu.
(out / 'splash').mkdir(exist_ok=True)
splashe = []
for img in sorted((icons_src / 'splash').glob('splash-*.jpg')):
    shutil.copy(img, out / 'splash' / img.name)
    m = re.match(r'splash-(\d+)x(\d+)@(\d)x\.jpg$', img.name)
    w, h, r = m.groups()
    splashe.append(f'    <link rel="apple-touch-startup-image" href="{base}/splash/{img.name}" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" />\n')
# Tło strony, zanim narysuje się aplikacja – ten sam obraz co GlowBackground (public/zachod-gwiazdy.jpg), bez czarnego mignięcia.
TLO = '#2b0a1c'
manifest = {
    'name': 'Nexo – Ktoś, kto ma podobnie.',
    'short_name': 'Nexo',
    'description': opis,
    'lang': 'pl',
    'start_url': f'{base}/',
    'scope': f'{base}/',
    'display': 'standalone',
    'orientation': 'portrait',
    'background_color': '#2b0a1c',
    'theme_color': '#2b0a1c',
    'icons': [
        {'src': f'{base}/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': f'{base}/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': f'{base}/icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
(out / 'manifest.webmanifest').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
# Osobna aplikacja panelu (jak „JKF Panel” na stronie fotograficznej): ikona dodana z /admin otwiera od razu panel.
# Tak samo nabór testerów: ikona dodana z /testy otwiera od razu formularz zapisu.
OSOBNE = [('admin', 'panel', 'Nexo Panel', 'Panel moderatora Nexo'), ('testy', 'testy', 'Nexo Testy', 'Zapisy do testów Nexo')]
for sciezka, nazwa, tytul, opis_ in OSOBNE:
    m = {**manifest, 'id': f'{base}/{sciezka}', 'name': tytul, 'short_name': tytul, 'description': opis_,
         'start_url': f'{base}/{sciezka}', 'scope': f'{base}/{sciezka}'}
    (out / f'manifest-{nazwa}.webmanifest').write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding='utf-8')
# Expo zapisuje czcionki i ikony w dist/assets/node_modules/..., a Cloudflare Pages przy publikacji POMIJA
# foldery o nazwie node_modules – bez czcionek aplikacja zostaje na samym tle. Przenosimy je do assets/nm
# i poprawiamy adresy w plikach strony (na GitHub Pages też działa).
nm = out / 'assets' / 'node_modules'
zmiany = {}
if nm.is_dir():
    shutil.move(str(nm), str(out / 'assets' / 'nm'))
    for f in out.rglob('*'):
        if f.is_file() and f.suffix in ('.js', '.html', '.json', '.css', '.map'):
            s = f.read_text(encoding='utf-8')
            if 'assets/node_modules/' in s:
                f.write_text(s.replace('assets/node_modules/', 'assets/nm/'), encoding='utf-8')
                # zmieniony plik dostaje nową nazwę (skrót z treści), inaczej przeglądarka weźmie starą wersję z pamięci
                m = re.match(r'^(.*-)([a-f0-9]{32})(\.js)$', f.name)
                if m:
                    nowa = m.group(1) + hashlib.md5(f.read_bytes()).hexdigest() + m.group(3)
                    f.rename(f.with_name(nowa))
                    zmiany[f.name] = nowa
    for f in out.rglob('*'):
        if zmiany and f.is_file() and f.suffix in ('.js', '.html', '.json'):
            s = f.read_text(encoding='utf-8')
            s2 = s
            for a, b in zmiany.items():
                s2 = s2.replace(a, b)
            if s2 != s:
                f.write_text(s2, encoding='utf-8')
index = out / 'index.html'
html = index.read_text(encoding='utf-8')
html = html.replace('<html lang="en">', '<html lang="pl">')
html = re.sub(r'<title>.*?</title>', '<title>Nexo – Ktoś, kto ma podobnie.</title>', html)
html = re.sub(r'<meta name="viewport"[^>]*/>', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />', html)
html = html.replace('href="/favicon.ico"', f'href="{base}/favicon.ico"')
extra = (
    f'<meta name="theme-color" content="{TLO}" />\n'
    '    <meta name="description" content="Nexo – ' + opis.lower() + ' Ktoś, kto ma podobnie." />\n'
    '    <meta name="apple-mobile-web-app-capable" content="yes" />\n'
    '    <meta name="mobile-web-app-capable" content="yes" />\n'
    '    <meta name="apple-mobile-web-app-title" content="Nexo" />\n'
    f'    <link rel="apple-touch-icon" href="{base}/apple-touch-icon.png" />\n'
    f'    <link rel="manifest" href="{base}/manifest.webmanifest" />\n'
    + ''.join(splashe) +
    f'    <link rel="preload" as="image" href="{base}/zachod-gwiazdy.jpg" />\n'
    # Przezroczysty pasek statusu: zdjęcie sięga pod godzinę i baterię (od krawędzi do krawędzi).
    '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n'
    f'    <style>html {{ background: {TLO} url({base}/zachod-gwiazdy.jpg) center top / cover no-repeat; }}\n'
    '      body { background: transparent; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }\n'
    '      /* Strona nie może się przewijać jako całość (iOS podsuwa ją przy klawiaturze i nie wraca). */\n'
    '      html, body { position: fixed; inset: 0; width: 100%; height: 100%; overflow: hidden; }\n'
    # iOS 26 (błąd WebKit 301108): aplikacja z ekranu początkowego dostaje okno niższe o pasek statusu
    # (~59 pt) i pod paskiem zakładek zostaje pusty pas. Elementy position: fixed iOS ucina na tej krótkiej
    # krawędzi – dlatego w trybie aplikacji <html> i <body> NIE są fixed, a <html> ma wysokość 100lvh
    # (jedyna jednostka liczona od pełnego ekranu), najwyżej o wcięcie u góry więcej niż okno.
    # Klasę nexo-sa ustawia skrypt niżej (navigator.standalone), gdyby media query nie zadziałało.
    # Zapasowo src/lib/webViewportFix.ts mierzy wysokość i w razie potrzeby ustawia ją wprost.
    '      @media (display-mode: standalone), (display-mode: fullscreen) {\n'
    '        html { position: static; height: 100%; height: min(100lvh, calc(100% + env(safe-area-inset-top, 0px))); }\n'
    '        body { position: relative; inset: auto; height: 100%; }\n'
    '      }\n'
    '      html.nexo-sa { position: static; height: 100%; height: min(100lvh, calc(100% + env(safe-area-inset-top, 0px))); }\n'
    '      html.nexo-sa body { position: relative; inset: auto; height: 100%; }</style>\n'
    '    <script>if (navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches)) document.documentElement.classList.add("nexo-sa");</script>\n'
    '  </head>'
)
html = html.replace('</head>', extra, 1)
index.write_text(html, encoding='utf-8')
# /admin i /testy: ta sama aplikacja, ale z własnym manifestem i nazwą na ekranie początkowym
# (Cloudflare Pages podaje admin.html pod /admin i testy.html pod /testy).
for sciezka, nazwa, tytul, _ in OSOBNE:
    (out / f'{sciezka}.html').write_text(
        html.replace('manifest.webmanifest', f'manifest-{nazwa}.webmanifest')
            .replace('<meta name="apple-mobile-web-app-title" content="Nexo" />', f'<meta name="apple-mobile-web-app-title" content="{tytul}" />')
            .replace('<title>Nexo – Ktoś, kto ma podobnie.</title>', f'<title>{tytul}</title>'),
        encoding='utf-8')
if cloudflare:
    # Cloudflare Pages bez 404.html sam podaje index.html dla nieznanych adresów (np. /admin) – z kodem 200.
    pass
else:
    (out / '404.html').write_text(html, encoding='utf-8')
    (out / '.nojekyll').write_text('', encoding='utf-8')
print(f'gotowe: {out} (baza {base})')
