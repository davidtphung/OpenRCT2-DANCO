# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Lays out the cover art from the Blender renders:
#   art/covers/hero-city.png  (art/blender/render_hero.py, transparent sky)
#   art/covers/logotype.png   (art/blender/render_logotype.py, transparent)
# Paints a sky with clouds behind the city, then writes the game cover, the soundtrack front and
# back (with the tracklist), the disc label, a wide landing-page hero and a social share image.
# Usage: python3 -I scripts/make-covers.py
import math
import os
import random
import re

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
A = os.path.join(ROOT, 'art', 'covers')
OUT = os.path.join(ROOT, 'art', 'covers', 'out')
WEB = os.path.join(ROOT, 'public', 'art')
os.makedirs(OUT, exist_ok=True)
os.makedirs(WEB, exist_ok=True)
DISPLAY = os.path.join(ROOT, 'art', 'fonts', 'ArchivoBlack-Regular.ttf')
SANS = os.path.join(ROOT, 'art', 'fonts', 'PlusJakartaSans.ttf')
IKB = (0, 47, 167)
GOLD = (255, 176, 0)


def font(size, weight='Bold', display=False):
    if display:
        return ImageFont.truetype(DISPLAY, size)
    f = ImageFont.truetype(SANS, size)
    f.set_variation_by_name(weight)
    return f


def tracks():
    src = open(os.path.join(ROOT, 'src', 'game', 'audio.ts')).read()
    return re.findall(r"title: '([^']+)'", src)


# ---------------------------------------------------------------- sky

