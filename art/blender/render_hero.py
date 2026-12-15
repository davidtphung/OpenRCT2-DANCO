# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# The "money shot" for covers and the landing page: a miniature planet-island city. A cluster of
# towers on a curved grass cap over the ocean, ringed by a highway, the game's own energy and
# data-centre buildings, bridges out to sea, helicopters and a blimp. Original models throughout.
# The sky is left transparent; scripts/make-covers.py paints sky and clouds behind it.
# Usage: blender -b -P art/blender/render_hero.py -- <out.png> [size] [samples]
import importlib.util
import math
import os
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/hero.png'
SIZE = int(argv[1]) if len(argv) > 1 else 2400
SAMPLES = int(argv[2]) if len(argv) > 2 else 64

os.environ['PLT_IMPORT'] = '1'
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('plt_buildings', os.path.join(here, 'render_buildings.py'))
B = importlib.util.module_from_spec(spec)
_saved = sys.argv
sys.argv = [_saved[0]]
spec.loader.exec_module(B)
sys.argv = _saved

random.seed(2026)
R = 60.0                     # planet radius
CENTER = Vector((0, 0, -R))
ZU = B.Z_PX


def srgb(h):
    return B.srgb(h)


# ---------------------------------------------------------------- placement on the sphere

def collect(build):
    """Run a builder at the origin and return the objects it made."""
    before = set(bpy.data.objects)
    build()
    return [o for o in bpy.data.objects if o not in before]


def put(objs, x, y, rotz=0.0, lift=0.0):
    """Parent objects to an empty and stand it on the planet surface above (x, y)."""
    e = bpy.data.objects.new('grp', None)
    bpy.context.scene.collection.objects.link(e)
    for o in objs:
        if o.parent is None:
            o.parent = e
    n = Vector((x, y, R)).normalized()
    e.location = CENTER + n * (R + lift)
    q = Vector((0, 0, 1)).rotation_difference(n)
    e.rotation_euler = (q.to_matrix().to_4x4() @ Matrix.Rotation(rotz, 4, 'Z')).to_euler()
    return e


def model(type_id, x, y, rotz=0.0):
    b = B.BUILDINGS[type_id]
    w, h = b['w'], b['h']

    def build():
        B.OFF[0], B.OFF[1] = -w / 2, -h / 2
        B.MODELS[type_id](w, h, M)
        B.OFF[0], B.OFF[1] = 0.0, 0.0
    e = put(collect(build), x, y, rotz)
    e.scale = (1.8, 1.8, 1.8)
    return e


# ---------------------------------------------------------------- materials

