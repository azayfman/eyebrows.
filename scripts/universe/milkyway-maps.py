# The pictures of the Milky Way: the map of the disc seen from above, and the band as the Sun sees it.
# Called by milkyway.mjs. Needs numpy, scipy, Pillow and OpenEXR.
#   python3 -I milkyway-maps.py disc <out folder>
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


def branches(rng):
    """Shorter arms that leave the measured ones, as in every real spiral: steeper, fainter, and at places nobody has measured."""
    out = []
    main = [(k, *spline(v[0]), v[3]) for k, v in ARMS.items() if k in ("scutum", "perseus", "sagittarius", "norma")]
    for i in range(46):
        _, f, b0, b1, _ = main[rng.integers(len(main))]
        b = rng.uniform(b0 + 25, b1 - 40)
        r = float(np.exp(f(b)))
        if r < 4.6 or np.hypot(r * np.cos(np.radians(b)) - SUN, r * np.sin(np.radians(b))) < 1.6:
            continue
        pitch, long = np.radians(rng.uniform(17, 34)), rng.uniform(22, 75) * min(1, 9 / r)
        k = np.linspace(0, 1, 5)
        pts = [(b - long * t, r * np.exp(np.radians(long * t) * np.tan(pitch * (1 - 0.35 * t)))) for t in k][::-1]
        out.append((pts, rng.uniform(0.13, 0.25), rng.uniform(0.05, 0.25), rng.uniform(0.35, 0.85)))
    return out


def scatter(rng, prob, n, sizes, share, steep):
    """Many round clouds of light at places drawn from a map of odds. sizes: their radii in kpc; steep: how much rarer the bright ones are."""
    m, out = prob.shape[0], np.zeros_like(prob)
    odds = np.cumsum(prob.ravel().astype(np.float64))
    for size, part in zip(sizes, share):
        k = int(n * part)
        at = np.searchsorted(odds, rng.uniform(0, odds[-1], k))
        light = np.minimum((1 - rng.random(k)) ** (-1 / steep), 40)
        spots = np.zeros(m * m, np.float32)
        np.add.at(spots, np.minimum(at, m * m - 1), light)
        sg = size / WIDE * m
        # a bright middle and a wide faint skirt look more like a cluster than a plain blur
        spots = spots.reshape(m, m)
        out += (nd.gaussian_filter(spots, sg) * 0.65 + nd.gaussian_filter(spots, sg * 2.3) * 0.35 * 2.0) * (0.06 / size) ** 0.5 * sg**2 * 2
    return out


