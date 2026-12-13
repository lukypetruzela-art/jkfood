#!/usr/bin/env python3
"""Z fotek v podklady/fotky/ vytvoří webové verze v img/ (WebP + JPG; AVIF doplní tools/build.py).

Spuštění:
  python3 tools/fotky.py --originaly SLOZKA   jednou: zmenší velké originály (sRGB, 3000 px) do podklady/fotky/
  python3 tools/fotky.py                      vytvoří webové verze v img/   (potom python3 tools/build.py)
Každá fotka se ořízne na poměr stran daný místem na webu kolem „středu zájmu“ (fx, fy v 0–1) a zmenší na zadané šířky.
Úvodní fotka (uvod*) navíc dostane rozmazání vlevo pod textem a na mobilu dole – je přímo ve fotce, ne živým filtrem.
"""
import io
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageCms, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "podklady" / "fotky", ROOT / "img"

# název na webu: (zdroj, poměr stran šířka/výška, střed zájmu fx, fy, šířky[, přiblížení: podíl největšího výřezu])
PHOTOS = {
    "pilir-prumysl": ("0001", 5 / 4, .55, .5, (600, 800, 1000)),
    "pilir-vyvoj": ("0055", 5 / 4, .5, .5, (600, 800, 1000)),
    "produkt-hotgo": ("0031", 5 / 4, .5, .62, (600, 800, 1000)),
    "budova": ("0060", 4 / 3, .5, .5, (600, 800, 1000)),
    "kvalita-sledovatelnost": ("0009", 5 / 4, .5, .5, (600, 800, 1000)),
    "obor-privatni-znacka": ("0015", 5 / 4, .5, .5, (600, 800, 1000)),
    "obor-gastro-a-jidelny": ("0025", 5 / 4, .55, .5, (600, 800, 1000)),
    "hotgo-1": ("0033", 4 / 5, .5, .5, (480, 720)),
    "hotgo-2": ("0023", 4 / 5, .5, .5, (480, 720)),
    "hotgo-3": ("0032", 4 / 5, .5, .5, (480, 720)),
    "kariera-1": ("0019", 4 / 3, .5, .5, (480, 720)),
    "kariera-2": ("0036", 4 / 3, .5, .5, (480, 720)),
    "kariera-3": ("0055", 4 / 3, .5, .5, (480, 720)),
    "lab-1": ("0052", 4 / 3, .55, .5, (480, 720)),
    "lab-2": ("0049", 4 / 3, .5, .5, (480, 720)),
    "lab-3": ("0054", 4 / 3, .5, .5, (480, 720)),
    "prum-1": ("0035", 4 / 3, .55, .5, (480, 720)),
    "prum-2": ("0038", 4 / 3, .5, .5, (480, 720)),
    "prum-3": ("0017", 4 / 3, .62, .5, (480, 720)),
    "pozadi-tmave": ("0020", 16 / 9, .5, .5, (900, 1536)),
    "video-poster": ("0017", 16 / 9, .62, .5, (600, 900)),
    "tym-jaroslav-kostera": ("0045", 4 / 5, .55, .5, (480, 720)),
    "tym-jaroslav-kostera-tvar": ("0045", 1, .49, .335, (160,), .44),
}


def crop(im, ratio, fx, fy, zoom=1.0):
    w, h = im.size
    cw, ch = (w, round(w / ratio)) if w / h <= ratio else (round(h * ratio), h)
    cw, ch = round(cw * zoom), round(ch * zoom)
    x = min(max(round(fx * w - cw / 2), 0), w - cw)
    y = min(max(round(fy * h - ch / 2), 0), h - ch)
    return im.crop((x, y, x + cw, y + ch))


def save(im, name, widths, jpg_width=None):
    ratio = im.width / im.height
    jw = jpg_width or max(widths)
    for w in widths:
        im.resize((w, round(w / ratio)), Image.LANCZOS).save(OUT / f"{name}-{w}.webp", quality=74, method=6)
    im.resize((jw, round(jw / ratio)), Image.LANCZOS).save(OUT / f"{name}.jpg", quality=80, optimize=True, progressive=True)


