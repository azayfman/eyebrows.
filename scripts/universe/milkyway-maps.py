# The pictures of the Milky Way: the map of the disc seen from above, and the band as the Sun sees it.
# Called by milkyway.mjs. Needs numpy, scipy, Pillow and OpenEXR.
#   python3 -I milkyway-maps.py disc <out folder> [size]
#   python3 -I milkyway-maps.py sky <milkyway_2020_8k_gal.exr> <out folder> <core folder>
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

WIDE = 40.0  # kiloparsecs from edge to edge of the map; the middle of the galaxy is its middle
SUN = 8.178
# The arms as measured with masers (Reid et al. 2019, ApJ 885, 131, table 2), carried on where nothing is measured so that
# Norma becomes the Outer arm and the two main arms start at the ends of the bar.
# Points: (angle from the Sun's side in the direction of rotation, distance from the middle in kpc).
# Then: width in kpc at 8 kpc, strength of old stars, strength of young stars.
ARMS = {
    "scutum": ([(-420, 21.5), (-330, 18.0), (-240, 14.2), (-160, 11.1), (-90, 8.55), (-45, 6.95), (0, 5.45), (23, 4.91), (45, 4.6), (70, 4.25)], 0.30, 1.0, 0.9),
    "perseus": ([(-240, 19.6), (-150, 15.2), (-90, 12.6), (-23, 9.95), (0, 9.52), (40, 8.87), (80, 7.97), (115, 7.55), (160, 6.35), (207, 5.05), (235, 4.55), (252, 4.3)], 0.36, 1.0, 1.0),
    "sagittarius": ([(-300, 19.0), (-210, 15.6), (-130, 12.2), (-70, 9.45), (-30, 7.95), (0, 6.87), (24, 6.04), (60, 5.99), (97, 5.93), (140, 5.25), (185, 4.5)], 0.29, 0.5, 0.9),
    "norma": ([(-460, 17.5), (-400, 14.2), (-342, 12.24), (-289, 11.2), (-220, 9.4), (-150, 7.55), (-90, 6.15), (-40, 5.1), (0, 4.5), (18, 4.46), (54, 3.62), (80, 3.2)], 0.30, 0.45, 0.85),
    "local": ([(-32, 9.6), (-8, 8.86), (9, 8.26), (34, 7.57), (62, 6.8)], 0.31, 0.35, 0.75),
    "near3": ([(-60, 3.9), (15, 3.52), (60, 3.65), (110, 3.4)], 0.18, 0.2, 0.25),
    "far3": ([(120, 3.9), (195, 3.52), (240, 3.65), (290, 3.4)], 0.18, 0.2, 0.25),
}


def grid(n):
    s = (np.arange(n, dtype=np.float32) + 0.5) / n * WIDE - WIDE / 2
    x, y = np.meshgrid(s, -s)  # x from the Sun to the middle and beyond, y along the rotation, up in the picture
    return x, y


