"""Turns NASA's satellite pictures into three map layers in the dashboard's projection (Miller):
wait = Earth by moonlight, done = the same place with its city lights blazing, day = the sunny side, toned down so that text stays readable.

usage: python earth.py <night.jpg> <day.jpg> <output folder> [layer]
night: Black Marble 2016 (3 km), day: Blue Marble December 2004 with topography. Both NASA, public domain.
"""
import math, os, sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
night, day, out = sys.argv[1:4]
BW, LAT0, LAT1, TILE = 8192, 80, -57, 1024
mil = lambda a: 1.25 * math.log(math.tan(math.pi / 4 + .4 * math.radians(a)))
K = BW / (2 * math.pi)
BH = round((mil(LAT0) - mil(LAT1)) * K)
lat = np.degrees(2.5 * np.arctan(np.exp(.8 * (mil(LAT0) - (np.arange(BH) + .5) / K))) - .625 * math.pi)


def warp(path):
    im = Image.open(path).convert("RGB")
    im = im.resize((BW, round(im.height * BW / im.width)), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    y = (90 - lat) / 180 * a.shape[0] - .5
    i = np.clip(np.floor(y).astype(int), 0, a.shape[0] - 2)
    f = np.clip(y - i, 0, 1)[:, None, None].astype(np.float32)
    return a[i] * (1 - f) + a[i + 1] * f


d, n = warp(day) ** 2.2, warp(night) ** 2.2
lum = (d * (.25, .6, .15)).sum(-1, keepdims=True)
warm = np.clip(n[..., :1] - n[..., 2:] * .75, 0, 1)                       # city lights are the only warm thing at night
lights = np.clip((warm - .012) * 2.4, 0, 1) ** .8
moonlit = (lum ** .9) * (.060, .105, .205) + d * .022 + np.array((.0016, .0040, .0110))
wait = moonlit + lights * np.array((.55, .40, .24)) * .16
gold = (lum ** .85) * np.array((.150, .078, .026)) + d * .02 + np.array((.024, .0115, .0035))
from PIL import ImageFilter
halo = Image.fromarray((np.clip(lights[..., 0], 0, 1) * 255).astype(np.uint8))
h1, h2 = (np.asarray(halo.filter(ImageFilter.GaussianBlur(r)), np.float32)[..., None] / 255 for r in (2.2, 9))
grey = lum * np.array((.92, 1.0, 1.10))
sunny = (d * .62 + grey * .38) ** .92 * .30 + np.array((.004, .010, .022))
done = gold + lights * np.array((1.5, 1.05, .52)) + h1 * np.array((.75, .40, .11)) + h2 * np.array((.45, .20, .045))
del halo


def srgb(x):
    x = x / (1 + x * .22)
    return np.clip(np.where(x < .0031, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055), 0, 1).astype(np.float32)


os.makedirs(f"{out}/earth", exist_ok=True)
total = 0
for name, a in (("wait", wait), ("done", done), ("day", sunny)):
    if len(sys.argv) > 4 and sys.argv[4] != name:
        continue
    a = Image.fromarray((srgb(a) * 255 + np.random.default_rng(2).random(a.shape[:2] + (1,), np.float32)).clip(0, 255).astype(np.uint8))
    a.resize((BW // 2, BH // 2), Image.LANCZOS).save(f"{out}/earth/{name}.webp", quality=86, method=5)
    for y in range(0, BH, TILE):
        for x in range(0, BW, TILE):
            p = f"{out}/earth/{name}_{x // TILE}_{y // TILE}.webp"
            a.crop((x, y, min(BW, x + TILE), min(BH, y + TILE))).save(p, quality=78, method=4)
            total += os.path.getsize(p)
print(BW, BH, round(total / 1e6, 1), "MB tiles")