def blur_mask(size, horizontal, start, end):
    """Maska 0–255: 255 (plné rozmazání) od okraje do `start`, k 0 klesá do `end` (podíl šířky/výšky)."""
    w, h = size
    m = Image.new("L", size)
    px = m.load()
    n = w if horizontal else h
    for i in range(n):
        t = i / n
        v = 255 if t <= start else max(0, round(255 * (1 - (t - start) / (end - start)))) if t < end else 0
        if horizontal:
            for j in range(h): px[i, j] = v
        else:
            for j in range(w): px[j, i] = v
    return m


def shade(size, start, end_value):
    """Šedá maska pro násobení: 255 (beze změny) do `start` šířky, napravo plynule k `end_value` (0–1)."""
    w, h = size
    row = Image.new("L", (w, 1))
    px = row.load()
    for i in range(w):
        t = i / w
        px[i, 0] = 255 if t <= start else round(255 * (1 - (1 - end_value) * (t - start) / (1 - start)))
    return row.resize(size).convert("RGB")


def header():
    """Záhlaví podstránek: bez lidí (výřez balicí linky s tácem a sáčky), vlevo rozmazané pod textem."""
    src = Image.open(SRC / "0014.jpg").convert("RGB")
    w, h = src.size
    band = src.crop((0, round(.448 * h), w, h)).resize((1536, 636), Image.LANCZOS)
    band = Image.composite(band.filter(ImageFilter.GaussianBlur(14)), band, blur_mask(band.size, True, .35, .65))
    band.save(OUT / "hlavicka-1536.webp", quality=72, method=6)
    small = band.resize((900, 373), Image.LANCZOS)
    small.save(OUT / "hlavicka-900.webp", quality=72, method=6)
    small.save(OUT / "hlavicka.jpg", quality=78, optimize=True, progressive=True)
    m = src.crop((round(.195 * w), round(.417 * h), round(.86 * w), h)).resize((600, 395), Image.LANCZOS)
    m.save(OUT / "hlavicka-m-600.webp", quality=72, method=6)


def hero():
    src = Image.open(SRC / "0014.jpg").convert("RGB")
    wide = crop(src, 3 / 2, .5, .0).resize((2400, 1600), Image.LANCZOS)
    blurred = wide.filter(ImageFilter.GaussianBlur(25))
    wide = Image.composite(blurred, wide, blur_mask(wide.size, True, .30, .62))        # vlevo pod textem rozmazané
    wide = ImageChops.multiply(wide, shade(wide.size, .55, .78))                       # vpravo mírně do tmava
    save(wide, "uvod", (900, 1536, 2400), jpg_width=1536)
    # mobil: výřez na výšku, rozmazaný spodek pod textem
    w, h = src.size
    port = src.crop((round(.39 * w), 0, round(.83 * w), h)).resize((600, 1024), Image.LANCZOS)
    port = Image.composite(port.filter(ImageFilter.GaussianBlur(14)), port, blur_mask(port.size, False, .40, .72).transpose(Image.FLIP_TOP_BOTTOM))
    port.save(OUT / "uvod-m-600.webp", quality=74, method=6)


def originaly(folder):
    """Velké originály (desítky MB) → pracovní kopie 3000 px v sRGB v podklady/fotky/ (název podle čísla snímku)."""
    Image.MAX_IMAGE_PIXELS = None
    srgb = ImageCms.createProfile("sRGB")
    SRC.mkdir(parents=True, exist_ok=True)
    for f in sorted(Path(folder).glob("*.jpg")):
        num = f.stem.split("_")[-1][-4:]
        im = Image.open(f)
        im.draft("RGB", (im.width // 2, im.height // 2))
        icc = im.info.get("icc_profile")
        im = ImageOps.exif_transpose(im).convert("RGB")
        if icc:
            try:
                im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), srgb, outputMode="RGB")
            except Exception as e:                       # neznámý profil: necháme barvy beze změny
                print("  profil nelze převést:", e)
        im.thumbnail((3000, 3000), Image.LANCZOS)
        im.save(SRC / f"{num}.jpg", quality=88, optimize=True, progressive=True)
        print(f"{f.name} → podklady/fotky/{num}.jpg {im.size}")


def main():
    for name, (s, ratio, fx, fy, widths, *zoom) in PHOTOS.items():
        save(crop(Image.open(SRC / f"{s}.jpg").convert("RGB"), ratio, fx, fy, *zoom), name, widths)
        print("hotovo:", name)
    hero()
    header()
    print("hotovo: úvodní fotka a záhlaví")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--originaly":
        originaly(sys.argv[2])
    else:
        main()
