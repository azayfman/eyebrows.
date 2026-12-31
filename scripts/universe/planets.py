"""Makes the maps in data/universe/planets/ out of what planets.mjs has downloaded. See docs/universe/planets.md.
python3 -I planets.py <downloads> <data/universe> [names...]   needs numpy and Pillow
Every map covers the whole ball: longitude -180 to 180 from left to right, latitude 90 to -90 from top to bottom."""
import gzip, json, os, sys
import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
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
    """Soft copy, round the back as well."""
    p = int(s * 3) + 1
    b = np.concatenate([a[:, -p:], a, a[:, :p]], 1)
    f = lambda x: np.asarray(Image.fromarray(x).filter(ImageFilter.GaussianBlur(s)))
    b = f(b) if b.ndim == 2 else np.stack([f(b[..., i]) for i in range(b.shape[2])], 2)
    return b[:, p:-p]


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
    levels('moon', vivid(a, 1.0), 8192, 80)
    h = heights('moon-height.tif', 4096, 0.5) - 10000  # half metres above -10 km
    print('  height', h.min(), h.max())
    relief('moon', h, 4, 4)


@job
def mars():
    levels('mars', tiles('mars', 8192), 8192, 80)
    h = half(heights('mars-height.img', 4096))
    print('  height', h.min(), h.max())
    relief('mars', h, 4, 4)


@job
def earth():
    levels('earth', tiles('earth', 8192), 8192, 80)
    n = tiles('earth-night', 8192) @ LUMA
    levels('earth-night', n, 8192, 80)
    levels('earth-clouds', picture('earth-clouds.jpg', 8192)[..., 0] if picture('earth-clouds.jpg', 64).ndim == 3 else picture('earth-clouds.jpg', 8192), 8192, 80)
    s = picture('earth-sea.tif', 4096)
    levels('earth-sea', s if s.ndim == 2 else s[..., 0], 4096, 80)
    h = heights('earth-height.tif', 4096)
    print('  height', h.min(), h.max())
    relief('earth', np.maximum(h, 0), 4, 4)


if __name__ == '__main__':
    for n, f in JOBS.items():
        if not ONLY or n in ONLY:
            print(n)
            f()
    print(f'{total / 1e6:.1f} MB')
