# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Cover art: an aerial golden-hour view of a powered-land city built from the game's own building
# models (art/blender/render_buildings.py) plus a downtown of glass towers. Rendered with a
# perspective camera; scripts/make-covers.py tints it and lays out the CD and game covers.
# Usage: blender -b -P art/blender/render_cover.py -- <out.png> [size] [samples]
import importlib.util
import math
import os
import random
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/cover-city.png'
SIZE = int(argv[1]) if len(argv) > 1 else 2400
SAMPLES = int(argv[2]) if len(argv) > 2 else 48

os.environ['PLT_IMPORT'] = '1'
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('plt_buildings', os.path.join(here, 'render_buildings.py'))
B = importlib.util.module_from_spec(spec)
saved = sys.argv
sys.argv = [saved[0]]  # keep render_buildings from reading our arguments
spec.loader.exec_module(B)
sys.argv = saved

random.seed(143)
ZU = B.Z_PX  # px per unit of height


def place(fn, u, v, w, h):
    B.OFF[0], B.OFF[1] = u, v
    fn(w, h, M)
    B.OFF[0], B.OFF[1] = 0.0, 0.0


def tower(u, v, w, h, floors, style):
    """A glass office tower with floor bands, an optional setback and rooftop plant."""
    fh = 0.42
    H = floors * fh
    body = {'a': M['darkglass'], 'b': M['glass'], 'c': M['cladding']}[style]
    band = M['white'] if style != 'c' else M['darkglass']
    B.box(u, v, u + w, v + h, 0, H * ZU, body, bevel=0.01)
    for k in range(1, floors):
        z = k * fh * ZU
        B.box(u - 0.02, v - 0.02, u + w + 0.02, v + h + 0.02, z, z + 0.06 * ZU, band, bevel=0.0)
    top = H
    if floors > 14:
        su, sv = u + w * 0.15, v + h * 0.15
        sw, sh = w * 0.7, h * 0.7
        extra = floors * 0.35 * fh
        B.box(su, sv, su + sw, sv + sh, H * ZU, (H + extra) * ZU, body, bevel=0.01)
        top = H + extra
        if floors > 22:
            B.cyl(u + w / 2, v + h / 2, 0.04, top * ZU, (top + 2.2) * ZU, M['steel'], verts=8)
    B.box(u + w * 0.3, v + h * 0.3, u + w * 0.7, v + h * 0.6, top * ZU, (top + 0.35) * ZU, M['roof'])


def parcel_ground(i, j, m):
    u0, v0 = 1 + 8 * i, 1 + 8 * j
    B.box(u0, v0, u0 + 7, v0 + 7, -0.04 * ZU, 0.0, m, bevel=0.0)


def build_city():
    N = 4
    span = 8 * N + 1
    # roads (asphalt base) with lane paint
    B.box(-6, -6, span + 6, span + 6, -0.06 * ZU, -0.05 * ZU, M['asphalt'], bevel=0.0)
    for k in range(N + 1):
        c = 8 * k + 0.5
        B.box(c - 0.03, -6, c + 0.03, span + 6, -0.049 * ZU, -0.045 * ZU, M['yellow'], bevel=0.0)
        B.box(-6, c - 0.03, span + 6, c + 0.03, -0.049 * ZU, -0.045 * ZU, M['yellow'], bevel=0.0)
    downtown = {(1, 1), (2, 1), (1, 2), (2, 2)}
    for i in range(N):
        for j in range(N):
            parcel_ground(i, j, M['concrete'] if (i, j) in downtown else M['grass'])
    # downtown towers
    for (i, j) in downtown:
        u0, v0 = 1 + 8 * i, 1 + 8 * j
        for a in range(3):
            for b in range(3):
                if random.random() < 0.12:
                    continue
                w = random.choice([1.4, 1.7, 2.0])
                h = random.choice([1.4, 1.7, 2.0])
                core = 1.0 - (abs(i + a / 3 - 2) + abs(j + b / 3 - 2)) / 3.2
                floors = int(6 + max(0.0, core) * 26 + random.random() * 8)
                tower(u0 + 0.2 + a * 2.3, v0 + 0.2 + b * 2.3, w, h, floors, random.choice('aabc'))
    # industry and energy around downtown
    M_ = B.MODELS
    layout = {
        (0, 0): [('nuclear', 0, 0), ('cool_dry', 4.5, 0), ('substation', 4.5, 3)],
        (1, 0): [('hall_gpu', 0, 0), ('hall_liquid', 3.5, 0), ('cool_evap', 0, 4), ('cool_dry', 3, 4)],
        (2, 0): [('hall_air', 0, 0), ('hall_air', 0, 3), ('rackplant', 3.5, 3.5)],
        (3, 0): [('wind', 0, 0), ('wind', 3.5, 3.5)],
        (0, 1): [('solar', 0, 0), ('solar', 3.5, 0), ('battery', 0, 4), ('battery', 3, 4)],
        (3, 1): [('fab', 0, 0), ('quantumlab', 4, 3.5)],
        (0, 2): [('steelmill', 0, 0), ('gaswell', 4.5, 4.5)],
        (3, 2): [('solar', 0, 0), ('solar', 3.5, 3.5), ('smr', 0, 4.5)],
        (0, 3): [('gascc', 0, 0), ('gaspeaker', 3.5, 0), ('substation', 0, 4)],
        (1, 3): [('batteryplant', 0, 0), ('cryoworks', 3.5, 3.5)],
        (2, 3): [('wind', 0, 0), ('wind', 3.5, 3.5)],
        (3, 3): [('mine', 0, 0), ('rdlab', 4.5, 4.5)],
    }
    for (i, j), items in layout.items():
        u0, v0 = 1 + 8 * i, 1 + 8 * j
        for (t, du, dv) in items:
            b = B.BUILDINGS[t]
            place(M_[t], u0 + du, v0 + dv, b['w'], b['h'])
    # street trees
    for k in range(N + 1):
        for s in range(0, span, 2):
            if random.random() < 0.6:
                B.tree(8 * k + 0.5 + random.choice([-0.62, 0.62]), s + 0.5, 0.8 + random.random() * 0.4, M)
    # countryside beyond the grid
    B.box(-40, -40, span + 40, span + 40, -0.08 * ZU, -0.07 * ZU, M['grass'], bevel=0.0)


def camera_and_light(sc):
    sc.render.resolution_x = SIZE
    sc.render.resolution_y = SIZE
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = 46
    cam_data.clip_end = 600
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    rx, rz = math.radians(44), math.radians(36)
    cam.rotation_euler = (rx, 0, rz)
    fwd = (-math.sin(rz) * math.sin(rx), math.cos(rz) * math.sin(rx), -math.cos(rx))
    target = (16.5, -16.5, 2.0)
    d = 52.0
    cam.location = tuple(target[k] - fwd[k] * d for k in range(3))
    sc.camera = cam
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 4.2
    sun_data.angle = math.radians(1.5)
    sun_data.color = (1.0, 0.86, 0.66)
    sun = bpy.data.objects.new('sun', sun_data)
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(66), 0, math.radians(-38))  # low golden-hour sun, long shadows


B.reset()
sc = bpy.context.scene
sc.cycles.samples = SAMPLES
sc.cycles.filter_width = 1.4
sc.render.film_transparent = False
sc.render.image_settings.color_mode = 'RGB'
sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.62, 0.45, 1)
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.55
M = B.materials()
build_city()
camera_and_light(sc)
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('[plt] cover city rendered', OUT, flush=True)