def disc(n=2048):
    """Four maps: light of old stars, light of young ones, glowing hydrogen, dust. Then the bar, only for a quick look."""
    x, y = grid(n)
    A, B, Cn = Noise(11), Noise(23), Noise(37)
    rng = np.random.default_rng(5)
    # nothing in nature lies exactly on a curve: bend space a little first, more on large scales, and fray the small ones
    bx = 0.24 * A.fbm(x / 3.4, y / 3.4, 2, 0.5) + 0.105 * A.fbm(x / 0.9, y / 0.9, 5, 0.62, 8)
    by = 0.24 * A.fbm(x / 3.4 + 40, y / 3.4, 2, 0.5, 5) + 0.105 * A.fbm(x / 0.9, y / 0.9 + 30, 5, 0.62, 3)
    near = np.exp(-((np.hypot(x + SUN, y) / 3.0) ** 2))  # around the Sun the arms are measured: bend less
    near = (1 - 0.6 * near) * smooth(0.5, 3.0, np.hypot(x, y)) * (1 + 0.5 * smooth(9, 15, np.hypot(x, y)))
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
    clump = A.fbm(w1[0] / 2.3, w1[1] / 2.3, 4, 0.62, 3)
    thick = np.exp(0.33 * A.fbm(w1[0] / 1.7 + 9, w1[1] / 1.7, 3, 0.6, 6))  # the width of an arm changes on its way
    arms = [(*v, True) for v in ARMS.values()] + [(*v, False) for v in branches(rng)]
    for pts, wide, o, yg, main in arms:
        f, b0, b1 = spline(pts)
        ends = (38, 22) if main else ((b1 - b0) * 0.55, (b1 - b0) * 0.2)
        # breaks: some stretches of an arm are bright, some nearly empty
        go0 = np.clip(0.80 + 0.52 * clump, 0.10, 2.3) if main else np.clip(0.8 + 0.5 * clump, 0.15, 1.8)
        for turn in range(-2, 2):
            b = beta + 360 * turn
            inside = (b > b0) & (b < b1)
            if not inside.any():
                continue
            la = f(np.clip(b, b0, b1)).astype(np.float32)
            d = R * (lr - la) * 0.98  # kpc outwards from the arm
            fade = smooth(b0, b0 + ends[0], b) * (1 - smooth(b1 - ends[1], b1, b)) * inside
            w = wide * (0.45 + 0.55 * np.exp(la) / 8) * thick
            go = fade * go0
            old_a += o * fade * np.clip(0.95 + 0.25 * clump, 0.3, 1.7) * np.exp(-0.5 * (d / (w * 1.7)) ** 2)
            young_a += yg * go * np.exp(-0.5 * ((d - 0.12 * w) / (w * 0.85)) ** 2)
            # the gas overtakes the arms and is squeezed on their inner edge: that is where the dust lies, thin and dark
            lane += (0.35 + 0.65 * yg) * fade * np.exp(-0.5 * ((d + 0.80 * w) / (w * 0.34)) ** 2)
            lead += fade * np.exp(-0.5 * ((d + 0.1 * w) / (w * 1.7)) ** 2) * (1 if main else 0.7)
    # the bar: 27 degrees from the line to the Sun, its near end on the side the galaxy turns to
    t = np.radians(27)
    ux, uy = x * -np.cos(t) + y * np.sin(t), x * np.sin(t) + y * np.cos(t)
    bar = np.exp(-(((np.abs(ux) / 4.3) ** 3 + (np.abs(uy) / 0.75) ** 2)))
    hole = 1 - 0.75 * np.exp(-((R / 3.0) ** 4)) * (1 - np.exp(-((R / 0.35) ** 2)))  # the bar has swept its surroundings
    # two dust lanes, each on the leading side of its half of the bar: from the bar's end in a bow to the ring around the middle
    side, au = np.sign(ux) * uy, np.abs(ux)
    path = -(0.10 + 0.42 * smooth(0.1, 1.6, au) - 0.20 * smooth(2.4, 4.3, au))
    lanes = np.exp(-0.5 * ((side - path + 0.45 * bx) / (0.05 + 0.03 * au)) ** 2)
    lanes *= smooth(0.10, 0.5, au) * (1 - smooth(3.3, 4.7, au))
    ring = np.exp(-0.5 * ((np.hypot(ux, uy * 1.7) - 0.17) / 0.06) ** 2)
    # it runs out raggedly, further out where an arm goes there
    out = R + 5.0 * bx - 1.6 * np.clip(young_a, 0, 1) - 0.9 * clump
    edge = 1 - smooth(11.0, 18.5, out)
    disc_r = np.exp(-(R - 8) / 2.55)
    # small structure
    streak = A.fbm(w1[0] / 1.5, w1[1] / 1.5, 7, 0.66, 2)
    fluff = Cn.fbm(w2[0] / 0.55, w2[1] / 0.55, 6, 0.74, 9)
    q = 0.4 * A.at(px / 0.6, py / 0.6, 4), 0.4 * A.at(px / 0.6, py / 0.6, 7)
    feather = B.ridged(w2[0] / 1.7 + q[0] * 0.5, w2[1] / 1.7 + q[1] * 0.5, 7, 0.68)
    web = B.ridged(px / 0.8 + q[0], py / 0.8 + q[1], 7, 0.68, 3)
    fine = Cn.fbm(px / 0.22, py / 0.22, 5, 0.78)
    grain = np.random.default_rng(9).standard_normal((n, n)).astype(np.float32)
    grain = nd.gaussian_filter(grain, 0.6)
    grain /= grain.std()
    # star clouds: the light of the arms comes in lumps, large and small, more of them where gas was squeezed
    odds = np.clip(young_a, 0, 2.2) ** 1.25 * np.exp(0.75 * fluff + 0.35 * streak) * edge * np.exp(-(R - 8) / 7) * smooth(3.0, 4.4, R)
    odds += 0.008 * edge * np.exp(-(R - 8) / 5) * smooth(3.0, 4.6, R) * np.exp(1.1 * fluff)
    odds /= odds.sum()
    clouds = scatter(rng, odds, 15000, (0.018, 0.032, 0.06, 0.11, 0.2), (0.45, 0.28, 0.16, 0.08, 0.03), 1.5)
    pink = scatter(rng, odds**1.25, 5200, (0.014, 0.026, 0.045, 0.08), (0.40, 0.32, 0.20, 0.08), 1.3)
    # bubbles that exploding stars blew into the gas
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
    old = disc_r * edge * (0.44 + 0.62 * old_a) * (1 + 0.12 * streak) * hole * np.exp(0.10 * grain)
    young = disc_r**0.45 * edge * (0.035 + 0.42 * young_a) * np.exp(0.45 * streak + 0.42 * fluff) * smooth(2.6, 4.4, R)
    young = (young + 0.30 * clouds * np.exp(0.35 * fine)) * bub**0.25 * np.exp(0.22 * grain)
    hii = 0.17 * pink * np.exp(0.45 * fine) + 0.35 * np.clip(rim - 0.25, 0, None) * np.clip(young_a - 0.2, 0, None) * edge * np.exp(-(R - 7) / 6)
    gas = np.exp(-(((R - 5.2) / 4.2) ** 2)) * 0.9 + 0.45 * np.exp(-(R - 8) / 5)  # most of it in the ring at 4 to 6 kpc
    gas = np.minimum(gas, 1.7) * edge
    veil = np.exp(0.42 * streak + 0.40 * fluff)
    dust = 0.05 + 2.3 * lead * feather**2.4 + 2.1 * lane * (0.22 + 1.5 * web**1.6)
    dust = gas * hole**1.5 * dust * veil * (0.40 + 1.2 * web) * bub + 0.30 * gas * rim * web
    dust += 2.0 * lanes * np.exp(0.6 * fine) * (0.35 + 1.3 * web) + 1.2 * ring + 0.55 * gas * hole * feather**4
    return old, young, hii, dust, bar


