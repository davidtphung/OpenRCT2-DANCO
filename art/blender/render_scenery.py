# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Town buildings, trees and rocks as one-tile sprites, rendered with the same camera, light and
# 2:1 projection as the building sprites (art/blender/render_buildings.py), so they drop into the
# map in place of the procedural drawings. Each sprite includes its own lot (lawn, driveway,
# parking) so the town reads as a detailed neighbourhood.
#   blender -b -P art/blender/render_scenery.py -- public/sprites/scenery [kind ...]
import importlib.util
import json
import os
import random
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'public/sprites/scenery'
ONLY = set(argv[1:])

os.environ['PLT_IMPORT'] = '1'
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('plt_buildings', os.path.join(here, 'render_buildings.py'))
B = importlib.util.module_from_spec(spec)
_saved = sys.argv
sys.argv = [_saved[0]]
spec.loader.exec_module(B)
sys.argv = _saved

box, roof, cyl, sphere, windows, windows_side = B.box, B.roof, B.cyl, B.sphere, B.windows, B.windows_side


def mats():
    M = B.materials()
    S = B.srgb
    M.update({
        'lawn': B.mat('lawn', S('#7fb069'), 0.95, noise=0.55),
        'lawn2': B.mat('lawn2', S('#6aa35a'), 0.95, noise=0.55),
        'drive': B.mat('drive', S('#b8b4ab'), 0.85, noise=0.3),
        'lot': B.mat('lot', S('#5d6168'), 0.85, noise=0.35),
        'paint': B.mat('paint', S('#f2f2f2'), 0.6),
        'siding_w': B.mat('siding_w', S('#f1ece2'), 0.6, noise=0.1),
        'siding_b': B.mat('siding_b', S('#9fb6c9'), 0.6, noise=0.1),
        'siding_y': B.mat('siding_y', S('#ead9a6'), 0.6, noise=0.1),
        'stucco': B.mat('stucco', S('#e2c9a8'), 0.8, noise=0.2),
        'brick2': B.mat('brick2', S('#8f4a38'), 0.9, noise=0.4),
        'roof_red': B.mat('roof_red', S('#a5432f'), 0.7, noise=0.25),
        'roof_slate': B.mat('roof_slate', S('#4b5563'), 0.6, noise=0.2),
        'roof_brown': B.mat('roof_brown', S('#6b4a36'), 0.75, noise=0.25),
        'roof_green': B.mat('roof_green', S('#4a6b52'), 0.7, noise=0.2),
        'door': B.mat('door', S('#7a3b2e'), 0.6),
        'awn_r': B.mat('awn_r', S('#d64541'), 0.6),
        'awn_b': B.mat('awn_b', S('#2a6fdb'), 0.6),
        'awn_g': B.mat('awn_g', S('#2f9e6e'), 0.6),
        'sign': B.mat('sign', S('#ffd23f'), 0.4, emit=S('#ffd23f'), emit_strength=0.6),
        'tower_glass': B.mat('tower_glass', S('#4f7fae'), 0.08, 0.4),
        'tower_dark': B.mat('tower_dark', S('#1f2a38'), 0.1, 0.5),
        'tower_stone': B.mat('tower_stone', S('#d8d0c0'), 0.7, noise=0.15),
        'band': B.mat('band', S('#eef0f2'), 0.4, 0.2),
        'leaf1': B.mat('leaf1', S('#3f8f3f'), 0.8, noise=0.5),
        'leaf2': B.mat('leaf2', S('#5aa645'), 0.8, noise=0.5),
        'leaf3': B.mat('leaf3', S('#2e6b46'), 0.8, noise=0.5),
        'leaf_dry': B.mat('leaf_dry', S('#8a9a4a'), 0.85, noise=0.5),
        'birch': B.mat('birch', S('#e8e4da'), 0.7),
        'cactus': B.mat('cactus', S('#5f8f4f'), 0.8, noise=0.3),
        'rock': B.mat('rock', S('#8b8f94'), 0.9, noise=0.5),
        'rock_d': B.mat('rock_d', S('#b08a62'), 0.9, noise=0.5),
    })
    return M


CAR_COLORS = ['#d23b3b', '#f2f2f2', '#2f6fd6', '#f2c230', '#2b2b2b', '#3aa05a', '#8a8f96']


