#!/usr/bin/env python3
"""Składa eksport web (npx expo export --platform web) w paczkę do hostingu pod dowolną ścieżką.

Użycie: python3 scripts/build-web-demo.py dist dist-demo
Wynik: dist-demo/nexo.html + app.js + assets/ (ścieżki względne, start routera od „/”)."""
import sys, os, re, shutil, glob
web, art = sys.argv[1], sys.argv[2]
shutil.rmtree(art, ignore_errors=True); os.makedirs(art)
js=open(glob.glob(f'{web}/_expo/static/js/web/entry-*.js')[0]).read()
refs=sorted(set(re.findall(r'"/assets/([^"]+)"', js)))
WEIGHTS=['200ExtraLight/','400Regular/','500Medium/','600SemiBold/','700Bold/','800ExtraBold/','900Black/']
copied=0
for u in refs:
    if 'expo-google-fonts' in u and not any(w in u for w in WEIGHTS):
        continue
    src=f'{web}/assets/{u}'
    if os.path.exists(src):
        dst=f'{art}/assets/{u.replace("@","")}'
        os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(src,dst); copied+=1
# ścieżki absolutne -> pełny adres bazowy (ustawiany w nexo.html przed startem bundla)
js=re.sub(r'"/assets/([^"]+)"', lambda m: '(globalThis.__NEXO_BASE__||"/")+"assets/'+m.group(1).replace('@','')+'"', js)
open(f'{art}/app.js','w').write(js)
page='''<title>Nexo</title>
<style>
  :root { color-scheme: dark; }
  html, body { height: 100%; background: #120408; }
  body { overflow: hidden; }
  #root { display: flex; height: 100%; flex: 1; }
</style>
<noscript>Nexo potrzebuje JavaScriptu.</noscript>
<div id="root"></div>
<script>
  // Wersja demo aplikacji Nexo (Expo, eksport web). Router startuje od „/”, pliki ładujemy z katalogu strony.
  (function () {
    var dir = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    window.__NEXO_BASE__ = dir;
    var base = document.createElement('base');
    base.href = dir;
    document.head.appendChild(base);
    try { history.replaceState(null, '', '/'); } catch (e) {}
  })();
</script>
<script src="app.js" defer></script>
'''
open(f'{art}/nexo.html','w').write(page)
print('copied', copied)
