"""The oldest light: the map of the Planck satellite as a picture for js/universe/layers/web.js.

  python3 -I scripts/universe/galaxies-light.py <download folder>

Reads cmb/smica.fits (HEALPix, galactic axes, kelvin) and writes data/universe/galaxies/oldest-light.webp: the whole sky, galactic longitude
from 180 at the left through 0 in the middle to -180, latitude 90 at the top; grey 128 is the usual temperature, 1 step is 2.4 millionths of a degree.
"""

import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

DL = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / "data/universe/galaxies/oldest-light.webp"
W, H = 4096, 2048


def read(path):
    raw = np.memmap(path, "u1", "r")
    at, heads = 0, []
    while len(heads) < 2:
        cards = {}
        while True:
            block = raw[at : at + 2880].tobytes().decode("latin1")
            at += 2880
            for i in range(0, 2880, 80):
                m = re.match(r"([A-Z0-9_-]+)\s*=\s*('[^']*'|[^/]*)", block[i : i + 80])
                if m:
                    cards[m[1]] = m[2].strip(" '")
            if re.search(r"(^|.{80})*END {77}", block) or "END" + " " * 77 in block:
                break
        heads.append(cards)
    h = heads[1]
    row, rows = int(h["NAXIS1"]), int(h["NAXIS2"])
    print({k: h[k] for k in h if k.startswith(("TTYPE", "TFORM", "TUNIT")) or k in ("ORDERING", "NSIDE", "COORDSYS")})
    data = raw[at : at + row * rows].reshape(rows, row)
    # the second column is the map in which the Planck team filled the narrow band behind the disc of the Milky Way;
    # its header says kelvin, its numbers are millionths of one (their spread is the same as that of the first column)
    return data[:, 4:8].copy().view(">f4").reshape(-1).astype("f4") / 1e6, int(h["NSIDE"])


def bits(v):
    """Spreads the bits of a number so that others fit between them."""
    v = v.astype("i8")
    for s, m in ((16, 0x0000FFFF0000FFFF), (8, 0x00FF00FF00FF00FF), (4, 0x0F0F0F0F0F0F0F0F), (2, 0x3333333333333333), (1, 0x5555555555555555)):
        v = (v | (v << s)) & m
    return v


def pixel(n, z, phi):
    """Number of the HEALPix pixel (nested order) at height z and longitude phi."""
    za, t = np.abs(z), np.mod(phi, 2 * np.pi) / (np.pi / 2)
    a, b = n * (0.5 + t), n * z * 0.75
    jp, jm = np.floor(a - b).astype("i8"), np.floor(a + b).astype("i8")
    ip, im = jp // n, jm // n
    face = np.where(ip == im, (ip & 3) + 4, np.where(ip < im, ip & 3, (im & 3) + 8))
    x, y = jm & (n - 1), n - (jp & (n - 1)) - 1
    k = np.minimum(3, t.astype("i8"))
    tp, tmp = t - k, n * np.sqrt(np.maximum(0, 3 * (1 - za)))
    jp2 = np.minimum(n - 1, (tp * tmp).astype("i8"))
    jm2 = np.minimum(n - 1, ((1 - tp) * tmp).astype("i8"))
    cap = za > 2 / 3
    face = np.where(cap, np.where(z >= 0, k, k + 8), face)
    x = np.where(cap, np.where(z >= 0, n - jm2 - 1, jp2), x)
    y = np.where(cap, np.where(z >= 0, n - jp2 - 1, jm2), y)
    return face * n * n + bits(x) + 2 * bits(y)


t, n = read(DL / "cmb/smica.fits")
out = np.zeros((H, W), "f4")
for sub in ((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)):
    lat = np.pi / 2 - (np.arange(H) + 0.5 + sub[0]) / H * np.pi
    lon = np.pi - (np.arange(W) + 0.5 + sub[1]) / W * 2 * np.pi
    z = np.repeat(np.sin(lat)[:, None], W, 1)
    out += t[pixel(n, z, np.repeat(lon[None, :], H, 0))] / 4
print("spread in millionths of a degree:", float(out[H // 8 : H * 3 // 8].std() * 1e6), "middle", float(np.median(out)) * 1e6)
g = np.clip(np.round(128 + (out - np.median(out)) * 1e6 / 2.4), 0, 255).astype("u1")
Image.fromarray(g).save(OUT, quality=82, method=6)
print(OUT.name, OUT.stat().st_size // 1024, "KB")
