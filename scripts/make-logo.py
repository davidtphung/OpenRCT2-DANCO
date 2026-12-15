# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Builds every app icon from the Blender render (art/logo/logo-object.png, made by
# art/blender/render_logo.py): the object on an International Klein Blue (IKB, #002FA7)
# squircle tile with a soft glow and highlight.
# Usage: python3 scripts/make-logo.py
from PIL import Image, ImageDraw, ImageFilter

SRC = 'art/logo/logo-object.png'
IKB = (0, 47, 167)


def squircle_mask(size, n=5.0, ss=4):
    big = size * ss
    m = Image.new('L', (big, big), 0)
    px = m.load()
    r = big / 2
    for y in range(big):
        ny = abs((y + 0.5 - r) / r)
        row_limit = (1 - ny ** n) ** (1 / n) if ny < 1 else 0
        x0 = int(r - row_limit * r)
        x1 = int(r + row_limit * r)
        for x in range(x0, x1):
            px[x, y] = 255
    return m.resize((size, size), Image.LANCZOS)


def tile(size, rounded=True):
    """Klein-blue tile: diagonal gradient, glow behind the bolt, top highlight."""
    g = Image.new('RGB', (size, size))
    d = ImageDraw.Draw(g)
    top = (26, 78, 214)
    bot = (0, 24, 112)
    for i in range(size * 2):
        t = i / (size * 2 - 1)
        c = tuple(int(top[k] + (bot[k] - top[k]) * t) for k in range(3))
        d.line([(i, 0), (0, i)], fill=c)
    glow = Image.new('L', (size, size), 0)
    ImageDraw.Draw(glow).ellipse([size * 0.18, size * 0.05, size * 0.82, size * 0.62], fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    g = Image.composite(Image.new('RGB', (size, size), (90, 140, 255)), g, glow)
    hl = Image.new('L', (size, size), 0)
    ImageDraw.Draw(hl).ellipse([-size * 0.3, -size * 0.75, size * 1.3, size * 0.35], fill=38)
    hl = hl.filter(ImageFilter.GaussianBlur(size * 0.04))
    g = Image.composite(Image.new('RGB', (size, size), (255, 255, 255)), g, hl)
    out = g.convert('RGBA')
    if rounded:
        out.putalpha(squircle_mask(size))
    return out


def place(canvas, obj, box_frac, center=(0.5, 0.5)):
    w = canvas.width
    bb = obj.getbbox()
    o = obj.crop(bb)
    scale = (w * box_frac) / max(o.width, o.height)
    o = o.resize((max(1, int(o.width * scale)), max(1, int(o.height * scale))), Image.LANCZOS)
    x = int(w * center[0] - o.width / 2)
    y = int(w * center[1] - o.height / 2)
    canvas.alpha_composite(o, (x, y))
    return canvas


def icon(size, rounded=True, obj_frac=0.84, inset=0.0, shadow=False):
    """`inset` shrinks the tile inside a transparent canvas (macOS icon grid); `shadow` adds a drop shadow."""
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ts = int(round(size * (1 - 2 * inset)))
    off = (size - ts) // 2
    if shadow:
        sh = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        m = squircle_mask(ts).point(lambda v: int(v * 0.45))
        sh.paste((0, 0, 30, 255), (off, off + int(size * 0.012)), m)
        sh = sh.filter(ImageFilter.GaussianBlur(size * 0.014))
        canvas.alpha_composite(sh)
    t = tile(ts, rounded)
    t = place(t, OBJ, obj_frac, (0.5, 0.52))
    if rounded:
        a = squircle_mask(ts)
        t.putalpha(Image.composite(t.getchannel('A'), Image.new('L', (ts, ts), 0), a))
    canvas.alpha_composite(t, (off, off))
    return canvas


OBJ = Image.open(SRC).convert('RGBA')

# macOS: 824 px tile on a 1024 canvas (Apple's icon grid) with a soft drop shadow
icon(1024, inset=100 / 1024, shadow=True, obj_frac=0.86).save('desktop/build/icon.png')
# Web app icons (rounded tile filling the canvas)
for s in (512, 192):
    icon(s, obj_frac=0.86).save(f'public/icons/icon-{s}.png')
# Maskable: full-bleed square, artwork inside the 80% safe zone
icon(512, rounded=False, obj_frac=0.66).save('public/icons/icon-maskable-512.png')
# iOS home screen: opaque square (iOS rounds it)
icon(180, rounded=False, obj_frac=0.82).convert('RGB').save('public/icons/apple-touch-icon.png')
# Favicons and the in-game header logo
icon(64, obj_frac=0.9).save('public/favicon-64.png')
icon(32, obj_frac=0.92).save('public/favicon-32.png')
icon(256, obj_frac=0.86).save('public/icons/logo-256.png')
print('icons written')