def noise(w, h, seed):
    """Fractal value noise (0..255, float image) from upscaled random grids."""
    rnd = random.Random(seed)
    acc = [0.0] * (w * h)
    amp = 1.0
    total = 0.0
    for octave in range(6):
        s = 2 ** (octave + 2)
        small = Image.new('L', (s, max(2, s * h // w)))
        small.putdata([rnd.randint(0, 255) for _ in range(small.width * small.height)])
        layer = list(small.resize((w, h), Image.BICUBIC).get_flattened_data())
        acc = [a + b * amp for a, b in zip(acc, layer)]
        total += amp
        amp *= 0.55
    out = Image.new('F', (w, h))
    out.putdata([a / total for a in acc])
    return out


def sky(w, h, seed=7):
    """Blue sky: deep at the top, pale at the horizon, with soft cumulus clouds."""
    top = (22, 86, 196)
    mid = (74, 150, 232)
    hor = (206, 232, 252)
    g = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / (h - 1)
        if t < 0.6:
            k = t / 0.6
            c = tuple(int(top[i] + (mid[i] - top[i]) * k) for i in range(3))
        else:
            k = (t - 0.6) / 0.4
            c = tuple(int(mid[i] + (hor[i] - mid[i]) * k) for i in range(3))
        g.putpixel((0, y), c)
    s = g.resize((w, h))
    # clouds from fractal noise at low resolution, upscaled and softened
    lw, lh = max(64, w // 6), max(64, h // 6)
    n = noise(lw, lh, seed)
    cloud = Image.new('L', (lw, lh))
    cloud.putdata([int(max(0.0, min(1.0, (v - 120) / 70.0)) * 255) for v in n.get_flattened_data()])
    cloud = cloud.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(w / 300))
    shade = cloud.filter(ImageFilter.GaussianBlur(w / 120)).point(lambda v: int(v * 0.35))
    s = Image.composite(Image.new('RGB', (w, h), (150, 170, 200)), s, shade.transform(shade.size, Image.AFFINE, (1, 0, 0, 0, 1, -h // 120)))
    s = Image.composite(Image.new('RGB', (w, h), (255, 255, 255)), s, cloud)
    return s


def light_rays(img, origin, strength=60):
    w, h = img.size
    rays = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(rays)
    ox, oy = origin
    for k in range(9):
        a = math.radians(200 + k * 14)
        spread = math.radians(3 + (k % 3))
        L = w * 2
        p1 = (ox + L * math.cos(a - spread), oy + L * math.sin(a - spread))
        p2 = (ox + L * math.cos(a + spread), oy + L * math.sin(a + spread))
        d.polygon([origin, p1, p2], fill=strength if k % 2 == 0 else strength // 2)
    rays = rays.filter(ImageFilter.GaussianBlur(w / 80))
    return Image.composite(Image.new('RGB', (w, h), (255, 246, 220)), img, rays)


# ---------------------------------------------------------------- building blocks

HERO = Image.open(os.path.join(A, 'hero-city.png')).convert('RGBA')
LOGO = Image.open(os.path.join(A, 'logotype.png')).convert('RGBA')
LOGO = LOGO.crop(LOGO.getbbox())


def hero_scene(w, h, city_scale=1.0, city_y=0.0, seed=7):
    """Sky + the city render, scaled to the canvas height and centred."""
    base = sky(w, h, seed).convert('RGBA')
    base = light_rays(base.convert('RGB'), (int(w * 0.85), int(-h * 0.1)), 40).convert('RGBA')
    s = h / HERO.height * city_scale
    city = HERO.resize((int(HERO.width * s), int(HERO.height * s)), Image.LANCZOS)
    rgb, alpha = city.convert('RGB'), city.getchannel('A')
    rgb = ImageEnhance.Contrast(ImageEnhance.Color(rgb).enhance(1.25)).enhance(1.12)
    rgb = ImageEnhance.Brightness(rgb).enhance(0.96)
    city = Image.merge('RGBA', (*rgb.split(), alpha))
    base.alpha_composite(city, ((w - city.width) // 2, int(h - city.height + city_y * h)))
    return base


def put_logo(img, width_frac, cy_frac, glow=True):
    w, h = img.size
    lw = int(w * width_frac)
    lg = LOGO.resize((lw, int(LOGO.height * lw / LOGO.width)), Image.LANCZOS)
    x = (w - lg.width) // 2
    y = int(h * cy_frac - lg.height / 2)
    if glow:
        halo = Image.new('L', img.size, 0)
        a = lg.getchannel('A').point(lambda v: 255 if v > 10 else 0)
        halo.paste(a, (x, y))
        halo = halo.filter(ImageFilter.GaussianBlur(w / 45)).point(lambda v: int(v * 0.85))
        img.alpha_composite(Image.merge('RGBA', (*Image.new('RGB', img.size, (255, 255, 255)).split(), halo)))
    img.alpha_composite(lg, (x, y))
    return img


def text(img, xy, s, size, fill=(255, 255, 255), weight='Bold', anchor='la', display=False, shadow=True, spacing=0):
    d = ImageDraw.Draw(img)
    f = font(size, weight, display)
    if spacing:
        s = (' ' * 0).join(s)
    if shadow:
        sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).text((xy[0] + size * 0.04, xy[1] + size * 0.06), s, font=f, fill=(0, 0, 0, 140), anchor=anchor)
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(size * 0.05)))
    d.text(xy, s, font=f, fill=fill, anchor=anchor)


def spaced(s, n=1):
    return (' ' * n).join(s)


def ikb_band(img, y0, y1, alpha=235):
    band = Image.new('RGBA', (img.width, y1 - y0), (*IKB, alpha))
    img.alpha_composite(band, (0, y0))


# ---------------------------------------------------------------- the pieces

def game_cover():
    w, h = 1800, 2550
    img = hero_scene(w, h, city_scale=1.02, city_y=0.04)
    put_logo(img, 0.9, 0.79)
    ikb_band(img, 0, 150)
    text(img, (70, 75), 'PC  ·  MAC  ·  WEB', 58, weight='ExtraBold', anchor='lm', shadow=False)
    text(img, (w - 70, 75), 'NLT143 RESEARCH', 58, weight='ExtraBold', anchor='rm', shadow=False)
    text(img, (w // 2, h - 70), 'BUILD THE GRID. POWER THE CITY. WIN THE MARKET.', 50, weight='ExtraBold', anchor='mm')
    img.convert('RGB').save(os.path.join(OUT, 'game-cover.jpg'), quality=94)
    return img


def ost_front():
    w = h = 2400
    img = hero_scene(w, h, city_scale=1.0, city_y=0.03)
    put_logo(img, 0.86, 0.78)
    ikb_band(img, 0, 140)
    text(img, (w // 2, 70), spaced('ORIGINAL GAME SOUNDTRACK'), 64, weight='ExtraBold', anchor='mm', shadow=False)
    text(img, (w // 2, h - 90), 'MUSIC FROM POWERED LAND TYCOON  ·  NLT143 RESEARCH', 52, weight='Bold', anchor='mm')
    img.convert('RGB').save(os.path.join(OUT, 'ost-front.jpg'), quality=94)
    return img


def ost_back():
    w, h = 2400, 1900
    img = hero_scene(w, h, city_scale=1.25, city_y=0.12, seed=11)
    img = Image.blend(img, Image.new('RGBA', img.size, (255, 255, 255, 255)), 0.08)
    panel = Image.new('RGBA', (1140, h - 260), (0, 26, 102, 205))
    img.alpha_composite(panel, (150, 130))
    lg = LOGO.resize((720, int(LOGO.height * 720 / LOGO.width)), Image.LANCZOS)
    img.alpha_composite(lg, (270, 175))
    y = 180 + lg.height + 50
    text(img, (270, y), 'ORIGINAL GAME SOUNDTRACK', 40, fill=(255, 210, 90), weight='ExtraBold')
    y += 80
    ts = tracks()
    # One column, rows sized to fit every track above the credits.
    step = min(57, int((h - 290 - y) / len(ts)))
    size = min(40, int(step * 0.74))
    for i, t in enumerate(ts):
        text(img, (270, y + i * step), f'{i + 1:>2}.  {t}', size, weight='SemiBold', shadow=False)
    text(img, (270, h - 250), 'Published by NLT143 RESEARCH. Created by David T Phung.', 30, weight='Medium', shadow=False)
    text(img, (270, h - 205), 'Original music for Powered Land Tycoon. poweredlandtycoon.com', 30, weight='Medium', shadow=False)
    # spines
    for x, rot in ((60, 90), (w - 60, 270)):
        sp = Image.new('RGBA', (h, 90), (*IKB, 255))
        ImageDraw.Draw(sp).text((h // 2, 45), spaced('POWERED LAND TYCOON  ·  ORIGINAL SOUNDTRACK'), font=font(40, 'ExtraBold'), fill=(255, 255, 255), anchor='mm')
        sp = sp.rotate(rot, expand=True)
        img.alpha_composite(sp, (x - 45, 0))
    img.convert('RGB').save(os.path.join(OUT, 'ost-back.jpg'), quality=94)


def disc():
    s = 2400
    art = hero_scene(s, s, city_scale=1.35, city_y=0.22, seed=5)
    art = put_logo(art, 0.6, 0.765, glow=True)
    mask = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([20, 20, s - 20, s - 20], fill=255)
    hole = s * 0.16
    d.ellipse([s / 2 - hole, s / 2 - hole, s / 2 + hole, s / 2 + hole], fill=0)
    out = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    out.paste(art, (0, 0), mask)
    ring = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse([s / 2 - hole - 60, s / 2 - hole - 60, s / 2 + hole + 60, s / 2 + hole + 60], outline=(255, 255, 255, 200), width=10)
    rd.ellipse([22, 22, s - 22, s - 22], outline=(255, 255, 255, 180), width=8)
    out.alpha_composite(ring)
    text(out, (s // 2, int(s * 0.885)), 'ORIGINAL GAME SOUNDTRACK', 52, weight='ExtraBold', anchor='mm')
    text(out, (s // 2, int(s * 0.93)), 'NLT143 RESEARCH', 44, fill=(255, 255, 255), weight='ExtraBold', anchor='mm')
    out.save(os.path.join(OUT, 'disc.png'))


def landing():
    w, h = 2880, 1620
    img = hero_scene(w, h, city_scale=1.08, city_y=0.08, seed=3)
    img.convert('RGB').save(os.path.join(WEB, 'hero-wide.jpg'), quality=86)
    put_logo(img, 0.56, 0.8)
    img.convert('RGB').resize((1440, 810), Image.LANCZOS).save(os.path.join(WEB, 'hero-wide-logo.jpg'), quality=86)
    og = hero_scene(1200, 630, city_scale=1.12, city_y=0.12, seed=3)
    put_logo(og, 0.62, 0.78)
    og.convert('RGB').save(os.path.join(WEB, 'og-image.jpg'), quality=88)


lw = 1400
LOGO.resize((lw, int(LOGO.height * lw / LOGO.width)), Image.LANCZOS).save(os.path.join(WEB, 'logotype.png'), optimize=True)
fc = game_cover()
fc.convert('RGB').resize((900, 1275), Image.LANCZOS).save(os.path.join(WEB, 'game-cover.jpg'), quality=86)
f = ost_front()
f.convert('RGB').resize((1200, 1200), Image.LANCZOS).save(os.path.join(WEB, 'ost-cover.jpg'), quality=86)
ost_back()
disc()
landing()
print('covers written to', OUT, 'and', WEB)
