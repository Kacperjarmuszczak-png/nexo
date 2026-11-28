#!/usr/bin/env python3
"""Przygotowuje eksport web (z EXPO_BASE_URL=/nexo) do GitHub Pages.

Użycie: python3 scripts/prepare-pages.py dist /nexo
- język, tytuł, kolor motywu i tło strony,
- 404.html = index.html, żeby odświeżenie podstrony (np. /nexo/discover) otwierało aplikację,
- .nojekyll, bo Jekyll pomija katalogi zaczynające się od „_” (np. _expo).
"""
import re
import sys
from pathlib import Path

out, base = Path(sys.argv[1]), sys.argv[2].rstrip('/')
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
    '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n'
    '    <style>html, body { background: #120408; }</style>\n'
    '  </head>'
)
html = html.replace('</head>', extra, 1)
index.write_text(html, encoding='utf-8')
(out / '404.html').write_text(html, encoding='utf-8')
(out / '.nojekyll').write_text('', encoding='utf-8')
print(f'gotowe: {out} (baza {base})')