TOP = (5.0, 6.0, 2.0, 6.0)


def pack(v, top):
    """0 to top becomes 0 to 255, with more steps for faint values. The shader squares it again."""
    return (np.sqrt(np.clip(v / top, 0, 1)) * 255 + 0.5).astype("uint8")


def write_disc(out):
    """The map in two sizes: one file with four grey pictures, and four finer files for large screens."""
    fine = disc(4096)[:4]
    for name, v, top in zip(("old", "young", "gas", "dust"), fine, TOP):
        print(name, "mean", round(float(v.mean()), 4), "99.9%", round(float(np.percentile(v, 99.9)), 3), "top", top)
        Image.fromarray(pack(v, top)).save(f"{out}/disc-{name}.webp", quality=86, method=6)
    for n in (2048, 1024):
        k = 4096 // n
        tiles = [pack(v.reshape(n, k, n, k).mean((1, 3)), t) for v, t in zip(fine, TOP)]
        Image.fromarray(np.vstack([np.hstack(tiles[:2]), np.hstack(tiles[2:])])).save(f"{out}/disc{n}.webp", quality=88, method=6)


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
        os.makedirs(folder, exist_ok=True)
    if sys.argv[1] == "disc":
        write_disc(sys.argv[2])
    elif sys.argv[1] == "sky":
        sky(sys.argv[2], sys.argv[3], sys.argv[4])
