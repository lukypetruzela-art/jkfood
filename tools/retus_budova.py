#!/usr/bin/env python3
"""Fotka budovy (0060): dopravní značky a transparent na plotě nahrazeny „záplatami“ z AI verze
(podklady/fotky/0060-ai-bez-znacek.jpg), zbytek zůstává z původní fotky. AI totiž přegeneruje celý obraz
a zkomolí nápis na budově, proto se z ní berou jen tři malé oblasti.

Původní fotku (před retuší) uložte jako podklady/fotky/0060-puvodni.jpg, spusťte tento skript a potom tools/fotky.py.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

SRC = Path(__file__).resolve().parent.parent / "podklady" / "fotky"
# oblasti (zlomky šířky/výšky): vždy (x0, y0, x1, y1); záplata se do původní fotky vkládá s měkkým okrajem
PATCHES = [(.700, .566, .748, .632),   # značka „Dej přednost v jízdě“
           (.722, .625, .762, .778),   # její sloupek
           (.868, .575, .952, .805),   # dvě výstražné značky s dopravním zařízením
           (.183, .632, .228, .682)]   # transparent na plotě


def main():
    o = Image.open(SRC / "0060-puvodni.jpg").convert("RGB")
    a = Image.open(SRC / "0060-ai-bez-znacek.jpg").convert("RGB").resize(o.size, Image.LANCZOS)
    W, H = o.size
    mask = Image.new("L", o.size, 0)
    d = ImageDraw.Draw(mask)
    for x0, y0, x1, y1 in PATCHES:
        d.rectangle((x0 * W, y0 * H, x1 * W, y1 * H), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(9))
    # AI mírně mění barvy: v okolí záplat srovnat průměrný jas a barvu s původní fotkou
    on, an, m = np.asarray(o, float), np.asarray(a, float), np.asarray(mask, float)[..., None] / 255
    ring = (np.asarray(mask.filter(ImageFilter.GaussianBlur(60)), float) > 8) & (np.asarray(mask, float) < 5)
    gain = on[ring].mean(0) / an[ring].mean(0)
    out = on * (1 - m) + np.clip(an * gain, 0, 255) * m
    Image.fromarray(out.astype("uint8")).save(SRC / "0060.jpg", quality=90, optimize=True, progressive=True)
    print("barevné srovnání (R,G,B):", [round(float(g), 3) for g in gain])


if __name__ == "__main__":
    main()
