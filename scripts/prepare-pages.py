#!/usr/bin/env python3
"""Przygotowuje eksport web (z EXPO_BASE_URL=/nexo) do GitHub Pages.

Użycie: python3 scripts/prepare-pages.py dist /nexo
- język, tytuł, kolor motywu i tło strony,
- 404.html = index.html, żeby odświeżenie podstrony (np. /nexo/discover) otwierało aplikację,
- .nojekyll, bo Jekyll pomija katalogi zaczynające się od „_” (np. _expo),
- ikony i manifest, żeby stronę można było dodać do ekranu początkowego
  (Safari: Udostępnij → Do ekranu początkowego) i uruchamiać jak aplikację.
"""
import json
import re
import shutil
import sys
from pathlib import Path

out, base = Path(sys.argv[1]), sys.argv[2].rstrip('/')
icons_src = Path(__file__).resolve().parent.parent / 'assets' / 'web'
for icon in icons_src.glob('*.png'):
    shutil.copy(icon, out / icon.name)
manifest = {
    'name': 'Nexo – Ktoś, kto ma podobnie.',
    'short_name': 'Nexo',
    'description': 'Darmowa aplikacja randkowa (wersja demo).',
    'lang': 'pl',
    'start_url': f'{base}/',
    'scope': f'{base}/',
    'display': 'standalone',
    'orientation': 'portrait',
    'background_color': '#120408',
    'theme_color': '#120408',
    'icons': [
        {'src': f'{base}/icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
        {'src': f'{base}/icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
        {'src': f'{base}/icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
(out / 'manifest.webmanifest').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
index = out / 'index.html'
html = index.read_text(encoding='utf-8')
html = html.replace('<html lang="en">', '<html lang="pl">')
html = re.sub(r'<title>.*?</title>', '<title>Nexo – Ktoś, kto ma podobnie.</title>', html)
html = re.sub(r'<meta name="viewport"[^>]*/>', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />', html)
html = html.replace('href="/favicon.ico"', f'href="{base}/favicon.ico"')
extra = (
    '<meta name="theme-color" content="#120408" />\n'
    '    <meta name="description" content="Nexo – darmowa aplikacja randkowa (wersja demo). Ktoś, kto ma podobnie." />\n'
    '    <meta name="apple-mobile-web-app-capable" content="yes" />\n'
    '    <meta name="mobile-web-app-capable" content="yes" />\n'
    '    <meta name="apple-mobile-web-app-title" content="Nexo" />\n'
    f'    <link rel="apple-touch-icon" href="{base}/apple-touch-icon.png" />\n'
    f'    <link rel="manifest" href="{base}/manifest.webmanifest" />\n'
    # Przezroczysty pasek statusu: zdjęcie sięga pod godzinę i baterię (od krawędzi do krawędzi).
    '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n'
    '    <style>html, body { background: #120408; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }\n'
    '      /* Strona nie może się przewijać jako całość (iOS podsuwa ją przy klawiaturze i nie wraca). */\n'
    '      html, body { position: fixed; inset: 0; width: 100%; height: 100%; overflow: hidden; }\n'
    # iOS 26 (błąd WebKit 301108): aplikacja z ekranu początkowego dostaje okno niższe o pasek statusu
    # i pod paskiem zakładek zostaje pusty pas. Rozciąganie body skryptem nie pomaga (iOS i tak je ucina),
    # działa dopiero powiększenie samego <html>; body wypełnia <html>. Limit 100lvh – inne systemy bez zmian.
    '      @media (display-mode: standalone) {\n'
    '        html { bottom: auto; height: min(100lvh, calc(100% + env(safe-area-inset-top, 0px))); }\n'
    '        body { position: absolute; }\n'
    '      }</style>\n'
    '  </head>'
)
html = html.replace('</head>', extra, 1)
index.write_text(html, encoding='utf-8')
(out / '404.html').write_text(html, encoding='utf-8')
(out / '.nojekyll').write_text('', encoding='utf-8')
print(f'gotowe: {out} (baza {base})')