def car(u, v, along_u, M, color):
    m = B.mat(f'car_{color}', B.srgb(color), 0.3, 0.5)
    if along_u:
        box(u - 0.11, v - 0.05, u + 0.11, v + 0.05, 0.6, 3.0, m, bevel=0.01)
        box(u - 0.05, v - 0.045, u + 0.06, v + 0.045, 3.0, 4.6, M['darkglass'], bevel=0.01)
    else:
        box(u - 0.05, v - 0.11, u + 0.05, v + 0.11, 0.6, 3.0, m, bevel=0.01)
        box(u - 0.045, v - 0.05, u + 0.045, v + 0.06, 3.0, 4.6, M['darkglass'], bevel=0.01)


def lot(M, m='lawn'):
    box(0.0, 0.0, 1.0, 1.0, 0.0, 0.7, M[m], bevel=0)


# ---------------------------------------------------------------- houses

HOUSES = [
    ('siding_w', 'roof_red', 1), ('brick2', 'roof_slate', 1), ('siding_b', 'roof_slate', 2),
    ('siding_y', 'roof_brown', 1), ('stucco', 'roof_red', 1), ('siding_w', 'roof_green', 2),
]


def house(i, M):
    wall, rf, storeys = HOUSES[i]
    rnd = random.Random(100 + i)
    lot(M, 'lawn' if i % 2 == 0 else 'lawn2')
    box(0.6, 0.55, 0.84, 1.0, 0.7, 0.95, M['drive'], bevel=0)
    u0, v0, u1, v1 = 0.14, 0.18, 0.6, 0.68
    H = 10 if storeys == 1 else 16
    box(u0, v0, u1, v1, 0.7, H, M[wall], bevel=0.008)
    roof(u0 - 0.04, v0 - 0.04, u1 + 0.04, v1 + 0.04, H, 7 if storeys == 1 else 8, M[rf])
    windows(u0 + 0.05, u1 - 0.05, v1, H * 0.35 + 1, H * 0.75, M['glass'], 3 if storeys == 1 else 2)
    if storeys == 2:
        windows(u0 + 0.05, u1 - 0.05, v1, 2.5, 6.0, M['glass'], 2)
    windows_side(v0 + 0.05, v1 - 0.05, u1, H * 0.4, H * 0.75, M['glass'], 2)
    box((u0 + u1) / 2 - 0.035, v1 - 0.006, (u0 + u1) / 2 + 0.035, v1 + 0.008, 0.7, 6.5, M['door'], bevel=0)
    # chimney
    box(u0 + 0.06, v0 + 0.1, u0 + 0.12, v0 + 0.16, H, H + 8, M['brick2'], bevel=0)
    # garage beside the house
    box(0.62, 0.24, 0.86, 0.55, 0.7, 8, M[wall], bevel=0.006)
    box(0.6, 0.22, 0.88, 0.57, 8, 9, M['roof_slate'], bevel=0.004)
    box(0.66, 0.548, 0.82, 0.558, 0.7, 6, M['white'], bevel=0)
    if rnd.random() < 0.6:
        car(0.72, 0.8, False, M, rnd.choice(CAR_COLORS))
    # backyard tree and hedges
    B.tree(0.1, 0.1, 0.75 + rnd.random() * 0.2, {**M, 'tree': M[rnd.choice(['leaf1', 'leaf2', 'leaf3'])]})
    for k in range(4):
        sphere(0.06 + k * 0.12, 0.94, 2.0, 0.05, M['leaf3'], squash=0.8)


# ---------------------------------------------------------------- shops

