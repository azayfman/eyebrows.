"""The cosmic web: how closely matter is packed, as three boxes of numbers for js/universe/layers/web.js.

  python3 -I scripts/universe/galaxies-web.py <download folder> [sim|web|small]

sim   a small universe on a computer: 17 million pieces of matter that begin almost evenly spread, as the oldest light shows, and fall
      together under their own weight for 13.8 billion years. Its box fits seamlessly next to itself. Kept in the download folder.
web   the density of the real galaxies (places.f32, written by "galaxies.mjs <folder> places") and of the threads between them
      (threads-*.f32, written by galaxies-threads.mjs) in a box around us, filled up with
      the computed universe where no survey has looked, and the computed universe itself for everything further out.
small the same two boxes again with 192 and 128 numbers along each side, for phones and for those who save data. Needs no downloads.

Each number is a byte: 255 * (log2(density / usual density) + 1) / 6. Up to DARK nothing glows, so all of that is written as 0.
"""

import gzip
import sys
from pathlib import Path

import numpy as np

DL = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / "data/universe/galaxies"
N = 256  # numbers along the side of each box
TILE = 800.0  # width of the computed box in megaparsecs
DARK = 43
NEAR = 400.0  # half the width of the box around us: its cells lie exactly on those of the computed box, so that no seam shows
OM, H = 0.3111, 0.6766


def waves(n):
    """Wave numbers for a box of n cells, in radians a cell."""
    k = np.fft.fftfreq(n).astype("f4") * 2 * np.pi
    return k[:, None, None], k[None, :, None], (np.fft.rfftfreq(n).astype("f4") * 2 * np.pi)[None, None, :]


def spread(x, n, weight=1):
    """Matter in each cell, every piece shared among the eight cells around it. x: three rows of places in cells."""
    i = np.floor(x).astype("i4")
    f = (x - i).astype("f4")
    i %= n
    j = (i + 1) % n
    out = np.zeros(n**3, "f4")
    for a in range(8):
        b = [(a >> k) & 1 for k in range(3)]
        c = [j[k] if b[k] else i[k] for k in range(3)]
        w = np.prod([f[k] if b[k] else 1 - f[k] for k in range(3)], axis=0) * weight
        out += np.bincount((c[0] * n + c[1]) * n + c[2], w, n**3).astype("f4")
    return out.reshape(n, n, n)


def at(g, x):
    """The value of a repeating box of numbers at places between its cells."""
    n = g.shape[0]
    i = np.floor(x).astype("i4")
    f = (x - i).astype("f4")
    i %= n
    j = (i + 1) % n
    out = np.zeros(x.shape[1], "f4")
    for a in range(8):
        b = [(a >> k) & 1 for k in range(3)]
        out += g[tuple(j[k] if b[k] else i[k] for k in range(3))] * np.prod([f[k] if b[k] else 1 - f[k] for k in range(3)], axis=0)
    return out


def blur(g, s):
    """Softens a repeating box by s cells."""
    n = g.shape[0]
    kx, ky, kz = waves(n)
    return np.fft.irfftn(np.fft.rfftn(g) * np.exp(-0.5 * s * s * (kx * kx + ky * ky + kz * kz)), (n, n, n), (0, 1, 2)).astype("f4")


def simulate(n=N, steps=26, seed=20):
    cell = TILE / n * H  # width of a cell in Mpc/h
    kx, ky, kz = waves(n)
    k2 = kx * kx + ky * ky + kz * kz
    k2[0, 0, 0] = 1
    k = np.sqrt(k2) / cell
    # how strong ripples of each length were (Bardeen and others 1986), scaled to what is measured today
    q = k / (OM * H * np.exp(-0.049 * (1 + np.sqrt(2 * H) / OM)))
    t = np.log(1 + 2.34 * q) / (2.34 * q) * (1 + 3.89 * q + (16.1 * q) ** 2 + (5.46 * q) ** 3 + (6.71 * q) ** 4) ** -0.25
    p = k**0.965 * t * t
    y = np.logspace(-4, 1.5, 4000)
    qy = y / (OM * H * np.exp(-0.049 * (1 + np.sqrt(2 * H) / OM)))
    ty = np.log(1 + 2.34 * qy) / (2.34 * qy) * (1 + 3.89 * qy + (16.1 * qy) ** 2 + (5.46 * qy) ** 3 + (6.71 * qy) ** 4) ** -0.25
    w = 3 * (np.sin(8 * y) - 8 * y * np.cos(8 * y)) / (8 * y) ** 3
    s8 = np.trapezoid(y**2 * y**0.965 * ty * ty * w * w, y) / (2 * np.pi**2)
    p *= 0.8102**2 / s8
    noise = np.fft.rfftn(np.random.default_rng(seed).standard_normal((n, n, n), "f4"))
    d = noise * np.sqrt(p / cell**3).astype("f4")
    d[0, 0, 0] = 0
    back = lambda f: np.fft.irfftn(f, (n, n, n), (0, 1, 2)).astype("f4")
    psi = np.stack([back(1j * c / k2 * d) for c in (kx, ky, kz)]).reshape(3, -1)

    def growth(a):  # of ripples (Carroll, Press and Turner 1992), 1 today
        g = lambda a: (lambda m, l: 2.5 * m / (m ** (4 / 7) - l + (1 + m / 2) * (1 + l / 70)))(OM / a**3 / E(a) ** 2, (1 - OM) / E(a) ** 2)
        return a * g(a) / g(1.0)

    E = lambda a: np.sqrt(OM / a**3 + 1 - OM)
    a = 0.06
    q0 = np.stack(np.meshgrid(*[np.arange(n, dtype="f4")] * 3, indexing="ij")).reshape(3, -1)
    x = (q0 + growth(a) * psi) % n
    v = a * a * E(a) * (OM / a**3 / E(a) ** 2) ** 0.55 * growth(a) * psi
    del q0, psi, noise, d

    def pull(a):
        f = np.fft.rfftn(spread(x, n) - 1) * (-1.5 * OM / a) / k2
        f[0, 0, 0] = 0
        return [at(back(-1j * c * f), x) for c in (kx, ky, kz)]

    das = np.diff(np.linspace(a**0.7, 1, steps + 1) ** (1 / 0.7))
    g = pull(a)
    for i, da in enumerate(das):
        for c in range(3):
            v[c] += g[c] * (da / 2 / (a * E(a)))
        m = a + da / 2
        x = (x + v * np.float32(da / (m**3 * E(m)))) % n
        a += da
        g = pull(a)
        for c in range(3):
            v[c] += g[c] * (da / 2 / (a * E(a)))
        print("step", i + 1, "of", steps, "age", round(float(a), 2), flush=True)
    rho = spread(x, n)
    np.save(DL / "sim.npy", rho)
    print("computed: densest cell", rho.max(), "empty", float((rho < 0.2).mean()))


