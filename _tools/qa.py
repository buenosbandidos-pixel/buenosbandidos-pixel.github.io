#!/usr/bin/env python3
"""Pre-publish QA for buenosbandidos.com. Run from anywhere: python3 _tools/qa.py
Exit code 0 = OK to publish, 1 = errors found (do not publish).
Checks: local links/images/videos exist · every <video> has a playable source ·
inline JS syntax · browser console errors on every page (headless Chrome) ·
sitemap covers every page · unused assets (warning only).
"""
import os, re, sys, subprocess, threading, http.server, socketserver, concurrent.futures as cf
from urllib.parse import urlsplit, unquote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SKIP_PAGES = {'google7e1550973ada07da.html'}
errors, warns = [], []

pages = sorted(os.path.relpath(os.path.join(d, f), ROOT)
               for d, _, fs in os.walk(ROOT) if not re.match(r'[._][^/]', os.path.relpath(d, ROOT))
               for f in fs if f.endswith('.html') and f not in SKIP_PAGES)

ATTR = re.compile(r'\b(href|src|poster|data-full|data-poster|data-vtt|content)\s*=\s*"([^"]*)"', re.I)
def local(url):
    if not url or url.startswith(('http:', 'https:', 'mailto:', 'tel:', 'data:', 'javascript:', '#', '//', 'whatsapp:')):
        return None
    p = unquote(urlsplit(url).path)
    if not p or not re.search(r'\.[a-z0-9]{2,5}$|/$', p, re.I):
        return None
    return p

referenced = set()
for pg in pages:
    raw = open(os.path.join(ROOT, pg), encoding='utf-8').read()
    s = re.sub(r'<script(?![^>]*\bsrc=)[^>]*>.*?</script>', '', raw, flags=re.S)  # markup only
    base = os.path.dirname(pg)
    # 1. local references
    for url in [v for a, v in ATTR.findall(s) if a.lower() != 'content' or '/' in v] + re.findall(r'url\(["\']?([^)"\']+)', s):
        p = local(url)
        if p is None:
            continue
        fp = os.path.normpath(os.path.join(ROOT, p.lstrip('/')) if p.startswith('/') else os.path.join(ROOT, base, p))
        if p.endswith('/'):
            fp = os.path.join(fp, 'index.html')
        referenced.add(os.path.relpath(fp, ROOT))
        if not os.path.isfile(fp):
            errors.append(f'{pg}: puuttuu {url}')
    # 2. every <video> needs at least one source that exists
    for m in re.finditer(r'<video\b[^>]*>(.*?)</video>', s, re.S | re.I):
        tag, inner = m.group(0), m.group(1)
        srcs = re.findall(r'<source\b[^>]*\bsrc="([^"]*)"', inner) + re.findall(r'^<video\b[^>]*\bsrc="([^"]*)"', tag)
        if not srcs and 'data-src' not in tag:
            errors.append(f'{pg}: video ilman lähdettä: {tag[:90]}')
        for src in srcs:
            if not re.search(r'\.(mp4|webm|mov)(\?|$)', src):
                errors.append(f'{pg}: videolähde ei ole videotiedosto: {src}')
    for m in re.finditer(r'<source\b[^>]*>', s):
        if 'src=' not in m.group(0) and 'srcset=' not in m.group(0):
            errors.append(f'{pg}: <source> ilman src: {m.group(0)[:90]}')
    # 3. inline JS syntax
    for i, js in enumerate(re.findall(r'<script(?![^>]*\bsrc=)(?![^>]*application/ld\+json)[^>]*>(.*?)</script>', raw, re.S)):
        r = subprocess.run(['node', '-e', 'new Function(require("fs").readFileSync(0,"utf8"))'], input=js, text=True, capture_output=True)
        if r.returncode:
            msg = (re.findall(r'SyntaxError[^\n]*', r.stderr) or [r.stderr.strip()[:120]])[0]
            errors.append(f'{pg}: skripti #{i} syntaksivirhe: {msg}')
    for i, js in enumerate(re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', raw, re.S)):
        r = subprocess.run(['node', '-e', 'JSON.parse(require("fs").readFileSync(0,"utf8"))'], input=js, text=True, capture_output=True)
        if r.returncode:
            errors.append(f'{pg}: JSON-LD #{i} ei ole kelvollista JSONia')

# CSS files reference assets too
for d, _, fs in os.walk(os.path.join(ROOT, 'assets')):
    for f in fs:
        if f.endswith(('.css', '.js')):
            fp = os.path.join(d, f)
            for url in re.findall(r'url\(["\']?([^)"\']+)', open(fp, encoding='utf-8', errors='ignore').read()):
                p = local(url)
                if p:
                    t = os.path.normpath(os.path.join(d, p))
                    referenced.add(os.path.relpath(t, ROOT))
                    if not os.path.isfile(t):
                        errors.append(f'{os.path.relpath(fp, ROOT)}: puuttuu {url}')

# 4. sitemap
sm = open(os.path.join(ROOT, 'sitemap.xml'), encoding='utf-8').read()
locs = {urlsplit(u).path.lstrip('/') or 'index.html' for u in re.findall(r'<loc>([^<]+)</loc>', sm)}
locs = {l + 'index.html' if l.endswith('/') else l for l in locs}
def noindex(pg):
    h = open(os.path.join(ROOT, pg), encoding='utf-8').read()
    return re.search(r'<meta[^>]*name=["\']robots["\'][^>]*noindex', h, re.I) is not None
for pg in pages:
    if noindex(pg):
        if pg in locs:
            errors.append(f'sitemap.xml: noindex-sivu sivukartassa: {pg}')
    elif pg not in locs:
        errors.append(f'sitemap.xml: sivu puuttuu: {pg}')
for l in locs:
    if not os.path.isfile(os.path.join(ROOT, l)):
        errors.append(f'sitemap.xml: osoite ilman sivua: {l}')

# 5. console errors in headless Chrome
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError): pass
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
socketserver.ThreadingTCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), Quiet)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