def shop(i, M):
    rnd = random.Random(200 + i)
    lot(M, 'lot')
    for k in range(4):
        box(0.12 + k * 0.2, 0.86, 0.13 + k * 0.2, 0.98, 0.7, 0.8, M['paint'], bevel=0)
    u0, v0, u1, v1 = 0.08, 0.08, 0.92, 0.6
    H = 14
    wall = ['stucco', 'brick2', 'siding_w'][i % 3]
    box(u0, v0, u1, v1, 0.7, H, M[wall], bevel=0.006)
    box(u0 - 0.01, v0 - 0.01, u1 + 0.01, v1 + 0.01, H, H + 1.6, M['white'], bevel=0)
    box(u0 + 0.06, v1 - 0.006, u1 - 0.06, v1 + 0.006, 1.2, 8.5, M['glass'], bevel=0)
    awn = ['awn_r', 'awn_b', 'awn_g'][i % 3]
    box(u0 + 0.04, v1, u1 - 0.04, v1 + 0.07, 8.5, 10, M[awn], bevel=0)
    box(u0 + 0.25, v1 + 0.002, u1 - 0.25, v1 + 0.012, 10.6, 13.2, M['sign'], bevel=0)
    windows_side(v0 + 0.06, v1 - 0.06, u1, 3, 9, M['glass'], 3)
    box(0.2, 0.2, 0.34, 0.34, H + 1.6, H + 5, M['steel'], bevel=0.01)
    for k in range(3):
        if rnd.random() < 0.8:
            car(0.22 + k * 0.2, 0.8, False, M, rnd.choice(CAR_COLORS))


# ---------------------------------------------------------------- mid-rise blocks

def block(i, M):
    rnd = random.Random(300 + i)
    lot(M, 'drive')
    floors = [4, 5, 6, 7][i]
    fh = 9.0
    H = floors * fh
    wall = ['brick2', 'stucco', 'siding_b', 'tower_stone'][i]
    u0, v0, u1, v1 = 0.1, 0.1, 0.9, 0.9
    box(u0, v0, u1, v1, 0.7, H, M[wall], bevel=0.006)
    box(u0 + 0.05, v1 - 0.006, u1 - 0.05, v1 + 0.006, 1.2, 7.5, M['glass'], bevel=0)
    for f in range(1, floors):
        z = f * fh
        windows(u0 + 0.04, u1 - 0.04, v1, z + 2.2, z + 6.6, M['glass'], 4)
        windows_side(v0 + 0.04, v1 - 0.04, u1, z + 2.2, z + 6.6, M['glass'], 4)
    box(u0 - 0.01, v0 - 0.01, u1 + 0.01, v1 + 0.01, H, H + 1.6, M['white'], bevel=0)
    box(0.25, 0.25, 0.45, 0.45, H + 1.6, H + 6, M['steel'], bevel=0.01)
    if rnd.random() < 0.6:
        cyl(0.7, 0.3, 0.07, H + 1.6, H + 9, M['rust'], verts=16)


# ---------------------------------------------------------------- towers (dense city core)

def tower(i, M):
    rnd = random.Random(400 + i)
    lot(M, 'drive')
    floors = [12, 16, 20, 25][i]
    fh = 7.6
    H = floors * fh
    face = ['tower_glass', 'tower_dark', 'tower_stone', 'tower_glass'][i]
    band = 'band' if face != 'tower_stone' else 'darkglass'
    u0, v0, u1, v1 = 0.12, 0.12, 0.88, 0.88
    box(u0, v0, u1, v1, 0.7, H, M[face], bevel=0.008)
    for f in range(1, floors):
        z = f * fh
        box(u0 - 0.006, v0 - 0.006, u1 + 0.006, v1 + 0.006, z, z + 1.1, M[band], bevel=0)
    if face == 'tower_stone':
        for f in range(1, floors):
            windows(u0 + 0.04, u1 - 0.04, v1, f * fh + 1.8, f * fh + 6.0, M['glass'], 4)
            windows_side(v0 + 0.04, v1 - 0.04, u1, f * fh + 1.8, f * fh + 6.0, M['glass'], 4)
    top = H
    if i >= 2:
        s = 0.14
        box(u0 + s, v0 + s, u1 - s, v1 - s, H, H + 18, M[face], bevel=0.008)
        top = H + 18
    box(0.35, 0.35, 0.65, 0.6, top, top + 5, M['roof'], bevel=0.01)
    if i == 3:
        cyl(0.5, 0.5, 0.012, top + 5, top + 34, M['steel'], verts=8)


# ---------------------------------------------------------------- trees and rocks

