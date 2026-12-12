#!/usr/bin/env python3
"""Statická kontrola vygenerovaných stránek: SEO (title, popis, h1, canonical), alt u obrázků,
strukturovaná data, vnitřní odkazy a kotvy, hreflang a sitemap. Spuštění: python3 tools/tests/lint.py"""
import glob, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
os.chdir(ROOT)
files = sorted(glob.glob("*.html") + glob.glob("en/*.html"))
ids = {f: set(re.findall(r'\bid="([^"]+)"', open(f, encoding="utf-8").read())) for f in files}
bad = []

for f in files:
    h = open(f, encoding="utf-8").read()
    if f == "404.html":
        continue
    t = re.search(r"<title>(.*?)</title>", h, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"', h)
    if not t: bad.append(f"{f}: chybí title")
    elif len(t.group(1)) > 65: bad.append(f"{f}: title má {len(t.group(1))} znaků (max 65)")
    if not d: bad.append(f"{f}: chybí popis")
    elif not 70 <= len(d.group(1)) <= 160: bad.append(f"{f}: popis má {len(d.group(1))} znaků (70–160)")
    if len(re.findall(r"<h1\b", h)) != 1: bad.append(f"{f}: musí mít právě jeden h1")
    if '<link rel="canonical"' not in h: bad.append(f"{f}: chybí canonical")
    for m in re.finditer(r"<img\b[^>]*>", h):
        if " alt=" not in m.group(0): bad.append(f"{f}: obrázek bez alt: {m.group(0)[:60]}")
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', h, re.S):
        try: json.loads(m.group(1))
        except Exception as e: bad.append(f"{f}: neplatný JSON-LD ({e})")
    base = os.path.dirname(f)
    for m in re.finditer(r'href="([^"#?]*)(?:\?[^"#]*)?(#[^"]*)?"', h):
        u, frag = m.group(1), m.group(2)
        if not u or re.match(r"(https?:|mailto:|tel:|//|/|\$\{)", u):
            continue
        p = os.path.normpath(os.path.join(base, u))
        if not os.path.exists(p):
            bad.append(f"{f}: odkaz na neexistující soubor {u}"); continue
        if frag and p.endswith(".html") and frag[1:] not in ids.get(p, set()) and frag[1:] != "obsah":
            if p.endswith("products.html") and frag.startswith("#sk-"):
                continue        # kotvy kategorií v angličtině řeší JavaScript katalogu
            bad.append(f"{f}: kotva {u}{frag} neexistuje")
    for m in re.finditer(r'<link rel="alternate" hreflang="\w+" href="https://www\.kostera\.cz/([^"]*)"', h):
        path = m.group(1) or "index.html"
        path = path + "index.html" if path.endswith("/") else path
        if not os.path.exists(path): bad.append(f"{f}: hreflang vede na neexistující {path}")

sm = open("sitemap.xml", encoding="utf-8").read()
urls = {(u or "index.html") if not u.endswith("/") else u + "index.html" for u in re.findall(r"<loc>https://www\.kostera\.cz/([^<]*)</loc>", sm)}
for u in sorted(urls):
    if not os.path.exists(u): bad.append(f"sitemap: soubor {u} neexistuje")
for f in files:
    if f != "404.html" and f not in urls: bad.append(f"sitemap: chybí {f}")

print("\n".join(sorted(set(bad))) or f"lint: bez nálezů ({len(files)} souborů)")
sys.exit(1 if bad else 0)
