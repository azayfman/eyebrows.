"""Makes the maps in data/universe/planets/ out of what planets.mjs has downloaded. See docs/universe/planets.md.
python3 -I planets.py <downloads> <data/universe> [names...]   needs numpy and Pillow
Every map covers the whole ball: longitude -180 to 180 from left to right, latitude 90 to -90 from top to bottom."""
import gzip, json, os, sys
import numpy as np
from PIL import Image, ImageFile, ImageFilter

Image.MAX_IMAGE_PIXELS = None
ImageFile.LOAD_TRUNCATED_IMAGES = True  # the last strip of one of the height maps is short
SRC, OUT = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
TILES = json.load(open(os.path.join(SRC, 'tiles.json')))
LUMA = np.array([0.3, 0.59, 0.11], np.float32)
os.makedirs(OUT + '/planets', exist_ok=True)
os.makedirs(OUT + '/core', exist_ok=True)


# ---------------------------------------------------------------- reading
def picture(name, w):
    """A picture as numbers from 0 to 1, w wide and half as high."""
    im = Image.open(os.path.join(SRC, name))
    if im.mode not in ('L', 'RGB'):
        im = im.convert('RGB')
    if im.width >= 2 * w:
        k = im.width // w
        im = im.reduce(k)
    im = im.resize((w, w // 2), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def tiles(name, w, grey=False):
    """The same from tiles."""
    _, _, nx, ny, size, end = TILES[name]
    full = Image.new('L' if grey else 'RGB', (nx * size, ny * size))
    for y in range(ny):
        for x in range(nx):
            f = os.path.join(SRC, name, f'{y}-{x}{end}')
            if os.path.exists(f):
                full.paste(Image.open(f).convert('L' if grey else 'RGB'), (x * size, y * size))
    if full.width != w:
        full = full.resize((w, w // 2), Image.LANCZOS)
    return np.asarray(full, np.float32) / 255


def heights(name, w, scale=1.0, empty=None):
    """Heights in metres."""
    if name.endswith('.img'):
        a = np.fromfile(os.path.join(SRC, name), '>i2').reshape(2880, 5760).astype(np.float32)
    else:
        a = np.asarray(Image.open(os.path.join(SRC, name))).astype(np.float32)
    if empty is not None:
        a = np.where(a <= empty, np.nan, a)
        a = fill(a)
    im = Image.fromarray(a * scale)
    k = max(1, im.width // (2 * w))
    if k > 1:
        im = im.reduce(k)
    return np.asarray(im.resize((w, w // 2), Image.BICUBIC), np.float32)


def fill(a):
    """Closes gaps with what lies around them, from coarse to fine."""
    a = a.astype(np.float32)
    hole = np.isnan(a)
    if not hole.any():
        return a
    levels, cur = [], a
    while min(cur.shape) > 4:
        levels.append(cur)
        h, w = cur.shape[0] // 2 * 2, cur.shape[1] // 2 * 2
        b = cur[:h, :w].reshape(h // 2, 2, w // 2, 2)
        ok = ~np.isnan(b)
        n = ok.sum((1, 3))
        with np.errstate(invalid='ignore', divide='ignore'):
            cur = np.where(n, np.where(ok, b, 0).sum((1, 3)) / n, np.nan).astype(np.float32)
    cur = np.where(np.isnan(cur), np.nanmean(cur), cur)
    for up in reversed(levels):
        big = np.asarray(Image.fromarray(cur).resize((up.shape[1], up.shape[0]), Image.BICUBIC))
        cur = np.where(np.isnan(up), big, up)
    return cur


# ---------------------------------------------------------------- changing
half = lambda a: np.roll(a, a.shape[1] // 2, 1)  # from 0..360 to -180..180 and back
def blur(a, s):
    """Soft copy, round the back as well: three running means, which come close to a bell curve."""
    a = np.asarray(a, np.float32)
    k = max(1, int(round(s * 0.97)))
    for _ in range(3):
        for ax in (0, 1):
            pad = [(0, 0)] * a.ndim
            pad[ax] = (k + 1, k)
            c = np.cumsum(np.pad(a, pad, 'wrap' if ax else 'edge'), ax, dtype=np.float64)
            n = 2 * k + 1
            a = ((c[n:] - c[:-n]) if ax == 0 else (c[:, n:] - c[:, :-n])).astype(np.float32) / n
    return a


def toned(grey, dark, light, gain=1.0, gamma=1.0):
    """Colour for a grey map: one colour for its dark parts and one for its bright ones. The brightness itself stays."""
    g = np.clip(np.power(np.clip(grey, 0, 1), gamma) * gain, 0, 1)
    d, l = (np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255 for c in (dark, light))
    d, l = d / (d @ LUMA), l / (l @ LUMA)
    return np.clip(g[..., None] * (d + (l - d) * g[..., None]), 0, 1)


def vivid(a, s=1.0, gain=1.0, gamma=1.0):
    a = np.power(np.clip(a, 0, 1), gamma) * gain
    m = (a @ LUMA)[..., None]
    return np.clip(m + (a - m) * s, 0, 1)


def poles(a, n=6):
    """The rows at the poles are one point each: they may not differ around it."""
    for i in range(n):
        for r in (i, -1 - i):
            m = a[r].mean(0)
            a[r] = m + (a[r] - m) * (i / n)
    return a


# ---------------------------------------------------------------- writing
total = 0
def put(path, data):
    global total
    with open(os.path.join(OUT, path), 'wb') as f:
        f.write(data)
    total += len(data)
    print(f'  {path} {len(data) / 1e6:.2f} MB')


def webp(a, path, q=82):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    f = os.path.join(OUT, path)
    im.save(f, 'WEBP', quality=q, method=5)
    global total
    total += os.path.getsize(f)
    print(f'  {path} {os.path.getsize(f) / 1e6:.2f} MB')


def levels(name, a, top=None, q=82, core=True, q1=78):
    """A map in several sizes: 1024 wide in core/, 2048 in one piece, 4096 in two, 8192 in eight pieces of 2048 x 2048."""
    a = poles(a.copy())
    top = top or a.shape[1]
    grey = a.ndim == 2
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'L' if grey else 'RGB')
    size = lambda w: np.asarray(im if im.width == w else im.resize((w, w // 2), Image.LANCZOS), np.float32) / 255
    webp(size(1024), f"{'core/planets-' if core else 'planets/'}{name}-1.webp", q1)
    for k in (2, 4, 8):
        w = k * 1024
        if w > top:
            break
        b = size(w)
        n = 0
        for y in range(max(1, k // 4)):
            for x in range(max(1, k // 2)):
                webp(b[y * 2048:(y + 1) * 2048, x * 2048:(x + 1) * 2048], f'planets/{name}-{k}-{n}.webp', q)
                n += 1


def relief(name, h, step, k):
    """Heights in steps of so many metres: difference to the mean of the left and the upper neighbour, low bytes first, then high ones."""
    v = np.round(h / step).astype(np.int32)
    left = np.concatenate([np.zeros((v.shape[0], 1), np.int32), v[:, :-1]], 1)
    up = np.concatenate([np.zeros((1, v.shape[1]), np.int32), v[:-1]], 0)
    left[:, 0] = up[:, 0]
    up[0] = left[0]
    d = v - ((left + up) >> 1)
    z = ((d << 1) ^ (d >> 31)).astype(np.uint16)
    b = (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
    put(f'planets/{name}-h{k}.bin.gz', gzip.compress(b, 9, mtime=0))


JOBS = {}
def job(f):
    JOBS[f.__name__] = f
    return f


# ---------------------------------------------------------------- the maps
@job
def moon():
    a = picture('moon.tif', 8192)
    levels('moon', a, 8192, 90)
    h = heights('moon-height.tif', 4096, 0.5) - 10000  # half metres above -10 km
    print('  height', h.min(), h.max())
    relief('moon', h, 4, 4)


@job
def mars():
    levels('mars', tiles('mars', 8192), 8192, 88)
    h = half(heights('mars-height.img', 4096))
    print('  height', h.min(), h.max())
    relief('mars', h, 4, 4)


@job
def earth():
    levels('earth', tiles('earth', 8192), 8192, 88)
    n = tiles('earth-night', 8192) @ LUMA
    levels('earth-night', n, 8192, 88)
    levels('earth-clouds', picture('earth-clouds.jpg', 8192)[..., 0] if picture('earth-clouds.jpg', 64).ndim == 3 else picture('earth-clouds.jpg', 8192), 8192, 88)
    s = picture('earth-sea.tif', 4096)
    levels('earth-sea', s if s.ndim == 2 else s[..., 0], 4096, 88)
    h = heights('earth-height.tif', 4096)
    print('  height', h.min(), h.max())
    relief('earth', np.maximum(h, 0), 4, 4)


def gaps(a, hole, soft=24, strength=0.8):
    """Parts that no spacecraft has seen: the brightness around them runs on, with the fine structure of the other half of the globe."""
    g = a if a.ndim == 3 else a[..., None]
    out = []
    w = np.clip(blur(hole.astype(np.float32), soft) * 2.2, 0, 1)
    w = np.maximum(w, hole)
    for i in range(g.shape[2]):
        low = blur(fill(np.where(hole, np.nan, g[..., i])), 40)
        high = g[..., i] - blur(g[..., i], 40)
        high = np.where(blur(hole.astype(np.float32), 30) > 0.01, 0, high)
        far = np.roll(high[::-1], high.shape[1] // 2, 1) * strength
        out.append(g[..., i] * (1 - w) + (low + far) * w)
    r = np.clip(np.stack(out, 2), 0, 1)
    return r if a.ndim == 3 else r[..., 0]


def even(a, s=220, k=0.6):
    """Takes out part of the differences between the pictures that a mosaic is made of."""
    m = blur(a, s)
    return np.clip(a - (m - m.mean()) * k, 0, 1)


def grown(h, n):
    return np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * n + 1))) > 0


@job
def mercury():
    g = tiles('mercury', 8192, True)
    g = gaps(g, grown(g < 0.02, 3) & (np.abs(np.linspace(90, -90, 4096))[:, None] > 70))
    levels('mercury', toned(g, '#7d7065', '#c9beb0', 1.35), 8192, 86)
    h = heights('mercury-height.tif', 4096, 1.0, -30000)
    print('  height', h.min(), h.max())
    relief('mercury', h, 4, 4)


@job
def venus():
    levels('venus', vivid(picture('venus.jpg', 4096), 0.5, 1.06, 0.9), 4096, 88)


@job
def io():
    levels('io', vivid(picture('io.tif', 8192), 0.92, 1.12), 8192, 84)


@job
def europa():
    g = picture('europa.tif', 8192)
    g = gaps(g, grown(g < 0.03, 6) & (np.linspace(90, -90, 4096)[:, None] < -70))
    g = even(g, 200, 0.45)
    levels('europa', toned(g, '#7a4f36', '#fbf6ec', 1.2, 1.15), 8192, 84)


@job
def ganymede():
    a = picture('ganymede.tif', 8192)
    a = gaps(a, grown((a.max(2) < 0.03), 6) & (np.abs(np.linspace(90, -90, 4096))[:, None] > 60))
    levels('ganymede', vivid(a, 0.7, 1.08) * np.array([1.02, 0.99, 0.95], np.float32), 8192, 82)


@job
def callisto():
    g = picture('callisto.tif', 8192)
    g = gaps(g, grown(g < 0.02, 6) & (np.abs(np.linspace(90, -90, 4096))[:, None] > 60))
    g = even(g, 260, 0.6)
    levels('callisto', toned(g, '#6b5a48', '#efe6d6', 1.5, 0.95), 8192, 82)


@job
def triton():
    a = picture('triton.tif', 4096)
    a = gaps(a, grown(a.max(2) < 0.03, 8) & (np.linspace(90, -90, 2048)[:, None] > -15), 40)
    g = even(a @ LUMA, 200, 0.25)
    t = toned(g, '#8c7566', '#fff1e8', 1.35, 0.8)
    levels('triton', np.clip(t + (a - (a @ LUMA)[..., None]) * 0.18, 0, 1), 4096, 86)


@job
def pluto():
    g = picture('pluto.tif', 8192)
    g = gaps(g, grown(g < 0.004, 6) & (np.linspace(90, -90, 4096)[:, None] < -25), 60)
    levels('pluto', toned(g, '#6a3f28', '#f6e8d2', 1.25, 0.85), 8192, 84)
    h = heights('pluto-height.tif', 4096, 1.0, -20000)
    print('  height', h.min(), h.max())
    relief('pluto', h, 8, 4)


@job
def charon():
    g = picture('charon.tif', 4096)
    lat = np.linspace(90, -90, 2048)[:, None]
    g = gaps(g, grown(g < 0.004, 5) & (lat < -20), 40)
    a = toned(g, '#76706a', '#dcd8d2', 1.35, 0.85)
    red = np.clip((lat - 55) / 25, 0, 1)[..., None]  # the reddish cap at the north pole
    levels('charon', np.clip(a * (1 + red * (np.array([1.12, 0.9, 0.76], np.float32) - 1)) + red * np.array([0.05, 0.02, 0], np.float32), 0, 1), 4096, 86)
    h = heights('charon-height.tif', 2048, 1.0, -20000)
    print('  height', h.min(), h.max())
    relief('charon', h, 8, 2)


@job
def titan():
    g = blur(picture('titan.tif', 4096), 1.2)
    levels('titan', toned(even(g, 200, 0.3), '#5a3a1c', '#d8a860', 0.95, 0.9), 4096, 84)


ICY = {  # tone of the dark and the bright parts, gain and gamma; the same numbers are in js/universe/look/bodies.js for the tiles
    'enceladus': ('#b4c6d2', '#ffffff', 1.55, 0.72),
    'tethys': ('#9a968e', '#fffcf4', 1.55, 0.8),
    'dione': ('#847d74', '#faf6ee', 1.3, 0.85),
    'rhea': ('#857c70', '#f6f0e4', 1.3, 0.85),
    'mimas': ('#86827c', '#f4f2ee', 1.3, 0.9),
    'iapetus': ('#4c3320', '#f4ead8', 1.55, 1.9),
}


@job
def icy():
    for n, (d, l, gain, gamma) in ICY.items():
        g = tiles(n, 4096, True)
        levels(n, toned(gaps(g, grown(g < 0.004, 2)), d, l, gain, gamma), 4096, 84)


@job
def ceres():
    g = tiles('ceres', 4096, True)
    g = gaps(g, grown(g < 0.01, 4) & (np.abs(np.linspace(90, -90, 2048))[:, None] > 60))
    levels('ceres', toned(g, '#635e59', '#e6e4e0', 1.0, 1.0), 4096, 86)
    h = heights('ceres-height.tif', 4096, 1.0, -30000)
    print('  height', h.min(), h.max())
    relief('ceres', h, 8, 4)


@job
def vesta():
    g = tiles('vesta', 4096, True)
    lat = np.linspace(90, -90, 2048)[:, None]
    g = gaps(g, grown(g < 0.03, 3) & (lat > 25), 30)
    levels('vesta', toned(even(g, 160, 0.7), '#6e675f', '#e4ded4', 1.4, 0.95), 4096, 86)
    h = heights('vesta-height.tif', 2048, 1.0, -60000)
    print('  height', h.min(), h.max())
    relief('vesta', h, 16, 2)


@job
def giants():
    j = vivid(picture('jupiter.jpg', 4096), 1.08, 1.0, 1.12) * np.array([1.04, 0.985, 0.9], np.float32)
    levels('jupiter', j, 4096, 90)
    levels('saturn', vivid(picture('saturn.jpg', 4096), 0.95, 0.98, 1.1), 4096, 90)
    levels('uranus', vivid(picture('uranus.jpg', 2048), 0.75, 1.04), 2048, 90)
    n = vivid(picture('neptune.jpg', 2048), 0.62, 1.42, 0.8)
    levels('neptune', n, 2048, 90)


@job
def rings():
    """The rings of Saturn from the inner to the outer edge in 4096 steps: colour from Cassini's scan, how much light they hold back in alpha."""
    a = np.asarray(Image.open(os.path.join(SRC, 'rings.tif')).convert('RGB'), np.float32) / 255
    r = a[a.shape[0] // 2 - 25:a.shape[0] // 2 + 25].mean(0)
    l = r @ LUMA
    dark = lambda lo, hi: lo + int(np.argmin(np.convolve(l[lo:hi], np.ones(9) / 9, 'same')[5:-5])) + 5
    edge = lambda lo, hi: lo + int(np.argmax(np.abs(np.diff(np.convolve(l[lo:hi], np.ones(15) / 15, 'same')))[10:-10])) + 10
    # places of gaps and edges that are known in km
    marks = [(dark(1100, 1400), 77870), (dark(3150, 3420), 87510), (edge(3550, 3900), 91975), (edge(7900, 8100), 117570), (dark(10500, 10700), 133589), (edge(10980, 11200), 136775), (int(np.argmax(l[11400:11700])) + 11400, 140220)]
    print('  marks', marks)
    km = np.linspace(74400, 140600, 4096)
    x = np.interp(km, [m[1] for m in marks], [m[0] for m in marks])
    lo, hi = marks[0], marks[1]
    x = np.where(km < lo[1], lo[0] + (km - lo[1]) * (hi[0] - lo[0]) / (hi[1] - lo[1]), x)
    c = np.stack([np.interp(x, np.arange(len(l)), r[:, i]) for i in range(3)], 1)
    b = c @ LUMA
    # how dense: from how bright each ring looks and how dense it is on the whole (Cassini, star occultations)
    full = np.interp(km, [74400, 91900, 92100, 105000, 117500, 117700, 121900, 122100, 136800, 140000, 140600], [0.45, 0.5, 0.95, 1.0, 1.0, 0.45, 0.5, 0.75, 0.72, 0.4, 0.4])
    top = np.interp(km, [74400, 91900, 92100, 117500, 117700, 121900, 122100, 136800, 140600], [0.8, 0.8, 0.78, 0.78, 0.8, 0.8, 0.62, 0.62, 0.3])
    dense = np.clip(b / top, 0, 1) * full
    look = c / np.maximum(b, 0.02)[:, None] * np.clip(b / np.maximum(dense, 0.02) * 0.95, 0, 1)[:, None]
    p = np.concatenate([np.clip(look, 0, 1), np.clip(dense, 0, 1)[:, None]], 1)
    im = Image.fromarray((p[None] * 255 + 0.5).astype(np.uint8), 'RGBA')
    f = 'core/planets-rings.png'
    im.save(os.path.join(OUT, f), optimize=True)
    print(f'  {f} {os.path.getsize(os.path.join(OUT, f)) / 1e6:.3f} MB')


if __name__ == '__main__':
    for n, f in JOBS.items():
        if not ONLY or n in ONLY:
            print(n)
            f()
    print(f'{total / 1e6:.1f} MB')