def console(pg):
    prof = f'/tmp/bbqa_{os.getpid()}_{abs(hash(pg))}'
    try:
        r = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-first-run', '--mute-audio',
                            f'--user-data-dir={prof}', '--enable-logging=stderr', '--v=0',
                            '--virtual-time-budget=6000', '--dump-dom', f'http://127.0.0.1:{port}/{pg}'],
                           capture_output=True, text=True, timeout=60)
    except subprocess.TimeoutExpired:
        return pg, ['aikakatkaisu']
    finally:
        subprocess.run(['rm', '-rf', prof])
    bad = [l.split('] ', 1)[-1][:160] for l in r.stderr.splitlines()
           if 'CONSOLE' in l and re.search(r'Uncaught|Error|Failed to load', l)]
    return pg, bad

if os.path.exists(CHROME):
    with cf.ThreadPoolExecutor(6) as ex:
        for pg, bad in ex.map(console, pages):
            errors += [f'{pg}: selainvirhe: {b}' for b in bad]
else:
    warns.append('Chromea ei löytynyt: selainvirheitä ei tarkistettu')
srv.shutdown()

# 6. unused assets (warning)
for d, _, fs in os.walk(os.path.join(ROOT, 'assets')):
    for f in fs:
        rel = os.path.relpath(os.path.join(d, f), ROOT)
        if f.startswith('.') or f.endswith(('.css', '.js')) or rel in referenced:
            continue
        if not any(f in open(os.path.join(ROOT, p), encoding='utf-8').read() for p in pages):
            warns.append(f'käyttämätön: {rel}')

print(f'Tarkistettu {len(pages)} sivua.')
for w in warns: print('  huom:', w)
for e in errors: print('  VIRHE:', e)
print('OK — voi julkaista.' if not errors else f'{len(errors)} virhettä — ÄLÄ julkaise.')
sys.exit(1 if errors else 0)