def byte(rho):
    return np.clip(np.round(255 * (np.log2(np.maximum(rho, 1e-3)) + 1) / 6), 0, 255).astype("u1")


def write(name, v):
    v = np.where(v > DARK, v, 0).astype("u1")
    # differences to the cell before are smaller numbers, which pack better
    d = np.diff(v, axis=2, prepend=np.uint8(0)).astype("u1")
    b = gzip.compress(d.transpose(2, 1, 0).tobytes(), 9, mtime=0)  # x runs fastest
    (OUT / name).write_bytes(b)
    print(name, len(b) // 1024, "KB")


def footprint(x, y, z, d):
    """1 where surveys have counted galaxies, 0 where not, with soft edges: by direction and distance."""
    # turned back from the axes of the solar system to right ascension and declination, and to the axes of the Milky Way
    ce, se = np.cos(np.radians(23.4392911)), np.sin(np.radians(23.4392911))
    dec = np.degrees(np.arcsin(np.clip((y * se + z * ce) / d, -1, 1)))
    ra = np.degrees(np.arctan2(y * ce - z * se, x)) % 360
    pole = (np.cos(np.radians(dec)) * np.cos(np.radians(ra - 192.85948)), np.sin(np.radians(dec)))
    b = np.abs(np.degrees(np.arcsin(np.clip(pole[0] * np.cos(np.radians(27.12825)) + pole[1] * np.sin(np.radians(27.12825)), -1, 1))))
    i, j = np.clip(((dec + 90) / 1.5).astype("i4"), 0, 119), np.clip((ra / 1.5).astype("i4"), 0, 239)
    deep = SKY[i, j]
    ramp = lambda a, b_, v: np.clip((v - a) / (b_ - a), 0, 1)
    # the whole sky close to us (2MRS, GLADE+), half of it deeper (6dFGS), and a third very deep (SDSS, DESI); little behind the disc
    clear = ramp(4, 9, b)
    return np.maximum(clear * np.maximum(1 - ramp(130, 175, d), (1 - ramp(200, 260, d)) * ramp(2, -2, dec)), deep * (1 - ramp(880, 1010, d)))


def sky(p):
    """Which parts of the sky the deep surveys looked at, in squares of 1.5 degrees."""
    global SKY
    q = p[:3, (p[3] == 2) | (p[3] == 3)]
    d = np.sqrt((q * q).sum(0))
    q, d = q[:, (d > 350) & (d < 900)], d[(d > 350) & (d < 900)]
    ce, se = np.cos(np.radians(23.4392911)), np.sin(np.radians(23.4392911))
    dec = np.degrees(np.arcsin((q[1] * se + q[2] * ce) / d))
    ra = np.degrees(np.arctan2(q[1] * ce - q[2] * se, q[0])) % 360
    n = np.histogram2d(dec, ra, (120, 240), ((-90, 90), (0, 360)))[0]
    n /= np.cos(np.radians(np.arange(120) * 1.5 - 89.25))[:, None]
    SKY = (n > 0.25 * np.median(n[n > 3])).astype("f4")
    # neighbours soften the edge inwards
    for axis in (0, 1):
        SKY = np.minimum(SKY, (np.roll(SKY, 1, axis) + 2 * SKY + np.roll(SKY, -1, axis)) / 4)
    print("deep surveys cover", round(float((SKY * np.cos(np.radians(np.arange(120) * 1.5 - 89.25))[:, None]).sum() / (np.cos(np.radians(np.arange(120) * 1.5 - 89.25)).sum() * 240)), 3), "of the sky")


def around(places, thread, half, sizes, sim):
    """Density around us in a box, from galaxies and the threads between them where they were counted, from the computed universe elsewhere."""
    cell = 2 * half / N
    c = (np.arange(N, dtype="f4") + 0.5) * cell - half
    x, y, z = c[:, None, None], c[None, :, None], c[None, None, :]
    d = np.sqrt(x * x + y * y + z * z)
    known = footprint(x, y, z, d)
    grid = lambda v: (v + half) / cell - 0.5
    inside = lambda v: np.all((v >= 0) & (v < N - 1), axis=0)
    g = grid(places)
    n = spread(g[:, inside(g)], N)
    big = blur(n, 40 / cell) / np.maximum(blur(known, 40 / cell), 0.02)  # what is usual there: surveys see fewer the further they look
    out = None
    for s in sizes:  # as fine as the number of galaxies allows
        got = np.maximum(blur(n, s / cell), 0) / np.maximum(big, 1e-6)
        w = np.clip((big * (4 / 3 * np.pi * (1.6 * s / cell) ** 3) - 2) / 3, 0, 1)
        out = got if out is None else out * was + got * (1 - was)
        was = w if s == sizes[0] else np.maximum(w, was)
    g = grid(thread[:3])
    ok = inside(g)
    line = blur(spread(g[:, ok], N, thread[3][ok]), 0.95)
    line = np.maximum(line, 0) / np.maximum(blur(line, 40 / cell) / np.maximum(blur(known, 40 / cell), 0.02), 1e-6)
    real = line * (0.6 + 0.4 * np.minimum(out, 4) ** 0.6) + 0.12 * out
    e = c / TILE * N - 0.5  # the same places as numbers of cells of the computed box
    m = np.concatenate([at(sim, np.stack(np.meshgrid(e[i : i + 1], e, e, indexing="ij")).reshape(3, -1).astype("f4")) for i in range(N)]).reshape(N, N, N)
    # the real part gets the same share of thin and of dense places as the computed one, at every distance
    usual = np.sort(m.reshape(-1)[:: 97])
    edges = np.linspace(0, half * 1.7321, 13)
    for a, b in zip(edges, edges[1:]):
        k = (d >= a) & (d < b) & (known > 0)
        if k.sum() < 500:
            continue
        v = real[k]
        sure = np.sort(real[k & (known > 0.8)] if (k & (known > 0.8)).sum() > 500 else v)
        real[k] = np.interp(np.searchsorted(sure, v) / len(sure), np.linspace(0, 1, len(usual)), usual)
    print("box of", 2 * half, "Mpc: share with real galaxies", round(float(known.mean()), 3))
    return np.exp2(np.log2(np.maximum(real, 0.03)) * known + np.log2(np.maximum(m, 0.03)) * (1 - known))


def web():
    sim = blur(np.load(DL / "sim.npy"), 0.55)
    OUT.mkdir(exist_ok=True)
    p = np.fromfile(DL / "places.f32", "<f4").reshape(-1, 4).T
    sky(p)
    p = p[:3, p[3] < 4]
    thread = lambda name: np.fromfile(DL / f"threads-{name}.f32", "<f4").reshape(-1, 4).T
    write("web-near.bin.gz", byte(around(p, thread("near"), NEAR, (3.2, 4.8, 7, 10), sim)))
    write("web-far.bin.gz", byte(sim))


def shrink(g, n, axis):
    """Fewer cells along one side, each the average of what lies in it."""
    m = g.shape[axis]
    c = np.insert(np.cumsum(g, axis, dtype="f8"), 0, 0, axis)
    x = np.linspace(0, m, n + 1)
    i = np.minimum(x.astype("i4"), m - 1)
    f = (x - i).reshape([-1 if k == axis else 1 for k in range(3)])
    return np.diff(np.take(c, i, axis) * (1 - f) + np.take(c, i + 1, axis) * f, axis=axis) * (n / m)


def small():
    # averages are taken of the light, as threads.js does for the distance: an average of density would hide the threads
    glow = np.maximum(0, (np.arange(256) / 255 - 0.17) / 0.83) ** 0.85
    for name in ("near", "far"):
        b = np.frombuffer(gzip.decompress((OUT / f"web-{name}.bin.gz").read_bytes()), "u1").reshape(N, N, N)
        v = np.cumsum(b, 0, dtype="u1").transpose(2, 1, 0)
        write(f"web-{name}.bin.gz", v)
        for n in (192, 128):
            g = glow[v]
            for axis in range(3):
                g = np.maximum(shrink(g, n, axis), 0)
            write(f"web-{name}-{n}.bin.gz", np.round(255 * (g ** (1 / 0.85) * 0.83 + 0.17)).astype("u1"))


for step in sys.argv[2:] or ["sim", "web", "small"]:
    {"sim": simulate, "web": web, "small": small}[step]()