def facade(name, wall, glass, lit, density=3.2, lit_bias=-0.55):
    """Window-grid facade: a brick texture projected on the walls, with some windows lit."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.25
    bsdf.inputs['Metallic'].default_value = 0.2
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs['Vector'])
    nsep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Normal'], nsep.inputs['Vector'])
    absn = nt.nodes.new('ShaderNodeMath')
    absn.operation = 'ABSOLUTE'
    nt.links.new(nsep.outputs['X'], absn.inputs[0])
    step = nt.nodes.new('ShaderNodeMath')
    step.operation = 'GREATER_THAN'
    step.inputs[1].default_value = 0.5
    nt.links.new(absn.outputs[0], step.inputs[0])
    mixu = nt.nodes.new('ShaderNodeMix')
    mixu.data_type = 'FLOAT'
    nt.links.new(step.outputs[0], mixu.inputs['Factor'])
    nt.links.new(sep.outputs['X'], mixu.inputs['A'])
    nt.links.new(sep.outputs['Y'], mixu.inputs['B'])
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(mixu.outputs['Result'], comb.inputs['X'])
    nt.links.new(sep.outputs['Z'], comb.inputs['Y'])
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.offset = 0.0
    brick.inputs['Scale'].default_value = density
    brick.inputs['Mortar Size'].default_value = 0.035
    brick.inputs['Bias'].default_value = lit_bias
    brick.inputs['Brick Width'].default_value = 0.42
    brick.inputs['Row Height'].default_value = 0.32
    brick.inputs['Color1'].default_value = (*srgb(glass), 1)
    brick.inputs['Color2'].default_value = (*srgb(lit), 1)
    brick.inputs['Mortar'].default_value = (*srgb(wall), 1)
    nt.links.new(comb.outputs['Vector'], brick.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    # lit windows glow a little
    hsv = nt.nodes.new('ShaderNodeSeparateColor')
    hsv.mode = 'HSV'
    nt.links.new(brick.outputs['Color'], hsv.inputs['Color'])
    gt = nt.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.72
    nt.links.new(hsv.outputs['Blue'], gt.inputs[0])
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 1.2
    nt.links.new(gt.outputs[0], mul.inputs[0])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Emission Color'])
    nt.links.new(mul.outputs[0], bsdf.inputs['Emission Strength'])
    return m


def plain(name, hexc, rough=0.5, metal=0.0, emit=None, strength=0.0):
    return B.mat(name, srgb(hexc), rough, metal, emit=srgb(emit) if emit else None, emit_strength=strength)


# ---------------------------------------------------------------- primitives in local space

def cube(loc, size, material, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    o.data.materials.append(material)
    return o


def cylinder(loc, r, depth, material, verts=32, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, vertices=verts, rotation=rot)
    o = bpy.context.active_object
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def ellipsoid(loc, scale, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=loc, rotation=rot, segments=32, ring_count=16)
    o = bpy.context.active_object
    o.scale = scale
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


# ---------------------------------------------------------------- towers

def tower_box(w, d, h, fac, crown):
    objs = collect(lambda: (cube((0, 0, h / 2), (w, d, h), fac), cube((0, 0, h + 0.08), (w * 1.02, d * 1.02, 0.16), crown)))
    return objs


def tower_setback(w, d, h, fac, crown):
    def b():
        z = 0
        for k, f in enumerate((0.55, 0.25, 0.12, 0.08)):
            s = 1 - 0.18 * k
            hh = h * f
            cube((0, 0, z + hh / 2), (w * s, d * s, hh), fac)
            cube((0, 0, z + hh + 0.06), (w * s * 1.03, d * s * 1.03, 0.12), crown)
            z += hh
        cylinder((0, 0, z + 1.0), 0.05, 2.0, MAT['steel'], verts=8)
    return collect(b)


def tower_round(r, h, fac, crown):
    def b():
        cylinder((0, 0, h / 2), r, h, fac, verts=48)
        for k in range(1, int(h / 1.6)):
            cylinder((0, 0, k * 1.6), r * 1.025, 0.08, crown, verts=48)
        cylinder((0, 0, h + 0.15), r * 0.7, 0.3, crown, verts=48)
    return collect(b)


def tower_helipad(w, d, h, fac, crown):
    def b():
        cube((0, 0, h / 2), (w, d, h), fac)
        cylinder((0, 0, h + 0.06), min(w, d) * 0.42, 0.12, MAT['white'], verts=48)
        cube((0, 0, h + 0.13), (0.06, min(w, d) * 0.4, 0.02), MAT['ikb'])
        cube((-0.16, 0, h + 0.13), (0.06, min(w, d) * 0.4, 0.02), MAT['ikb'])
        cube((-0.08, 0, h + 0.13), (0.22, 0.06, 0.02), MAT['ikb'])
    return collect(b)


def under_construction(w, d, h, built):
    """Part-finished tower: finished floors below, steel frame above, and a tower crane."""
    def b():
        cube((0, 0, built / 2), (w, d, built), MAT['fac_stone'])
        for k in range(int((h - built) / 0.45)):
            z = built + k * 0.45
            cube((0, 0, z), (w, d, 0.05), MAT['steel'])
        for sx in (-1, 1):
            for sy in (-1, 1):
                cube((sx * w / 2, sy * d / 2, (built + h) / 2), (0.08, 0.08, h - built), MAT['rust'])
        # tower crane
        mast_h = h + 4.0
        for sx in (-1, 1):
            for sy in (-1, 1):
                cube((w / 2 + 0.5 + sx * 0.18, sy * 0.18, mast_h / 2), (0.05, 0.05, mast_h), MAT['crane'])
        for k in range(int(mast_h / 0.5)):
            cube((w / 2 + 0.5, 0, k * 0.5), (0.4, 0.4, 0.03), MAT['crane'])
        cube((w / 2 + 0.5 - 2.5, 0, mast_h), (9.0, 0.3, 0.3), MAT['crane'])
        cube((w / 2 + 0.5 + 2.4, 0, mast_h - 0.35), (1.0, 0.6, 0.6), MAT['concrete'])
        cube((w / 2 + 0.5, 0, mast_h + 0.6), (0.5, 0.5, 1.0), MAT['crane'])
        cylinder((w / 2 + 0.5 - 6.5, 0, mast_h - 1.6), 0.01, 3.2, MAT['steel'], verts=6)
        cube((w / 2 + 0.5 - 6.5, 0, mast_h - 3.3), (0.9, 0.6, 0.25), MAT['steel'])
    return collect(b)


# ---------------------------------------------------------------- vehicles and landmarks

def helicopter(body):
    def b():
        ellipsoid((0, 0, 0), (0.9, 0.42, 0.4), body)
        ellipsoid((0.45, 0, 0.06), (0.35, 0.3, 0.26), MAT['darkglass'])
        cube((-1.3, 0, 0.1), (1.6, 0.1, 0.12), body)
        cube((-2.05, 0, 0.35), (0.2, 0.06, 0.55), body)
        cylinder((0, 0, 0.45), 0.04, 0.2, MAT['steel'], verts=8)
        for a in (0, 90):
            cube((0, 0, 0.56), (3.2, 0.1, 0.02), MAT['darksteel'], rot=(0, 0, math.radians(a + 20)))
        for sy in (-1, 1):
            cube((0, sy * 0.36, -0.45), (1.3, 0.05, 0.05), MAT['steel'])
    return collect(b)


def blimp():
    def b():
        ellipsoid((0, 0, 0), (3.2, 1.0, 1.0), MAT['ikb'])
        cube((0, 0, -1.0), (1.2, 0.35, 0.3), MAT['white'], bevel=0.05)
        for a in (0, 90, 180, 270):
            cube((-2.9, 0, 0), (0.8, 0.05, 1.4), MAT['white'], rot=(math.radians(a), 0, 0))
        # gold bolt badge
        for side in (-1, 1):
            ellipsoid((0.6, side * 0.92, 0.05), (0.42, 0.12, 0.42), MAT['white'])
            cube((0.6, side * 1.02, 0.05), (0.12, 0.05, 0.55), MAT['gold'], rot=(0, math.radians(25), 0))
    return collect(b)


def bridge(length):
    def b():
        cube((0, 0, 0.6), (length, 1.0, 0.18), MAT['concrete'])
        for sx in (-length * 0.3, length * 0.3):
            for sy in (-0.45, 0.45):
                cube((sx, sy, 2.2), (0.18, 0.12, 4.4), MAT['bridge'])
            cube((sx, 0, 4.2), (0.18, 1.0, 0.18), MAT['bridge'])
        # main cables as gentle arcs of short segments
        for sy in (-0.45, 0.45):
            pts = []
            for k in range(25):
                t = k / 24
                x = -length / 2 + t * length
                xs = (x - (-length * 0.3)) / (length * 0.6)
                z = 4.3 - 3.4 * (1 - (2 * xs - 1) ** 2) if 0 <= xs <= 1 else 4.3 - (abs(x) - length * 0.3) / (length * 0.2) * 3.6
                pts.append((x, sy, max(0.7, z)))
            for p, q in zip(pts, pts[1:]):
                v = Vector(q) - Vector(p)
                mid = (Vector(p) + Vector(q)) / 2
                c = cylinder(mid, 0.03, v.length, MAT['bridge'], verts=6)
                c.rotation_euler = Vector((0, 0, 1)).rotation_difference(v).to_euler()
        for k in range(-int(length / 2), int(length / 2)):
            for sy in (-0.45, 0.45):
                cube((k + 0.3, sy * 0.85, 0.66), (0.35, 0.25, 0.14), random.choice(CARS))
    return collect(b)


# ---------------------------------------------------------------- the planet and city

def planet():
    bpy.ops.mesh.primitive_uv_sphere_add(radius=R, location=tuple(CENTER), segments=192, ring_count=96)
    ocean = bpy.context.active_object
    ocean.data.materials.append(MAT['ocean'])
    bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(radius=R + 0.06, location=tuple(CENTER), segments=192, ring_count=96)
    land = bpy.context.active_object
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v in land.data.vertices:
        p = v.co
        # an irregular island cap: radius varies with angle
        ang = math.atan2(p.y, p.x)
        cap = 31 + 4 * math.sin(3 * ang) + 3 * math.cos(5 * ang + 1)
        v.select = math.hypot(p.x, p.y) > cap or p.z < 0
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.delete(type='VERT')
    bpy.ops.object.mode_set(mode='OBJECT')
    land.data.materials.append(MAT['land'])
    bpy.ops.object.shade_smooth()


def city():
    # downtown cluster
    styles = [
        ('box', 'fac_glass'), ('setback', 'fac_stone'), ('round', 'fac_peach'), ('box', 'fac_dark'),
        ('helipad', 'fac_dark'), ('box', 'fac_white'), ('setback', 'fac_white'), ('box', 'fac_blue'),
        ('round', 'fac_glass'), ('box', 'fac_stone'), ('setback', 'fac_peach'), ('box', 'fac_glass'),
        ('box', 'fac_white'), ('helipad', 'fac_blue'),
    ]
    spots = [(0, 0), (3.6, 0.6), (-3.4, 0.9), (0.8, 3.7), (-0.6, -3.6), (3.4, -3.0), (-3.6, -2.8), (-3.0, 3.8),
             (3.0, 4.0), (6.6, 0.5), (-6.4, 0.2), (0.4, 6.8), (0.3, -6.6), (6.0, -4.6)]
    for k, ((kind, fac), (x, y)) in enumerate(zip(styles, spots)):
        core = 1 - min(1.0, math.hypot(x, y) / 8.5)
        h = 8 + core * 19 + random.random() * 4
        w = random.choice([2.2, 2.5, 2.8])
        d = random.choice([2.2, 2.5, 2.8])
        crown = MAT['crown']
        if kind == 'box':
            objs = tower_box(w, d, h, MAT[fac], crown)
        elif kind == 'setback':
            objs = tower_setback(w, d, h, MAT[fac], crown)
        elif kind == 'round':
            objs = tower_round(w * 0.55, h, MAT[fac], crown)
        else:
            objs = tower_helipad(w, d, h * 0.85, MAT[fac], crown)
        put(objs, x, y, rotz=math.radians(random.choice([0, 8, -6])))
    put(under_construction(2.6, 2.6, 15.0, 8.0), -6.0, 5.2, rotz=math.radians(35))
    # low-rise blocks around downtown
    for k in range(90):
        a = random.random() * 2 * math.pi
        r = 9 + random.random() * 4.5
        x, y = r * math.cos(a), r * math.sin(a)
        h = 0.8 + random.random() * 2.2
        put(collect(lambda h=h: cube((0, 0, h / 2), (1.3, 1.3, h), MAT[random.choice(['fac_stone', 'fac_white', 'fac_peach', 'fac_brick'])])), x, y, rotz=a)
    # ring highway with traffic
    for k in range(96):
        a = k / 96 * 2 * math.pi
        x, y = 14.2 * math.cos(a), 14.2 * math.sin(a)
        put(collect(lambda: cube((0, 0, 0.05), (1.3, 1.5, 0.1), MAT['asphalt'])), x, y, rotz=a)
        if random.random() < 0.7:
            put(collect(lambda: cube((0, random.choice([-0.4, 0.4]), 0.2), (0.24, 0.42, 0.18), random.choice(CARS), bevel=0.03)), x, y, rotz=a)
    # radial avenues
    for a0 in (0.3, 1.9, 3.5, 5.1):
        for k in range(10):
            r = 14.8 + k * 1.4
            put(collect(lambda: cube((0, 0, 0.05), (1.4, 1.0, 0.1), MAT['asphalt'])), r * math.cos(a0), r * math.sin(a0), rotz=a0)
    # the energy ring: the game's own buildings
    ring = [('nuclear', 0.6), ('hall_gpu', 1.2), ('hall_liquid', 1.6), ('wind', 2.2), ('solar', 2.6), ('substation', 3.0),
            ('fab', 3.4), ('gascc', 4.0), ('wind', 4.4), ('solar', 4.8), ('hall_air', 5.3), ('battery', 5.7), ('wind', 6.05)]
    for (t, a) in ring:
        r = 19 + random.random() * 2.5
        model(t, r * math.cos(a), r * math.sin(a), rotz=a + math.pi / 4)
    for k in range(260):
        a = random.random() * 2 * math.pi
        r = 16 + random.random() * 14
        put(collect(lambda: B.tree(0, 0, 1.2 + random.random() * 0.8, M)), r * math.cos(a), r * math.sin(a))
    # bridges out to sea
    for a in (0.56, 3.70):
        put(bridge(24), 34 * math.cos(a), 34 * math.sin(a), rotz=a, lift=-0.2)
    # sky traffic
    h1 = bpy.data.objects.new('heli1', None)
    bpy.context.scene.collection.objects.link(h1)
    for o in helicopter(MAT['heli_white']):
        o.parent = h1
    h1.location = (-7, 3, 25)
    h1.rotation_euler = (math.radians(8), math.radians(-6), math.radians(32 + 180))
    h1.scale = (1.5, 1.5, 1.5)
    h2 = bpy.data.objects.new('heli2', None)
    bpy.context.scene.collection.objects.link(h2)
    for o in helicopter(MAT['gold']):
        o.parent = h2
    h2.location = (9, -6, 20)
    h2.rotation_euler = (math.radians(-6), math.radians(4), math.radians(32))
    h2.scale = (1.3, 1.3, 1.3)
    bl = bpy.data.objects.new('blimp', None)
    bpy.context.scene.collection.objects.link(bl)
    for o in blimp():
        o.parent = bl
    bl.location = (8, 7, 27)
    bl.rotation_euler = (0, math.radians(-4), math.radians(32 + 180))
    bl.scale = (1.4, 1.4, 1.4)


def camera_and_light(sc):
    sc.render.resolution_x = SIZE
    sc.render.resolution_y = SIZE
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = 19
    cam_data.clip_end = 1000
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    rx, rz = math.radians(60), math.radians(32)
    cam.rotation_euler = (rx, 0, rz)
    fwd = Vector((-math.sin(rz) * math.sin(rx), math.cos(rz) * math.sin(rx), -math.cos(rx)))
    target = Vector((0, 0, 8.5))
    cam.location = target - fwd * 31
    sc.camera = cam
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 4.6
    sun_data.angle = math.radians(2)
    sun_data.color = (1.0, 0.95, 0.86)
    sun = bpy.data.objects.new('sun', sun_data)
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(42), 0, math.radians(-25))


B.reset()
sc = bpy.context.scene
sc.cycles.samples = SAMPLES
sc.cycles.filter_width = 1.3
sc.render.film_transparent = True
sc.view_settings.look = 'AgX - Punchy'
sc.view_settings.exposure = -0.1
world = sc.world
nt = world.node_tree
sky = nt.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(40)
sky.sun_rotation = math.radians(150)
nt.links.new(sky.outputs['Color'], nt.nodes['Background'].inputs['Color'])
nt.nodes['Background'].inputs['Strength'].default_value = 0.35

M = B.materials()
MAT = dict(M)
MAT.update({
    'ocean': plain('ocean', '#0b4f9c', 0.18, 0.0),
    'land': B.mat('land', srgb('#3c8a2e'), 0.9, noise=0.75),
    'asphalt': plain('road', '#3d4249', 0.8),
    'crown': plain('crown', '#d7dde3', 0.4, 0.3),
    'ikb': plain('ikb', '#002fa7', 0.3),
    'gold': plain('goldpaint', '#f2a400', 0.3, 0.4, emit='#ff9d00', strength=0.15),
    'crane': plain('crane', '#f5c400', 0.45, 0.2),
    'bridge': plain('bridge', '#c43b2a', 0.5, 0.3),
    'heli_white': plain('heliwhite', '#f2f4f6', 0.3, 0.1),
    'fac_glass': facade('fac_glass', '#9fb6cc', '#1f4a80', '#ffd38a', 3.4, -0.6),
    'fac_dark': facade('fac_dark', '#2a2f36', '#141b26', '#ffc46b', 3.8, -0.45),
    'fac_stone': facade('fac_stone', '#d9d1c2', '#4a5866', '#ffd38a', 3.0, -0.7),
    'fac_white': facade('fac_white', '#e8e4da', '#3f5a78', '#ffe0a8', 3.2, -0.7),
    'fac_peach': facade('fac_peach', '#d99a7c', '#4a3a48', '#ffd38a', 3.0, -0.65),
    'fac_blue': facade('fac_blue', '#1d3f8f', '#0d1f4a', '#9fd0ff', 3.6, -0.5),
    'fac_brick': facade('fac_brick', '#9a5a44', '#3a3a44', '#ffd38a', 2.6, -0.7),
})
CARS = [plain(f'car{i}', c, 0.3, 0.4) for i, c in enumerate(['#d23b3b', '#f2f2f2', '#2f6fd6', '#f2c230', '#222222', '#3aa05a'])]
planet()
city()
camera_and_light(sc)
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('[plt] hero rendered', OUT, flush=True)
