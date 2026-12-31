"""The discs of famous galaxies seen from above, worked out from photographs, for js/universe/look/galaxy.js.

  python3 -I scripts/universe/galaxies-looks.py <download folder> [id ...]

Reads img/<id>.<survey>.jpg (north at the top) and core/galaxies.json.gz, turns every disc so that one looks down on it, takes out the
stars of our own galaxy and sorts the light into old stars, young stars, dust and glowing gas.
Writes data/universe/galaxies/look/<id>.webp: four grey pictures, old and young stars above dust and gas, each as the square root of a
share of 6, 6, 4 and 4 times the usual (see look/galaxymap.js), and look/index.json, which says whose photograph it was.
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

DL = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[2] / "data/universe"
OUT = ROOT / "galaxies/look"
REACH = 1.35  # as in look/galaxymap.js
NAMES = {"s": "sdss", "l": "ls-dr10", "9": "ls-dr9"}  # both CC BY 4.0. The plates of the Digitized Sky Survey are not free enough
# which survey has the best picture. Left out are those that lean by more than about 65 degrees or are overexposed: they are generated, as M31 and M81
PICK = """M51:s M61:s M74:s M91:s M95:s M96:s M99:s M100:s M101:s M106:s M109:s NGC210:l NGC578:l NGC613:l NGC1073:l NGC1097:l NGC1187:l NGC1232:l
NGC1288:l NGC1300:l NGC1350:l NGC1365:l NGC1512:l NGC1566:l NGC1672:l NGC2859:s NGC2903:s NGC3184:s NGC3310:s NGC3344:s NGC3486:s NGC3504:s
NGC3726:s NGC4051:s NGC4123:s NGC4314:s NGC4535:s NGC4622:l NGC4725:s NGC4939:l NGC5068:l NGC5364:s NGC5905:s NGC6217:s NGC6744:l NGC7479:s
IC5332:l PGC2248:l PGC54559:s""".split()

# Galaxies that are torn apart do not lie in a disc. Their photograph stays flat on our sky: survey, middle (degrees), width of the picture,
# and lines (x, y, x, y, half width, in shares of the picture) along what belongs to them; the rest are stars and other galaxies
WIDE = {
    "NGC4038": ("l", 180.4499, -18.8833, 0.4455, [(0.455, 0.497, 0.455, 0.497, 0.125), (0.38, 0.48, 0.33, 0.39, 0.035), (0.33, 0.39, 0.3, 0.29, 0.035), (0.3, 0.29, 0.294, 0.2, 0.035), (0.375, 0.56, 0.39, 0.64, 0.04), (0.39, 0.64, 0.455, 0.735, 0.04), (0.455, 0.735, 0.56, 0.782, 0.045), (0.56, 0.782, 0.71, 0.788, 0.045)]),
    "NGC4676": ("9", 191.5473, 30.7318, 0.1026, [(0.545, 0.5, 0.545, 0.5, 0.075), (0.54, 0.44, 0.527, 0.15, 0.035), (0.527, 0.15, 0.527, 0.06, 0.03), (0.49, 0.59, 0.505, 0.62, 0.09), (0.45, 0.63, 0.44, 0.75, 0.05), (0.44, 0.75, 0.485, 0.83, 0.05), (0.485, 0.83, 0.53, 0.86, 0.035)]),
    "PGC57129": ("9", 241.563, 55.4297, 0.093, [(0.79, 0.555, 0.8, 0.555, 0.13), (0.68, 0.545, 0.53, 0.505, 0.045), (0.53, 0.505, 0.38, 0.455, 0.045), (0.38, 0.455, 0.23, 0.4, 0.045)]),
}
FINE = {"M33", "M51", "M74", "M83", "M100", "M101", "NGC1300", "NGC1365", "NGC1232", "NGC1566", "NGC6744", "PGC2248", *WIDE}  # twice as fine
HIDE = {"M51": [(-0.95, 0.42, 0.2)]}  # neighbours that are galaxies of their own: place and radius in the turned picture


def blur(a, s):
    """Softens a picture by s pixels."""
    n = int(3 * s) + 1
    b = np.pad(a, n, "edge")
    y, x = (np.exp(-2 * (np.pi * s * f) ** 2) for f in (np.fft.fftfreq(b.shape[0]), np.fft.rfftfreq(b.shape[1])))
    return np.fft.irfft2(np.fft.rfft2(b) * y[:, None] * x, b.shape)[n:-n, n:-n].astype("f4")


def median(a, n):
    """The usual value within n pixels. Wide ones are worked out on a smaller copy, which is much faster."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1"))
    if n > 5:
        im = im.resize((a.shape[1] // 4, a.shape[0] // 4), Image.Resampling.BOX).filter(ImageFilter.MedianFilter(max(3, n // 8 * 2 + 1))).resize((a.shape[1], a.shape[0]), Image.Resampling.BICUBIC)
    else:
        im = im.filter(ImageFilter.MedianFilter(n))
    return np.asarray(im, "f4") / 255


def tilt(g):
    """Tilt and direction of the long side, as layers/galaxies.js works them out."""
    q = min(1, g["ba"] or 0.7)
    inc = g["inc"]
    if inc is None:
        inc = np.degrees(np.arccos(np.sqrt(np.clip((q * q - 0.01) / 0.99, 0, 1))))
    return min(inc, 78), g["pa"] or 0


def look(name, survey, fov, g):
    im = np.asarray(Image.open(DL / f"img/{name}.{NAMES[survey]}.jpg").convert("RGB"), "f4") / 255
    n = im.shape[0]
    inc, pa = tilt(g)
    radius = np.degrees(g["r"] / 1000 / g["d"]) / fov * n  # of the galaxy, in pixels of the photograph
    if name in WIDE:
        inc, pa, radius = 0, 0, n / 2 / REACH
    y, x = np.mgrid[0:n, 0:n] - (n - 1) / 2
    p = np.radians(pa)
    # places in the picture on the galaxy's own axes: along the long side, and across it with the tilt taken out
    east, north = -x, -y
    u, v = (east * np.sin(p) + north * np.cos(p)) / radius, (east * np.cos(p) - north * np.sin(p)) / radius / np.cos(np.radians(inc))
    r = np.hypot(u, v)
    sky = r > 1.3 if (r > 1.3).mean() > 0.04 else r > np.quantile(r, 0.93)
    im = np.clip(im - np.median(im[sky], 0) * 0.98, 0, 1)
    # stars of our own galaxy: small, round, much brighter than what is around them. Blue ones inside the disc are its own clusters
    for size in (5, 11, 19):
        m = median(im, size)
        d = (im - m).max(-1)
        blue = (im[..., 2] > im[..., 0] * 1.12) & (r < 1.05)
        hot = (d > 0.10 + 0.35 * m.max(-1)) & ~(blue & (d < 0.45)) & (r > 0.07)
        hot = np.asarray(Image.fromarray((hot * 255).astype("u1")).filter(ImageFilter.MaxFilter(5 if size < 15 else 9))) > 0
        soft = blur(hot.astype("f4"), 1.2)[..., None]
        soft = np.clip(soft * 1.6, 0, 1)
        im = im * (1 - soft) + median(im, 25 if size > 5 else 13) * soft
    if name in WIDE:
        gx, gy = (x / n + 0.5), (y / n + 0.5)
        keep = np.zeros((n, n), "f4")
        for x0, y0, x1, y1, w in WIDE[name][4]:
            l2 = (x1 - x0) ** 2 + (y1 - y0) ** 2
            t = np.clip(((gx - x0) * (x1 - x0) + (gy - y0) * (y1 - y0)) / l2, 0, 1) if l2 else 0
            keep = np.maximum(keep, np.clip(1.6 - np.hypot(gx - x0 - t * (x1 - x0), gy - y0 - t * (y1 - y0)) / w, 0, 1) ** 1.5)
        im = im * keep[..., None]
    # look down on it
    size = 1024 if name in FINE else 512
    t = (np.arange(size) + 0.5) / size * 2 * REACH - REACH
    X, Y = np.meshgrid(t, t)
    rr = np.hypot(X, Y)
    yy = Y * np.cos(np.radians(inc))
    e, w = (X * np.sin(p) + yy * np.cos(p)) * radius, (X * np.cos(p) - yy * np.sin(p)) * radius
    px, py = np.clip((n - 1) / 2 - e, 0, n - 1.001), np.clip((n - 1) / 2 - w, 0, n - 1.001)
    i, j = px.astype("i4"), py.astype("i4")
    fx, fy = (px - i)[..., None], (py - j)[..., None]
    c = (im[j, i] * (1 - fx) + im[j, i + 1] * fx) * (1 - fy) + (im[j + 1, i] * (1 - fx) + im[j + 1, i + 1] * fx) * fy
    outside = (np.abs((n - 1) / 2 - e - px) > 1) | (np.abs((n - 1) / 2 - w - py) > 1)
    c[outside] = 0
    # the pictures were bent so that faint things show: back to light, roughly
    c = np.maximum(c - 0.012, 0) ** (1.55 if name in WIDE else 2.5)
    # and arms that such pictures flatten get their contrast back
    for q in range(3):
        c[..., q] *= np.clip(c[..., q] / np.maximum(blur(c[..., q], size / 26), 1e-4), 0.3, 2.2) ** 0.7
    k = size / 512
    red, blu = c[..., 0], c[..., 2]
    lum = c.mean(-1)
    ring = (rr > 0.2) & (rr < 0.75)
    tint = float(np.median(blu[ring] / np.maximum(red[ring], 1e-4)))
    # what is redder than most is old, what is bluer is young. The pictures differ in colour, so each is measured against itself
    lo, hi = (0.5, 1.4) if name in WIDE else (tint * 0.62, max(tint * 1.7, 0.9))
    share = np.clip((blu / np.maximum(red, 1e-3) - lo) / (hi - lo), 0, 1)
    # the middle is overexposed in most pictures and says nothing about colour: it is old
    share = blur(share.astype("f4"), 3 * k) * (1 if name in WIDE else np.clip((rr - 0.06) / 0.2, 0, 1))
    young, old = lum * share, lum * (1 - share)
    # dust: darker than the surroundings on the scale of a lane
    wide = np.maximum(blur(lum.astype("f4"), 9 * k), blur(lum.astype("f4"), 22 * k) * 0.92)
    dust = np.clip(np.log((wide + 2e-3) / (lum + 2e-3)) - 0.06, 0, 1.6) * np.clip(1.15 - rr, 0, 1) ** 0.5 * np.clip(wide * 60, 0, 1)
    old = old * np.exp(0.55 * dust)
    unit = np.median((lum / np.exp(-2.9 * rr))[ring]) + 1e-5
    o, y_ = old / unit / np.exp(-3.4 * rr) * 0.95, young / unit / np.exp(-1.9 * rr) * 0.8
    core = np.clip((rr - 0.03) / 0.12, 0, 1)
    if name in WIDE:
        o, y_ = (v * unit / (np.quantile(lum, 0.997) / 2.4) for v in (o, y_))
        core = 1
    # nothing may burn out: what is far above the usual is held back
    o, y_ = (lim * (1 - np.exp(-v / lim)) for v, lim in ((o, 2.6 if name in WIDE else 1.0 + 1.6 * core), (y_, 2.6 if name in WIDE else 3.2)))
    lumps = 0 * young if name in WIDE else np.clip(young - blur(young.astype("f4"), 5 * k), 0, None)
    gas = lumps / unit / np.exp(-1.1 * rr) * 1.6
    edge = 1 - np.clip((rr - 0.92) / 0.33, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    for a, b, w in HIDE.get(name, ()):
        edge = edge * np.clip((np.hypot(X - a, Y - b) - w) / (0.6 * w), 0, 1)
    maps = [np.sqrt(np.clip(v * edge / top, 0, 1)) for v, top in ((o, 6), (y_, 6), (dust * 2.6, 4), (gas, 4))]
    sheet = np.vstack([np.hstack(maps[:2]), np.hstack(maps[2:])])
    OUT.mkdir(exist_ok=True)
    f = OUT / f"{name}.webp"
    Image.fromarray((sheet * 255).round().astype("u1")).save(f, quality=78, method=4)
    show = np.stack([np.clip(o * np.exp(-3.4 * rr) * 0.5 * a + y_ * np.exp(-1.9 * rr) * 0.3 * b, 0, None) * np.exp(-dust * q) for a, b, q in ((1, 0.5, 0.6), (0.8, 0.72, 1), (0.55, 1, 1.5))], -1)
    return f.stat().st_size, Image.fromarray((np.clip(show * 2.6, 0, 1) ** 0.45 * 255).astype("u1"))


data = json.loads(gzip.decompress((ROOT / "core/galaxies.json.gz").read_bytes()))
rows = {r[0]: dict(zip(data["fields"], r)) for r in data["list"]}
fov = {a[0]: a[3] for a in json.loads((DL / "img-list.json").read_text())}
VIEW, COLS = (290, 4) if len(sys.argv) > 2 else (110, 11)  # a sheet to look at
only, sizes, credit, views = set(sys.argv[2:]), {}, {}, []
for item in PICK + [f"{k}:{v[0]}" for k, v in WIDE.items()]:
    name, survey = item.split(":")
    if only and name not in only:
        continue
    credit[name] = "Sloan Digital Sky Survey" if survey == "s" else "DESI Legacy Imaging Surveys"
    sizes[name], v = look(name, survey, WIDE[name][3] if name in WIDE else fov[name], rows[name])
    views.append(v.resize((VIEW, VIEW)))
if not only:
    (OUT / "index.json").write_text(json.dumps(dict(sorted(credit.items()))))
sheet = Image.new("RGB", (VIEW * COLS, VIEW * ((len(views) + COLS - 1) // COLS)))
for i, v in enumerate(views):
    sheet.paste(v, (i % COLS * VIEW, i // COLS * VIEW))
sheet.save(DL / "looks.png")
print(len(sizes), "galaxies", sum(sizes.values()) // 1024, "KB")
