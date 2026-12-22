"""Repairs and shrinks the "battle" art. python3 tools/prepare_battle_art.py <folder of ChatGPT PNGs>
Pieces were cropped from one sheet, so a clipped edge is found in the neighbouring file and stitched back."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
SRC, OUT = sys.argv[1] + '/', 'art/battle/'
os.makedirs(OUT, exist_ok=True)
load = lambda n: np.array(Image.open(SRC + n + '.png').convert('RGBA')).astype(np.float32)

def split(a):
    """main object alone, and whatever stray bits lie beside it"""
    lab, n = nd.label(a[..., 3] > 12); size = nd.sum(a[..., 3] > 12, lab, range(1, n + 1)); big = lab == np.argmax(size) + 1
    near = nd.binary_dilation(big, iterations=3)
    return a * near[..., None], a * ~nd.binary_dilation(big, iterations=6)[..., None]
def crop(a):
    ys, xs = np.where(a[..., 3] > 12); return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], xs.min(), ys.min()
def resize(a, s):
    im = Image.fromarray(np.concatenate([a[..., :3] * a[..., 3:] / 255, a[..., 3:]], 2).clip(0, 255).astype('uint8'), 'RGBA')  # premultiplied
    b = np.array(im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)).astype(np.float32)
    b[..., :3] = np.where(b[..., 3:] > 0, b[..., :3] * 255 / np.maximum(b[..., 3:], 1), 0); return b.clip(0, 255)

def mend(left_name, right_name):
    """the right piece's lost left edge sits at the far right of the left piece's file"""
    _, stray = split(load(left_name)); main, _ = split(load(right_name))
    xs = np.where(stray[..., 3].max(0) > 12)[0]; stray = stray[:, xs[xs > 250].min():xs.max() + 1]
    x0 = np.where(main[..., 3].max(0) > 60)[0][0]; pre = lambda a: a[..., :3] * a[..., 3:] / 255
    edge = np.concatenate([pre(main[:, x0:x0 + 2]).mean(1), main[:, x0:x0 + 2, 3:].mean(1)], 1); best = (1e18,)
    for s in np.arange(.8, 1.25, .005):
        r = resize(stray, s); e = np.concatenate([pre(r[:, -3:-1]).mean(1), r[:, -3:-1, 3:].mean(1)], 1)
        for dy in range(-60, 61):
            col = np.zeros((512, 4)); a, b = max(0, dy), min(512, dy + len(e)); col[a:b] = e[a - dy:b - dy]
            err = np.abs(col - edge).mean()
            if err < best[0]: best = (err, s, dy)
    err, s, dy = best; r = resize(stray, s)[:, :-1]; w = r.shape[1]
    out = np.zeros((512, 512 + w, 4), np.float32); out[:, w:] = main; at = x0 + w - w + 1
    a, b = max(0, dy), min(512, dy + len(r)); piece = r[a - dy:b - dy]; spot = out[a:b, at:at + w]
    out[a:b, at:at + w] = np.where(piece[..., 3:] >= spot[..., 3:], piece, spot)
    print(f'{right_name}: added {w}px, scale {s:.3f}, shift {dy}, mismatch {err:.1f}'); return out

SCALE = {'P': .80, 'N': .91, 'B': .95, 'R': .87, 'Q': .98, 'K': .98}        # so a Pawn looks smaller than a King
SIZE = 288
def piece(name, a):
    a, _, _ = crop(split(a)[0]); s = SCALE[name[1]] * (SIZE * .95) / a.shape[0]
    a = resize(a, s); H, W = a.shape[:2]; base = a[int(H * .88):int(H * .95), :, 3].max(0) > 60; mid = np.where(base)[0]; mid = (mid[0] + mid[-1]) / 2
    x = int(np.clip(SIZE / 2 - mid, 3, max(3, SIZE - 3 - W))); im = Image.new('RGBA', (SIZE, SIZE))
    p = Image.fromarray(a[:, :SIZE - 6].astype('uint8'), 'RGBA'); full = Image.new('RGBA', im.size); full.paste(p, (x, SIZE - 8 - H))
    line = full.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))   # thin dark outline
    ink = Image.new('RGBA', im.size, (22, 26, 26, 255) if name[0] == 'w' else (12, 18, 20, 255)); ink.putalpha(line)
    im.alpha_composite(ink); im.alpha_composite(full); im.save(OUT + name + '.webp', quality=90, method=6)

for c in 'wb':
    for p in 'PNB': piece(c + p, load(c + p))
    piece(c + 'R', mend(c + 'B', c + 'R')); piece(c + 'Q', mend(c + 'R', c + 'Q')); piece(c + 'K', mend(c + 'Q', c + 'K'))
for n in ['mine-w', 'mine-b', 'rock', 'fire', 'freeze', 'shatter']:
    a, stray = split(load(n)); 
    if n == 'freeze':                                       # keep its loose crystal chip, drop the bit of fireball
        stray[:, :150] = 0; a = np.where(a[..., 3:] > 0, a, stray)
    if n == 'fire':                                         # soften the clipped flame tips
        a[..., 3] *= np.clip((231 - np.arange(256)) / 16, 0, 1)[None]
    Image.fromarray(a.astype('uint8'), 'RGBA').resize((192, 192), Image.LANCZOS).save(OUT + n + '.webp', quality=90)
ice = load('ice')                                           # a fake transparency checkerboard was painted in: smooth it away
soft = np.stack([nd.gaussian_filter(ice[..., k], 11) for k in range(4)], 2); m = np.zeros((512, 512), np.float32); m[125:415, 95:372] = 1
m = nd.gaussian_filter(m, 14)[..., None]; ice = ice * (1 - m) + soft * m
Image.fromarray(ice.clip(0, 255).astype('uint8'), 'RGBA').resize((SIZE, SIZE), Image.LANCZOS).save(OUT + 'ice.webp', quality=90)
for n in ['rock', 'fire', 'spit', 'freeze', 'shatter', 'detonate', 'disarm', 'capture']:
    Image.open(SRC + n + '-hit.png').save(OUT + n + '-hit.webp', quality=86)
Image.open(SRC + 'cover.png').convert('RGB').resize((1200, 1200), Image.LANCZOS).save(OUT + 'cover.webp', quality=84)

# Stone board painted here: soft mottling, a few veins, bevelled squares
rng = np.random.default_rng(7); N = 1024; C = N // 8; img = np.zeros((N, N, 3), np.float32)
cloud = sum(w * (lambda g: (g - g.mean()) / g.std())(nd.gaussian_filter(rng.normal(size=(N, N)), s)) for s, w in [(28, 3.5), (9, 2.5), (2, 1.8), (.6, 1.5)])
yy, xx = np.mgrid[0:C, 0:C]; e = np.minimum(np.minimum(xx, yy), np.minimum(C - 1 - xx, C - 1 - yy))
bevel = np.where(e < 3, np.where(np.minimum(xx, yy) <= np.minimum(C - 1 - xx, C - 1 - yy), 13, -20), 0) + np.where(e < 1, -30, 0)
for r in range(8):
    for f in range(8):
        dark = (r + f) % 2 == 1; q = np.s_[r * C:(r + 1) * C, f * C:(f + 1) * C]; dy, dx = rng.integers(0, N - C, 2)
        tex = cloud[dy:dy + C, dx:dx + C]; v = np.abs(cloud[dx:dx + C, dy:dy + C]) < .35
        img[q] = np.array((126, 129, 104) if dark else (216, 204, 176), np.float32) + rng.normal() * 3
        img[q] += (tex * 1.25 + bevel - nd.gaussian_filter(v.astype(np.float32), .8) * 5)[..., None]
Image.fromarray(img.clip(0, 255).astype('uint8')).save(OUT + 'board.webp', quality=86)