class Noise:
    """Smooth noise that repeats, made once and read at any place: octaves of one table with different turns and offsets."""

    def __init__(self, seed, n=1024, cell=8):
        rng = np.random.default_rng(seed)
        self.n, self.cell = n, cell
        t = nd.zoom(np.pad(rng.standard_normal((n // cell, n // cell)), 3, mode="wrap"), cell, order=3, grid_mode=True, mode="nearest")
        t = t[3 * cell : 3 * cell + n, 3 * cell : 3 * cell + n]
        self.t = (t / t.std()).astype(np.float32)
        self.off = rng.uniform(0, n, (16, 2))

    def at(self, x, y, k=0):
        """x, y in cells"""
        a = 0.7 + k * 1.1
        c, s = np.cos(a), np.sin(a)
        u, v = (c * x - s * y) * self.cell + self.off[k % 16, 0], (s * x + c * y) * self.cell + self.off[k % 16, 1]
        return nd.map_coordinates(self.t, [v % self.n, u % self.n], order=1, mode="grid-wrap").astype(np.float32)

    def fbm(self, x, y, n, gain=0.5, k=0):
        s, a, f, t = 0, 1.0, 1.0, 0
        for i in range(n):
            s = s + a * self.at(x * f, y * f, i + k)
            t += a * a
            a *= gain
            f *= 2.03
        return s / np.sqrt(t)

    def ridged(self, x, y, n, gain=0.55, k=0):
        s, a, f, t, w = 0, 1.0, 1.0, 0, 1.0
        for i in range(n):
            r = np.exp(-1.6 * np.abs(self.at(x * f, y * f, i + k)))
            s = s + a * r * w
            w = np.clip(r * 1.6, 0, 1)
            t += a
            a *= gain
            f *= 2.07
        return s / t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(pts):
    from scipy.interpolate import PchipInterpolator

    b, r = np.array(pts, float).T
    return PchipInterpolator(b, np.log(r)), b[0], b[-1]


def disc(n=2048):
    """Four maps: light of old stars, light of young ones, glowing hydrogen, dust. Then the bar, only for a quick look."""
    x, y = grid(n)
    A, B, Cn = Noise(11), Noise(23), Noise(37)
    # nothing in nature lies exactly on a curve: bend space a little first, more on large scales, and fray the small ones
    bx = 0.17 * A.fbm(x / 3.1, y / 3.1, 3, 0.5) + 0.085 * A.fbm(x / 0.75, y / 0.75, 5, 0.6, 8)
    by = 0.17 * A.fbm(x / 3.1 + 40, y / 3.1, 3, 0.5, 5) + 0.085 * A.fbm(x / 0.75, y / 0.75 + 30, 5, 0.6, 3)
    near = np.exp(-((np.hypot(x + SUN, y) / 3.0) ** 2))  # around the Sun the arms are measured: bend less
    near = (1 - 0.5 * near) * smooth(0.5, 3.0, np.hypot(x, y))
    px, py = x + bx * near, y + by * near
    R = np.hypot(px, py) + 1e-4
    beta = np.degrees(np.arctan2(py, -px))  # 0 at the Sun's side, growing along the rotation
    lr = np.log(R)
    old_a, young_a, lane, lead = np.zeros_like(x), np.zeros_like(x), np.zeros_like(x), np.zeros_like(x)

    # the disc turns faster inside than outside, which draws every cloud out into a piece of a spiral: shear says how far
    def wound(shear):
        c, sn = np.cos(shear * lr), np.sin(shear * lr)
        return px * c + py * sn, -px * sn + py * c

    w1, w2 = wound(1.9), wound(1.05)
    clump = A.fbm(w1[0] / 2.6, w1[1] / 2.6, 4, 0.6, 3)
    for pts, wide, o, yg in ARMS.values():
        f, b0, b1 = spline(pts)
        for turn in range(-2, 2):
            b = beta + 360 * turn
            inside = (b > b0 - 5) & (b < b1 + 5)
            if not inside.any():
                continue
            la = f(np.clip(b, b0, b1)).astype(np.float32)
            d = R * (lr - la) * 0.98  # kpc outwards from the arm
            fade = smooth(b0, b0 + 38, b) * (1 - smooth(b1 - 22, b1, b)) * inside
            w = wide * (0.45 + 0.55 * np.exp(la) / 8)
            # strength changes along the arm, as in every real galaxy
            go = fade * np.clip(0.95 + 0.34 * clump, 0.2, 2.0)
            old_a += o * go * np.exp(-0.5 * (d / (w * 1.55)) ** 2)
            young_a += yg * go * np.exp(-0.5 * ((d - 0.10 * w) / (w * 0.8)) ** 2)
            # the gas overtakes the arms and is squeezed on their inner edge: that is where the dust lies
            lane += (0.55 + 0.45 * yg) * fade * np.exp(-0.5 * ((d + 0.85 * w) / (w * 0.42)) ** 2)
            lead += fade * np.exp(-0.5 * ((d + 0.25 * w) / (w * 1.5)) ** 2)
    # the bar: 27 degrees from the line to the Sun, its near end on the side the galaxy turns to
    t = np.radians(27)
    ux, uy = x * -np.cos(t) + y * np.sin(t), x * np.sin(t) + y * np.cos(t)
    bar = np.exp(-(((np.abs(ux) / 4.3) ** 3 + (np.abs(uy) / 0.75) ** 2)))
    hole = 1 - 0.75 * np.exp(-((R / 3.0) ** 4)) * (1 - np.exp(-((R / 0.35) ** 2)))  # the bar has swept its surroundings
    # two dust lanes on the leading edges of the bar, and the ring around the middle
    side = np.sign(ux) * uy
    lanes = np.exp(-0.5 * ((side + 0.16 + 0.10 * (np.abs(ux) / 3) ** 2 + 0.3 * bx) / 0.085) ** 2)
    lanes *= smooth(0.12, 0.6, np.abs(ux)) * (1 - smooth(3.2, 4.6, np.abs(ux)))
    ring = np.exp(-0.5 * ((np.hypot(ux, uy * 1.7) - 0.17) / 0.06) ** 2)
    edge = 1 - smooth(13.5, 19.0, R + 4 * bx)
    disc_r = np.exp(-(R - 8) / 2.9)
    # small structure
    streak = A.fbm(w1[0] / 1.5, w1[1] / 1.5, 7, 0.66, 2)
    fluff = Cn.fbm(w2[0] / 0.55, w2[1] / 0.55, 6, 0.72, 9)
    feather = B.ridged(w2[0] / 2.1, w2[1] / 2.1, 7, 0.66)
    q = 0.4 * A.at(px / 0.6, py / 0.6, 4), 0.4 * A.at(px / 0.6, py / 0.6, 7)
    web = B.ridged(px / 1.0 + q[0], py / 1.0 + q[1], 7, 0.66, 3)
    fine = Cn.fbm(px / 0.22, py / 0.22, 5, 0.75)
    # bubbles that exploding stars blew into the gas
    rng = np.random.default_rng(5)
    bub, rim = np.ones_like(x), np.zeros_like(x)
    step = max(1, n // 1024)
    prob = (young_a * np.exp(-(R - 6) / 4) * edge)[::step, ::step]
    flat = np.cumsum(prob.ravel())
    for q in rng.uniform(0, flat[-1], 520):
        cy, cx = (v * step for v in divmod(int(np.searchsorted(flat, q)), prob.shape[1]))
        r = rng.uniform(0.05, 0.05 + 0.24 * rng.random() ** 2) * n / WIDE
        m = int(r * 1.8) + 2
        y0, y1, x0, x1 = max(0, cy - m), min(n, cy + m), max(0, cx - m), min(n, cx + m)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dd = np.hypot(yy - cy, xx - cx) / r * (1 + 0.10 * fine[y0:y1, x0:x1])
        bub[y0:y1, x0:x1] *= 1 - 0.8 * np.exp(-(dd**4))
        rim[y0:y1, x0:x1] += 0.55 * np.exp(-0.5 * ((dd - 1.12) / 0.14) ** 2)
    old = disc_r * edge * (0.50 + 0.70 * old_a) * (1 + 0.10 * streak) * hole
    young = disc_r**0.6 * edge * (0.05 + 1.0 * young_a) * np.exp(0.50 * streak + 0.42 * fluff) * smooth(2.2, 4.2, R)
    # stars are born in knots
    knots = np.clip(Cn.fbm(w2[0] / 0.42, w2[1] / 0.42, 5, 0.8, 6) - 1.0, 0, None) ** 1.3
    young = young * (1 + 1.3 * knots) * bub**0.25
    out = edge * np.exp(-(R - 7) / 6)
    hii = knots * np.clip(young_a - 0.18, 0, None) * out * smooth(2.8, 4.4, R) * 1.6
    hii += 0.35 * np.clip(rim - 0.25, 0, None) * np.clip(young_a - 0.2, 0, None) * out
    gas = np.exp(-(((R - 5.2) / 4.2) ** 2)) * 0.9 + 0.45 * np.exp(-(R - 8) / 5)  # most of it in the ring at 4 to 6 kpc
    gas = np.minimum(gas, 1.7) * edge
    veil = np.exp(0.42 * streak + 0.40 * fluff)
    dust = 0.07 + 1.35 * lead * feather**1.5 + 1.5 * lane * (0.25 + 1.3 * web**1.3)
    dust = gas * hole**1.5 * dust * veil * (0.45 + 1.1 * web) * bub + 0.30 * gas * rim * web
    dust += 1.5 * lanes * np.exp(0.5 * fine) * (0.5 + web) + 1.2 * ring + 0.35 * gas * hole * feather**3
    return old, young, hii, dust, bar


TOP = (3.2, 3.0, 2.0, 4.0)


def pack(v, top):
    """0 to top becomes 0 to 255, with more steps for faint values. The shader squares it again."""
    return (np.sqrt(np.clip(v / top, 0, 1)) * 255 + 0.5).astype("uint8")


def write_disc(out, n=2048, quality=88):
    maps = disc(n)[:4]
    for name, v, top in zip(("old", "young", "gas", "dust"), maps, TOP):
        print(name, "mean", round(float(v.mean()), 4), "99.9%", round(float(np.percentile(v, 99.9)), 3), "max", round(float(v.max()), 3), "top", top)
    tiles = [pack(v, t) for v, t in zip(maps, TOP)]
    sheet = np.vstack([np.hstack(tiles[:2]), np.hstack(tiles[2:])])
    Image.fromarray(sheet).save(f"{out}/disc{n}.webp", quality=quality, method=6)


# What other parts of the universe tab draw themselves, taken out of the band: longitude, latitude, radius in degrees
OUT = [(280.5, -32.9, 6.5), (302.8, -44.3, 4.0), (121.2, -21.6, 2.4), (133.6, -31.3, 1.1), (309.1, 14.97, 0.7), (305.9, -44.9, 0.8)]
SKY_TOP = 0.55


def sky(source, out, core):
    """The light of the Milky Way as seen from the Sun, without single stars. Longitude 0 in the middle, growing to the left."""
    import OpenEXR

    ch = OpenEXR.File(source).parts[0].channels
    a = (ch["RGB"].pixels if "RGB" in ch else ch["RGBA"].pixels[..., :3]).astype(np.float32)
    h, w = a.shape[:2]
    lon = (0.5 - (np.arange(w) + 0.5) / w) * 360
    lat = (0.5 - (np.arange(h) + 0.5) / h) * 180
    # single stars: what stands out from the middle value around it
    for i in range(3):
        mid = nd.median_filter(a[..., i], 5, mode="wrap")
        wide = nd.median_filter(mid[::2, ::2], 9, mode="wrap").repeat(2, 0).repeat(2, 1)
        a[..., i] = np.where(a[..., i] > 2.0 * mid + 0.002, mid, a[..., i])
        a[..., i] = np.where(a[..., i] > 1.7 * wide + 0.003, wide, a[..., i])
    # holes where another galaxy was, filled with what lies around them
    lo, la = np.radians(lon)[None, :], np.radians(lat)[:, None]
    hole = np.zeros((h, w), np.float32)
    for l, b, r in OUT:
        l, b = np.radians(l), np.radians(b)
        c = np.sin(la) * np.sin(b) + np.cos(la) * np.cos(b) * np.cos(lo - l)
        hole = np.maximum(hole, 1 - smooth(r * 0.8, r * 1.25, np.degrees(np.arccos(np.clip(c, -1, 1)))))
    keep = 1 - hole
    k = 8  # the filling is smooth, so a small copy is enough
    small = lambda v: v.reshape(h // k, k, w // k, k).mean((1, 3))
    kw = small(keep)
    sg = 5 * w / 360 / k
    den = nd.gaussian_filter(kw, sg, mode=("nearest", "wrap"))
    for i in range(3):
        fill = nd.gaussian_filter(small(a[..., i] * keep), sg, mode=("nearest", "wrap")) / np.maximum(den, 1e-3)
        fill = nd.zoom(fill, k, order=1, grid_mode=True, mode="nearest")
        a[..., i] = a[..., i] * keep + fill * hole
    # the faint sky far from the band is mostly grain: smoother the fainter its wide surroundings are (a dark cloud in
    # front of the band stays sharp), and along the rows near the poles
    lum = nd.zoom(nd.gaussian_filter(small(a.mean(-1)), 14, mode=("nearest", "wrap")), k, order=1, grid_mode=True, mode="nearest")
    for i in range(3):
        c = a[..., i]
        for y0 in range(0, h, 64):  # rows close to a pole are drawn out: blur by how far
            s = 1 / max(0.02, np.cos(np.radians(lat[min(h - 1, y0 + 32)]))) - 1
            if s > 0.3:
                c[y0 : y0 + 64] = nd.gaussian_filter1d(c[y0 : y0 + 64], min(400, s * 1.2), axis=1, mode="wrap")
        b1, b2 = nd.gaussian_filter(c, 1.3, mode=("nearest", "wrap")), nd.gaussian_filter(c, 7, mode=("nearest", "wrap"))
        t1, t2 = smooth(0.003, 0.012, lum), smooth(0.0012, 0.0035, lum)
        a[..., i] = (b2 * (1 - t2) + b1 * t2) * (1 - t1) + (c * 0.85 + b1 * 0.15) * t1
    # a glow without any direction would only make space grey
    a = np.maximum(a - 0.0006, 0)
    print("sky: top", a.max(), "99.9%", np.percentile(a, 99.9))
    for wide, folder, q in ((8192, out, 94), (4096, out, 95), (2048, core, 95)):
        k = w // wide
        v = a if k == 1 else a.reshape(h // k, k, w // k, k, 3).mean((1, 3))
        name = f"{folder}/milkyway-band.webp" if folder == core else f"{folder}/band{wide}.webp"
        Image.fromarray(pack(v, SKY_TOP)).save(name, quality=q, method=6)


if __name__ == "__main__":
    for folder in sys.argv[-2 if sys.argv[1] == "sky" else 2 :]:
        if "/" in folder and not folder.endswith(".exr"):
            os.makedirs(folder, exist_ok=True)
    if sys.argv[1] == "disc":
        write_disc(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2048)
    elif sys.argv[1] == "sky":
        sky(sys.argv[2], sys.argv[3], sys.argv[4])