def tree_kind(i, M):
    rnd = random.Random(500 + i)
    if i == 0:  # broadleaf
        cyl(0.5, 0.5, 0.035, 0, 10, M['trunk'], verts=10)
        for (du, dv, z, r, m) in ((0, 0, 18, 0.2, 'leaf1'), (-0.08, 0.05, 15, 0.15, 'leaf2'), (0.08, -0.04, 21, 0.13, 'leaf2')):
            sphere(0.5 + du, 0.5 + dv, z, r, M[m], squash=1.05)
    elif i == 1:  # conifer
        cyl(0.5, 0.5, 0.03, 0, 6, M['trunk'], verts=8)
        for k, (z0, r) in enumerate(((5, 0.2), (13, 0.16), (20, 0.11))):
            cyl(0.5, 0.5, r, z0, z0 + 13, M['leaf3'], verts=16, r2=0.0)
    elif i == 2:  # birch
        cyl(0.5, 0.5, 0.025, 0, 16, M['birch'], verts=8)
        sphere(0.5, 0.5, 22, 0.14, M['leaf2'], squash=1.4)
    elif i == 3:  # round shrub cluster
        for (du, dv, r) in ((0, 0, 0.13), (0.1, 0.06, 0.09), (-0.09, 0.07, 0.08)):
            sphere(0.5 + du, 0.5 + dv, r * 40, r, M[rnd.choice(['leaf1', 'leaf2'])], squash=0.9)
    elif i == 4:  # palm (desert)
        for k in range(8):
            cyl(0.5 + k * 0.006, 0.5, 0.022, k * 3.2, k * 3.2 + 3.4, M['trunk'], verts=8)
        for a in range(6):
            import math
            ang = a * math.pi / 3
            B.pipe((0.55, 0.5, 26), (0.55 + 0.2 * math.cos(ang), 0.5 + 0.2 * math.sin(ang), 21), 0.03, M['leaf1'])
    elif i == 5:  # saguaro-like cactus (desert)
        cyl(0.5, 0.5, 0.045, 0, 22, M['cactus'], verts=12)
        cyl(0.42, 0.5, 0.03, 8, 15, M['cactus'], verts=10)
        cyl(0.58, 0.5, 0.03, 10, 18, M['cactus'], verts=10)
        B.pipe((0.5, 0.5, 8), (0.42, 0.5, 8), 0.03, M['cactus'])
        B.pipe((0.5, 0.5, 10), (0.58, 0.5, 10), 0.03, M['cactus'])
    else:  # dry scrub (desert)
        for (du, dv, r) in ((0, 0, 0.1), (0.08, 0.05, 0.07), (-0.07, 0.04, 0.06)):
            sphere(0.5 + du, 0.5 + dv, r * 30, r, M['leaf_dry'], squash=0.7)


def rock_kind(i, M):
    m = M['rock' if i == 0 else 'rock_d']
    sphere(0.48, 0.5, 2.5, 0.16, m, squash=0.6)
    sphere(0.6, 0.58, 1.5, 0.1, m, squash=0.7)


KINDS = {}
for i in range(len(HOUSES)):
    KINDS[f'house{i}'] = (lambda M, i=i: house(i, M), 48)
for i in range(3):
    KINDS[f'shop{i}'] = (lambda M, i=i: shop(i, M), 48)
for i in range(4):
    KINDS[f'block{i}'] = (lambda M, i=i: block(i, M), 90)
for i in range(4):
    KINDS[f'tower{i}'] = (lambda M, i=i: tower(i, M), 260)
for i, name in enumerate(['tree0', 'tree1', 'tree2', 'tree3', 'palm', 'cactus', 'scrub']):
    KINDS[name] = (lambda M, i=i: tree_kind(i, M), 60)
KINDS['rock0'] = (lambda M: rock_kind(0, M), 30)
KINDS['rock1'] = (lambda M: rock_kind(1, M), 30)


def main():
    os.makedirs(OUT, exist_ok=True)
    done = {}
    for name, (fn, head) in KINDS.items():
        if ONLY and name not in ONLY:
            continue
        sc = B.reset()
        sc.cycles.samples = int(os.environ.get('PLT_SAMPLES', '48'))
        M = mats()
        B.HEADROOM = head
        B.camera_and_lights(sc, 1, 1)
        fn(M)
        B.render(sc, os.path.join(OUT, f'{name}.png'))
        done[name] = {'head': head}
        print(f'[plt] scenery {name}', flush=True)
    path = os.path.join(OUT, 'manifest.json')
    old = json.load(open(path)) if (ONLY and os.path.exists(path)) else {'scale': B.SCALE, 'kinds': {}}
    old['kinds'].update(done)
    json.dump(old, open(path, 'w'), indent=2)


main()
