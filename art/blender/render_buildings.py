# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Powered Land Tycoon: renders every building as an isometric sprite with Blender (Cycles).
#
#   blender -b -P art/blender/render_buildings.py -- public/sprites [type ...]
#
# The camera reproduces the game's 2:1 projection exactly, so a sprite drops into the same
# place as the procedural one it replaces: one map tile is 64 x 32 px and the footprint's back
# corner sits at (h * 32, 132) px in a sprite that is (w + h) * 32 wide and (w + h) * 16 + 132
# tall. Sprites are rendered at 2x. Each building also gets a "_mask" image marking its company
# trim, which the game tints with the owner's colour (the classic recolouring trick).
#
# All models, materials and lighting here are original.

import bpy, json, math, os, sys

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else 'public/sprites'
ONLY = set(ARGS[1:])
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BUILDINGS = {b['id']: b for b in json.load(open(os.path.join(ROOT, 'data', 'buildings.json')))['buildings']}

HEADROOM = 132          # px above the footprint, as in src/render/sprites.ts
PX_PER_UNIT = 32 / math.cos(math.radians(45))   # 45.25 px per Blender unit on screen
Z_PX = PX_PER_UNIT * math.sin(math.radians(60)) # 39.19 px of screen per unit of height
SCALE = 2
SAMPLES = int(os.environ.get('PLT_SAMPLES', '64'))

# Camera basis for rotation (60, 0, 45) degrees.
R = (math.cos(math.radians(45)), math.sin(math.radians(45)), 0.0)
U = (-math.sin(math.radians(45)) * 0.5, math.cos(math.radians(45)) * 0.5, math.sin(math.radians(60)))
D = (-math.sin(math.radians(45)) * math.sin(math.radians(60)), math.cos(math.radians(45)) * math.sin(math.radians(60)), -0.5)


# Placement offset in tiles, used when several models share one scene (art/blender/render_cover.py).
OFF = [0.0, 0.0]


def W(u, v, zpx=0.0):
    """Game tile coordinates (u right-down, v left-down) and height in px -> Blender world."""
    return (u + OFF[0], -(v + OFF[1]), zpx / Z_PX)


# ---------------------------------------------------------------- materials

MATS = {}


def mat(name, color, rough=0.6, metal=0.0, noise=0.0, emit=None, emit_strength=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = (*emit, 1)
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    if noise > 0:
        # Subtle weathering: noise texture modulates the base colour.
        tex = nt.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 18.0
        tex.inputs['Detail'].default_value = 6.0
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['Factor'].default_value = noise
        mix.inputs['A'].default_value = (*color, 1)
        mix.inputs['B'].default_value = (color[0] * 0.72, color[1] * 0.72, color[2] * 0.72, 1)
        nt.links.new(tex.outputs['Fac'], mix.inputs['Factor'])
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        mix.inputs['Factor'].default_value = noise
    MATS[name] = m
    return m


def srgb(hex_):
    h = hex_.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def materials():
    return {
        'concrete': mat('concrete', srgb('#b9b4a8'), 0.85, noise=0.35),
        'gravel': mat('gravel', srgb('#9d978a'), 0.95, noise=0.5),
        'asphalt': mat('asphalt', srgb('#6e7178'), 0.9, noise=0.3),
        'steel': mat('steel', srgb('#9aa6b2'), 0.35, 0.85),
        'darksteel': mat('darksteel', srgb('#4a525c'), 0.4, 0.8),
        'white': mat('white', srgb('#eef0f2'), 0.45, noise=0.08),
        'cladding': mat('cladding', srgb('#d9dee3'), 0.5, 0.2, noise=0.1),
        'glass': mat('glass', srgb('#5d8fae'), 0.08, 0.3),
        'darkglass': mat('darkglass', srgb('#24303c'), 0.1, 0.4),
        'roof': mat('roof', srgb('#5e6770'), 0.7, 0.3, noise=0.2),
        'brick': mat('brick', srgb('#9a5a44'), 0.9, noise=0.4),
        'rust': mat('rust', srgb('#b5651d'), 0.7, 0.4, noise=0.3),
        'panel': mat('panel', srgb('#1d3e66'), 0.15, 0.5),
        'grass': mat('grass', srgb('#7fae6c'), 0.95, noise=0.4),
        'water': mat('water', srgb('#3f86c9'), 0.05, 0.1),
        'coal': mat('coalpile', srgb('#262626'), 0.95, noise=0.5),
        'dirt': mat('dirt', srgb('#8d7a5e'), 0.95, noise=0.5),
        'sand': mat('sand', srgb('#b59f7a'), 0.95, noise=0.4),
        'tree': mat('tree', srgb('#3c7d4a'), 0.8, noise=0.4),
        'trunk': mat('trunk', srgb('#6b4a2c'), 0.9),
        'redstripe': mat('redstripe', srgb('#c0392b'), 0.5),
        'yellow': mat('yellow', srgb('#e2b021'), 0.5, 0.3),
        'cyan': mat('cyanlight', srgb('#5ee6e6'), 0.3, emit=srgb('#5ee6e6'), emit_strength=4.0),
        'green': mat('greenaccent', srgb('#009e73'), 0.5),
        'blueaccent': mat('blueaccent', srgb('#2f7fbf'), 0.4, 0.3),
        'gpu': mat('gpuwall', srgb('#2b323c'), 0.35, 0.5),
        'gold': mat('goldaccent', srgb('#f0c040'), 0.3, 0.6, emit=srgb('#f0c040'), emit_strength=0.6),
        # Company trim: rendered light grey, then recoloured per owner in the game from the mask.
        'trim': mat('TRIM', (0.82, 0.82, 0.82), 0.45),
    }


# ---------------------------------------------------------------- primitives

def _obj(name, mesh, material):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    return o


def box(u0, v0, u1, v1, z0, z1, m, bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    x0, y0, zz0 = W(u0, v1, z0)
    x1, y1, zz1 = W(u1, v0, z1)
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (zz0 + zz1) / 2)
    o.scale = (abs(x1 - x0), abs(y1 - y0), max(0.002, abs(zz1 - zz0)))
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 2
    o.data.materials.append(m)
    return o


def cyl(u, v, r, z0, z1, m, verts=32, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r if r2 is None else r2, depth=max(0.002, (z1 - z0) / Z_PX))
    o = bpy.context.active_object
    x, y, _ = W(u, v)
    o.location = (x, y, (z0 + z1) / 2 / Z_PX)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    return o


def sphere(u, v, z, r, m, squash=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=32, ring_count=16)
    o = bpy.context.active_object
    x, y, _ = W(u, v)
    o.location = (x, y, z / Z_PX)
    o.scale = (1, 1, squash)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    return o


def roof(u0, v0, u1, v1, z, rise, m):
    """Gabled roof, ridge along u."""
    vm = (v0 + v1) / 2
    pts = [W(u0, v0, z), W(u1, v0, z), W(u1, v1, z), W(u0, v1, z), W(u0, vm, z + rise), W(u1, vm, z + rise)]
    faces = [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5)]
    me = bpy.data.meshes.new('roof')
    me.from_pydata(pts, [], faces)
    return _obj('roof', me, m)


def slab(u0, v0, u1, v1, z0, z1, m):
    """A tilted plane from edge v0 (height z0) to edge v1 (height z1): solar panels."""
    pts = [W(u0, v0, z0), W(u1, v0, z0), W(u1, v1, z1), W(u0, v1, z1)]
    me = bpy.data.meshes.new('slab')
    me.from_pydata(pts, [], [(0, 1, 2, 3)])
    o = _obj('slab', me, m)
    s = o.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = 0.02
    return o


def pipe(a, b, r, m):
    (u0, v0, z0), (u1, v1, z1) = a, b
    p0 = W(u0, v0, z0)
    p1 = W(u1, v1, z1)
    d = [p1[i] - p0[i] for i in range(3)]
    length = math.sqrt(sum(x * x for x in d))
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=r, depth=length)
    o = bpy.context.active_object
    o.location = tuple((p0[i] + p1[i]) / 2 for i in range(3))
    o.rotation_mode = 'QUATERNION'
    from mathutils import Vector
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(d).normalized())
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    return o


def pad(w, h, m, inset=0.04):
    return box(inset, inset, w - inset, h - inset, 0, 1.2, m, bevel=0.01)


def windows(u0, u1, v, z0, z1, m, n):
    """Window strips along the front (v-facing) wall."""
    step = (u1 - u0) / n
    for i in range(n):
        box(u0 + step * i + step * 0.18, v - 0.012, u0 + step * (i + 1) - step * 0.18, v + 0.004, z0, z1, m, bevel=0)


def windows_side(v0, v1, u, z0, z1, m, n):
    step = (v1 - v0) / n
    for i in range(n):
        box(u - 0.004, v0 + step * i + step * 0.18, u + 0.012, v0 + step * (i + 1) - step * 0.18, z0, z1, m, bevel=0)


def shed(u0, v0, u1, v1, z, M, wall='cladding', roof_m='roof'):
    box(u0, v0, u1, v1, 0, z, M[wall])
    box(u0, v1 - 0.01, u1, v1 + 0.005, z - 6, z - 2, M['trim'], bevel=0)
    box(u1 - 0.005, v0, u1 + 0.01, v1, z - 6, z - 2, M['trim'], bevel=0)
    roof(u0 - 0.03, v0 - 0.03, u1 + 0.03, v1 + 0.03, z, 7, M[roof_m])


def trim_band(u0, v0, u1, v1, z, M, t=3):
    box(u0 - 0.006, v1 - 0.012, u1 + 0.006, v1 + 0.006, z, z + t, M['trim'], bevel=0)
    box(u1 - 0.012, v0 - 0.006, u1 + 0.006, v1 + 0.006, z, z + t, M['trim'], bevel=0)


def stack(u, v, z, M, r=0.1):
    cyl(u, v, r * 1.15, 0, z, M['white'], r2=r * 0.85)
    cyl(u, v, r * 0.95, z * 0.74, z * 0.82, M['redstripe'], r2=r * 0.92)
    cyl(u, v, r * 0.75, z - 0.5, z + 0.5, M['darksteel'])


def tree(u, v, s=1.0, M=None):
    cyl(u, v, 0.03 * s, 0, 9 * s, M['trunk'], verts=8)
    sphere(u, v, 16 * s, 0.16 * s, M['tree'], squash=1.1)


# ---------------------------------------------------------------- models (same layouts as the procedural painters)

def m_substation(w, h, M):
    pad(w, h, M['gravel'])
    box(0.25, 0.3, 0.85, 0.9, 1, 13, M['darksteel'])
    box(1.1, 0.3, 1.7, 0.9, 1, 13, M['darksteel'])
    for u in (0.35, 0.6, 1.25, 1.5):
        cyl(u, 0.6, 0.05, 13, 22, M['white'], verts=12)
    for u in (0.4, 1.0, 1.6):
        cyl(u, 1.35, 0.03, 1, 30, M['steel'], verts=8)
        box(u - 0.12, 1.3, u + 0.12, 1.4, 27, 29, M['steel'], bevel=0)
    pipe((0.4, 1.35, 28), (1.6, 1.35, 28), 0.012, M['darksteel'])
    box(0.3, 1.55, 0.7, 1.85, 1, 10, M['white'])
    trim_band(0.3, 1.55, 0.7, 1.85, 6, M, 2)


def m_rdlab(w, h, M):
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.8, 1.4, 1, 25, M['glass'])
    for z in (8, 16, 24):
        box(0.18, 0.18, 1.82, 1.42, z, z + 1.2, M['white'], bevel=0)
    trim_band(0.2, 0.2, 1.8, 1.4, 20, M)
    cyl(1.0, 0.8, 0.28, 25, 31, M['white'])
    sphere(1.0, 0.8, 33, 0.12, M['trim'], squash=0.6)
    box(0.3, 1.5, 0.9, 1.8, 1, 9, M['white'])


def m_park(w, h, M):
    box(0.03, 0.03, 0.97, 0.97, 0, 1.2, M['grass'], bevel=0.01)
    tree(0.35, 0.4, 1.0, M)
    tree(0.7, 0.3, 0.75, M)
    box(0.55, 0.65, 0.85, 0.72, 1, 4, M['rust'])
    box(0.1, 0.85, 0.9, 0.92, 0.8, 1.5, M['sand'], bevel=0)


def m_drycask(w, h, M):
    box(0.05, 0.05, 0.95, 0.95, 0, 2, M['concrete'])
    for u, v in ((0.3, 0.3), (0.7, 0.3), (0.3, 0.7), (0.7, 0.7)):
        cyl(u, v, 0.14, 2, 15, M['concrete'])
        cyl(u, v, 0.1, 15, 16, M['steel'])


def m_coal(w, h, M):
    pad(w, h, M['asphalt'])
    # Coal pile
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.55, radius2=0.08, depth=16 / Z_PX)
    o = bpy.context.active_object
    x, y, _ = W(0.7, 2.35)
    o.location = (x, y, 8 / Z_PX)
    o.scale = (1.0, 0.8, 1)
    o.data.materials.append(M['coal'])
    box(0.3, 0.3, 1.9, 1.5, 1, 47, M['cladding'])
    windows(0.35, 1.85, 1.5, 28, 36, M['darkglass'], 6)
    trim_band(0.3, 0.3, 1.9, 1.5, 38, M, 4)
    box(0.25, 0.25, 1.95, 1.55, 47, 49, M['darksteel'])
    box(2.0, 0.5, 2.7, 1.3, 1, 23, M['steel'])
    pipe((0.7, 2.3, 12), (1.1, 1.5, 36), 0.05, M['darksteel'])
    stack(2.35, 2.2, 96, M, 0.11)
    stack(1.75, 2.4, 78, M, 0.09)


def m_gascc(w, h, M):
    pad(w, h, M['gravel'])
    box(0.25, 0.3, 1.5, 1.1, 1, 25, M['cladding'])
    windows(0.3, 1.45, 1.1, 12, 18, M['darkglass'], 5)
    trim_band(0.25, 0.3, 1.5, 1.1, 19, M)
    box(1.7, 0.3, 2.7, 1.0, 1, 35, M['steel'])
    for z in (10, 20, 30):
        box(1.68, 0.28, 2.72, 1.02, z, z + 1, M['darksteel'], bevel=0)
    stack(2.2, 0.65, 66, M, 0.09)
    cyl(0.6, 1.55, 0.2, 1, 15, M['white'])
    cyl(1.2, 1.55, 0.2, 1, 15, M['white'])
    box(1.8, 1.3, 2.6, 1.8, 1, 11, M['darksteel'])
    pipe((0.6, 1.55, 12), (1.8, 1.55, 8), 0.035, M['steel'])


def m_gaspeaker(w, h, M):
    pad(w, h, M['gravel'])
    box(0.3, 0.35, 1.5, 1.0, 1, 17, M['cladding'])
    trim_band(0.3, 0.35, 1.5, 1.0, 12, M)
    stack(1.55, 0.7, 40, M, 0.08)
    cyl(0.55, 1.5, 0.18, 1, 11, M['white'])
    box(1.0, 1.3, 1.7, 1.75, 1, 9, M['darksteel'])


def m_solar(w, h, M):
    box(0.03, 0.03, w - 0.03, h - 0.03, 0, 1.0, M['sand'], bevel=0)
    for r in range(5):
        v0 = 0.2 + r * 0.54
        for k in range(4):
            u0 = 0.18 + k * 0.67
            slab(u0, v0, u0 + 0.58, v0 + 0.38, 9, 3, M['panel'])
            box(u0 + 0.27, v0 + 0.15, u0 + 0.31, v0 + 0.22, 1, 6, M['steel'], bevel=0)
    box(2.55, 2.55, 2.85, 2.85, 1, 9, M['white'])
    trim_band(2.55, 2.55, 2.85, 2.85, 5, M, 2)


def m_wind(w, h, M):
    box(0.03, 0.03, w - 0.03, h - 0.03, 0, 1.0, M['grass'], bevel=0)
    box(2.4, 2.4, 2.8, 2.8, 1, 9, M['white'])
    trim_band(2.4, 2.4, 2.8, 2.8, 5, M, 2)
    for u, v in ((0.6, 0.6), (1.8, 0.5), (1.2, 1.5), (0.5, 2.3), (2.3, 1.9)):
        cyl(u, v, 0.055, 1, 58, M['white'], verts=16, r2=0.03)
        box(u - 0.07, v - 0.04, u + 0.07, v + 0.04, 56, 61, M['white'], bevel=0.01)
        box(u - 0.07, v - 0.04, u + 0.07, v - 0.02, 58, 60, M['trim'], bevel=0)


def m_hydro(w, h, M):
    box(0.03, 0.03, w - 0.03, h - 0.03, 0, 1.0, M['water'], bevel=0)
    box(0.2, 0.7, 2.8, 1.0, 1, 23, M['concrete'])
    box(0.2, 0.05, 2.8, 0.7, 1, 15, M['water'], bevel=0)
    for u in (0.7, 1.4, 2.1):
        slab(u, 1.0, u + 0.3, 1.5, 14, 1, mat('foam', (0.85, 0.93, 1.0), 0.3, emit=(0.7, 0.8, 0.9), emit_strength=0.3))
    box(0.3, 1.3, 1.3, 1.85, 1, 15, M['white'])
    trim_band(0.3, 1.3, 1.3, 1.85, 10, M)


def m_geothermal(w, h, M):
    pad(w, h, M['sand'])
    box(0.3, 0.3, 1.3, 1.0, 1, 19, M['cladding'])
    trim_band(0.3, 0.3, 1.3, 1.0, 14, M)
    cyl(1.55, 0.55, 0.16, 1, 23, M['steel'])
    cyl(1.55, 1.05, 0.16, 1, 23, M['steel'])
    pipe((0.4, 1.6, 5), (1.7, 1.6, 5), 0.04, M['rust'])
    pipe((1.7, 1.6, 5), (1.7, 1.1, 5), 0.04, M['rust'])
    for u in (0.4, 0.9):
        cyl(u, 1.6, 0.08, 1, 10, M['rust'])


def m_nuclear(w, h, M):
    pad(w, h, M['concrete'])
    box(0.4, 0.4, 1.9, 1.4, 1, 21, M['white'])
    windows(0.45, 1.85, 1.4, 9, 14, M['darkglass'], 5)
    trim_band(0.4, 0.4, 1.9, 1.4, 16, M)
    cyl(1.2, 2.3, 0.42, 1, 41, M['white'])
    sphere(1.2, 2.3, 41, 0.42, M['white'], squash=0.75)
    # Hyperbolic cooling tower from three tapered sections.
    cyl(3.0, 1.3, 0.62, 1, 40, M['concrete'], verts=48, r2=0.42)
    cyl(3.0, 1.3, 0.42, 40, 72, M['concrete'], verts=48, r2=0.38)
    cyl(3.0, 1.3, 0.38, 72, 96, M['concrete'], verts=48, r2=0.42)
    box(2.4, 2.9, 3.5, 3.6, 1, 13, M['cladding'])
    box(0.5, 3.0, 1.0, 3.5, 1, 10, M['white'])


def m_smr(w, h, M):
    pad(w, h, M['concrete'])
    box(0.3, 0.3, 1.7, 1.2, 1, 17, M['white'])
    trim_band(0.3, 0.3, 1.7, 1.2, 12, M)
    for u in (0.7, 1.3):
        cyl(u, 0.75, 0.2, 17, 25, M['white'])
        sphere(u, 0.75, 25, 0.2, M['white'], squash=0.5)
    box(0.4, 1.4, 1.0, 1.8, 1, 10, M['cladding'])


def m_battery(w, h, M):
    pad(w, h, M['concrete'])
    for r in range(3):
        v0 = 0.25 + r * 0.55
        box(0.25, v0, 1.75, v0 + 0.36, 1, 11, M['white'])
        for k in range(5):
            box(0.3 + k * 0.29, v0 + 0.355, 0.5 + k * 0.29, v0 + 0.365, 3, 9, M['darksteel'], bevel=0)
        trim_band(0.25, v0, 1.75, v0 + 0.36, 7, M if r == 2 else {'trim': M['green']}, 2)


def m_pumpedhydro(w, h, M):
    box(0.03, 0.03, w - 0.03, h - 0.03, 0, 1.0, M['grass'], bevel=0)
    box(0.3, 0.3, 2.4, 1.5, 1, 27, M['dirt'])
    box(0.5, 0.5, 2.2, 1.3, 26, 27.5, M['water'], bevel=0)
    pipe((2.4, 1.0, 22), (3.2, 2.0, 4), 0.08, M['darksteel'])
    box(2.5, 1.9, 3.8, 2.8, 0.5, 1.5, M['water'], bevel=0)
    box(2.9, 1.5, 3.6, 1.9, 1, 13, M['white'])
    trim_band(2.9, 1.5, 3.6, 1.9, 9, M, 2)


def hall(w, h, M, wall, z, accent):
    pad(w, h, M['concrete'])
    box(0.25, 0.25, w - 0.45, h - 0.3, 1, z, M[wall])
    n = int(round((w - 0.9) / 0.25))
    windows(0.3, w - 0.5, h - 0.3, 6, z - 9, M['darkglass'] if wall != 'gpu' else M['gold'], n)
    trim_band(0.25, 0.25, w - 0.45, h - 0.3, z - 6, M, 4)
    trim_band(0.25, 0.25, w - 0.45, h - 0.3, 3, {'trim': M[accent]}, 2)
    k = int(round((w - 0.9) / 0.5))
    for i in range(k):
        box(0.5 + i * 0.5, 0.5, 0.75 + i * 0.5, 0.8, z, z + 5, M['steel'])
        cyl(0.625 + i * 0.5, 0.65, 0.08, z + 5, z + 6, M['darksteel'], verts=16)
    box(w - 0.4, 0.5, w - 0.15, h - 0.6, 1, 10, M['steel'])


def m_hall_air(w, h, M):
    hall(w, h, M, 'cladding', 21, 'darksteel')


def m_hall_liquid(w, h, M):
    hall(w, h, M, 'white', 23, 'blueaccent')
    pipe((0.4, h - 0.2, 6), (w - 0.5, h - 0.2, 6), 0.03, M['blueaccent'])


def m_hall_gpu(w, h, M):
    hall(w, h, M, 'gpu', 29, 'yellow')
    pipe((0.4, h - 0.2, 6), (w - 0.5, h - 0.2, 6), 0.03, M['yellow'])


def m_cool_evap(w, h, M):
    pad(w, h, M['concrete'])
    for u, v in ((0.55, 0.55), (1.45, 0.55), (0.55, 1.45), (1.45, 1.45)):
        cyl(u, v, 0.3, 1, 18, M['cladding'], verts=32, r2=0.27)
        cyl(u, v, 0.22, 18, 19, M['darksteel'])
    box(0.85, 0.85, 1.15, 1.15, 1, 9, M['trim'])


def m_cool_dry(w, h, M):
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.8, 1.8, 7, 13, M['cladding'])
    for u in (0.3, 1.7):
        for v in (0.3, 1.7):
            box(u - 0.03, v - 0.03, u + 0.03, v + 0.03, 1, 7, M['darksteel'], bevel=0)
    for u, v in ((0.6, 0.6), (1.4, 0.6), (0.6, 1.4), (1.4, 1.4), (1.0, 1.0)):
        cyl(u, v, 0.2, 13, 14, M['darksteel'])
    trim_band(0.2, 0.2, 1.8, 1.8, 8, M, 2)


def m_cool_geo(w, h, M):
    box(0.04, 0.04, w - 0.04, h - 0.04, 0, 1.0, M['grass'], bevel=0)
    box(0.3, 0.3, 1.1, 0.9, 1, 15, M['cladding'])
    trim_band(0.3, 0.3, 1.1, 0.9, 10, M)
    for i in range(4):
        pipe((0.3 + i * 0.4, 1.2, 2), (0.3 + i * 0.4, 1.8, 2), 0.035, M['rust'])
    pipe((0.3, 1.2, 2), (1.5, 1.2, 2), 0.035, M['rust'])


def m_mine(w, h, M):
    box(0.03, 0.03, w - 0.03, h - 0.03, 0, 1.0, M['dirt'], bevel=0)
    for i in range(4):
        k = i * 0.32
        box(0.3 + k, 0.3 + k * 0.7, 2.9 - k, 2.5 - k * 0.7, -1 - i * 2, 0.5 - i * 2, mat(f'pit{i}', tuple(c * (1 - i * 0.14) for c in srgb('#8a6f4c')), 0.95, noise=0.4), bevel=0)
    box(3.1, 0.4, 3.8, 1.1, 1, 17, M['cladding'])
    trim_band(3.1, 0.4, 3.8, 1.1, 12, M)
    pipe((2.2, 1.6, 2), (3.3, 1.9, 22), 0.05, M['darksteel'])
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.35, radius2=0.05, depth=14 / Z_PX)
    o = bpy.context.active_object
    x, y, _ = W(3.4, 2.5)
    o.location = (x, y, 7 / Z_PX)
    o.data.materials.append(M['sand'])


def m_gaswell(w, h, M):
    pad(w, h, M['sand'])
    cyl(0.55, 0.6, 0.22, 1, 15, M['steel'])
    cyl(1.2, 0.6, 0.22, 1, 15, M['steel'])
    cyl(1.3, 1.4, 0.03, 1, 21, M['darksteel'], verts=8)
    pipe((0.9, 1.4, 20), (1.7, 1.4, 16), 0.04, M['trim'])
    box(0.4, 1.3, 0.7, 1.6, 1, 7, M['white'])


def m_steelmill(w, h, M):
    pad(w, h, M['asphalt'])
    shed(0.3, 0.3, 2.8, 1.6, 31, M)
    box(3.0, 0.4, 3.7, 1.2, 1, 41, M['darksteel'])
    sphere(3.35, 1.2, 14, 0.08, mat('molten', srgb('#ff8a3c'), 0.4, emit=srgb('#ff8a3c'), emit_strength=6))
    stack(3.3, 1.9, 72, M, 0.1)
    box(0.5, 2.0, 2.0, 2.6, 1, 9, M['brick'])


def m_fab(w, h, M):
    pad(w, h, M['concrete'])
    box(0.3, 0.3, 3.2, 2.6, 1, 31, M['white'])
    trim_band(0.3, 0.3, 3.2, 2.6, 22, M, 5)
    windows(0.4, 3.1, 2.6, 8, 18, M['glass'], 10)
    for i in range(5):
        box(0.6 + i * 0.5, 0.7, 0.85 + i * 0.5, 1.0, 31, 36, M['steel'])
    box(3.3, 0.6, 3.8, 2.0, 1, 17, M['cladding'])
    box(0.5, 2.9, 2.2, 3.6, 1, 13, M['glass'])
    cyl(3.0, 3.2, 0.2, 1, 17, M['steel'])


def m_batteryplant(w, h, M):
    pad(w, h, M['concrete'])
    for i in range(3):
        shed(0.3 + i * 1.15, 0.3, 1.3 + i * 1.15, 2.0, 23, M, roof_m='green')
    box(0.4, 2.2, 2.4, 2.7, 1, 10, M['cladding'])


def m_rackplant(w, h, M):
    pad(w, h, M['concrete'])
    shed(0.3, 0.3, 2.7, 1.5, 21, M)
    box(0.4, 1.8, 1.2, 2.5, 1, 9, M['gpu'])
    box(1.5, 1.8, 2.3, 2.5, 1, 9, M['gpu'])


def m_cryoworks(w, h, M):
    pad(w, h, M['concrete'])
    shed(0.3, 0.3, 2.0, 1.6, 23, M, roof_m='blueaccent')
    cyl(2.4, 0.7, 0.2, 1, 31, M['white'])
    cyl(2.4, 1.3, 0.2, 1, 31, M['white'])
    sphere(2.4, 0.7, 31, 0.2, M['white'], squash=0.5)
    sphere(2.4, 1.3, 31, 0.2, M['white'], squash=0.5)
    box(0.5, 1.9, 1.6, 2.6, 1, 10, M['cladding'])


def m_quantumlab(w, h, M):
    box(0.04, 0.04, w - 0.04, h - 0.04, 0, 1.0, M['grass'], bevel=0)
    box(0.5, 0.5, 2.5, 2.5, 1, 7, M['concrete'])
    box(0.7, 0.7, 2.3, 2.3, 7, 31, M['darkglass'])
    trim_band(0.7, 0.7, 2.3, 2.3, 25, M)
    windows(0.8, 2.2, 2.3, 10, 20, M['cyan'], 4)
    windows_side(0.8, 2.2, 2.3, 10, 20, M['cyan'], 4)
    tree(0.25, 2.7, 0.8, M)
    tree(2.75, 0.3, 0.8, M)


def m_heliumrecovery(w, h, M):
    box(0.05, 0.05, 0.95, 0.95, 0, 2, M['concrete'])
    cyl(0.4, 0.45, 0.2, 2, 17, M['white'])
    sphere(0.4, 0.45, 17, 0.2, M['white'], squash=0.5)
    box(0.6, 0.6, 0.9, 0.9, 2, 9, M['trim'])


def m_dac(w, h, M):
    # Direct air capture: a long bank of fan contactor modules, a regeneration block and a CO2 line.
    pad(w, h, M['concrete'])
    for i in range(4):
        u0 = 0.2 + i * 0.62
        box(u0, 0.2, u0 + 0.55, 1.15, 1, 15, M['cladding'])
        for j in range(2):
            cyl(u0 + 0.275, 0.45 + j * 0.45, 0.17, 15, 16, M['darksteel'])
        trim_band(u0, 0.2, u0 + 0.55, 1.15, 12, M, 1)
    box(0.3, 1.35, 1.4, 1.85, 1, 11, M['white'])
    trim_band(0.3, 1.35, 1.4, 1.85, 8, M, 2)
    cyl(2.0, 1.6, 0.18, 1, 14, M['green'])
    cyl(2.5, 1.6, 0.18, 1, 14, M['green'])
    pipe((1.4, 1.6, 5), (2.8, 1.6, 5), 0.04, M['green'])
    pipe((2.8, 1.6, 5), (2.8, 1.95, 1.5), 0.04, M['green'])


def m_desal(w, h, M):
    # Reverse-osmosis desalination: membrane hall, pressure-vessel racks, clear-water tanks.
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.7, 1.2, 1, 16, M['white'])
    trim_band(0.2, 0.2, 1.7, 1.2, 10, M, 3)
    windows(0.3, 1.6, 0.2, 5, 9, M['glass'], 6)
    for j in range(3):
        box(1.9, 0.25 + j * 0.3, 2.8, 0.4 + j * 0.3, 1, 4, M['blueaccent'])
    for u, v in ((0.55, 1.6), (1.25, 1.6)):
        cyl(u, v, 0.3, 1, 10, M['white'])
        cyl(u, v, 0.27, 10, 10.6, M['water'])
    box(1.9, 1.3, 2.8, 1.85, 1, 3, M['water'], bevel=0)
    pipe((1.6, 1.6, 4), (1.9, 1.6, 4), 0.04, M['cyan'])
    pipe((1.7, 0.7, 6), (1.9, 0.7, 6), 0.04, M['cyan'])


def m_firestation(w, h, M):
    # Red-brick station with three tall apparatus bays and a hose-drying tower.
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.5, 1.6, 1, 13, M['brick'])
    roof(0.2, 0.2, 1.5, 1.6, 13, 3, M['roof'])
    for i in range(3):
        u = 0.3 + i * 0.4
        box(u, 0.18, u + 0.3, 0.22, 1, 8, M['redstripe'], bevel=0)
    box(1.55, 1.2, 1.85, 1.6, 1, 24, M['brick'])
    box(1.5, 1.15, 1.9, 1.65, 24, 25, M['white'])
    box(0.3, 1.75, 1.1, 1.9, 1, 2, M['redstripe'])


def m_hospital(w, h, M):
    # A stepped white medical block with a glass entrance, a red cross band and a rooftop helipad.
    pad(w, h, M['concrete'])
    box(0.25, 0.25, 2.75, 2.2, 1, 16, M['white'])
    windows(0.35, 2.65, 0.25, 4, 14, M['glass'], 12)
    box(0.6, 0.6, 2.4, 1.9, 16, 34, M['white'])
    windows(0.7, 2.3, 0.6, 18, 32, M['glass'], 9)
    trim_band(0.6, 0.6, 2.4, 1.9, 30, M, 3)
    cyl(1.5, 1.25, 0.45, 34, 34.6, M['darksteel'])
    box(1.35, 1.2, 1.65, 1.3, 34.6, 34.8, M['white'], bevel=0)
    box(1.45, 1.1, 1.55, 1.4, 34.6, 34.8, M['white'], bevel=0)
    box(1.2, 0.05, 1.8, 0.25, 1, 7, M['glass'])
    box(0.4, 0.24, 1.0, 0.26, 12, 15, M['redstripe'], bevel=0)


def m_watertreatment(w, h, M):
    # Round clarifier basins, filter beds and a small control building.
    pad(w, h, M['concrete'])
    for u in (0.6, 1.5):
        cyl(u, 0.65, 0.42, 1, 4, M['concrete'])
        cyl(u, 0.65, 0.38, 3.6, 3.9, M['water'])
        box(u - 0.4, 0.62, u + 0.4, 0.68, 4, 5, M['steel'], bevel=0)
    for i in range(3):
        box(0.25 + i * 0.5, 1.2, 0.65 + i * 0.5, 1.8, 1, 2.6, M['water'], bevel=0)
    box(2.1, 0.3, 2.8, 1.0, 1, 10, M['white'])
    trim_band(2.1, 0.3, 2.8, 1.0, 7, M, 2)
    pipe((1.9, 0.65, 3), (2.1, 0.65, 3), 0.035, M['cyan'])
    tree(2.4, 1.5, 0.9, M)


def m_school(w, h, M):
    # A two-storey brick school with a gabled roof, big windows and a sports court.
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.8, 1.0, 1, 12, M['brick'])
    roof(0.2, 0.2, 1.8, 1.0, 12, 4, M['roof'])
    windows(0.3, 1.7, 0.2, 3, 10, M['glass'], 7)
    box(0.25, 1.15, 1.75, 1.85, 1, 1.4, M['green'], bevel=0)
    box(0.95, 1.15, 1.05, 1.85, 1.4, 1.5, M['white'], bevel=0)
    tree(1.9, 1.9, 0.8, M)


def m_communitycenter(w, h, M):
    # A low timber-and-glass hall with a sawtooth roof.
    pad(w, h, M['concrete'])
    box(0.15, 0.15, 1.85, 0.85, 1, 8, M['cladding'])
    windows(0.25, 1.75, 0.15, 2, 7, M['glass'], 6)
    for i in range(3):
        u = 0.2 + i * 0.55
        roof(u, 0.15, u + 0.55, 0.85, 8, 3, M['roof'])
    tree(1.9, 0.9, 0.7, M)


def m_busdepot(w, h, M):
    # A canopy over charging bays with a row of electric buses.
    pad(w, h, M['asphalt'])
    for i in range(5):
        u = 0.35 + i * 0.5
        box(u - 0.12, 0.35, u + 0.12, 1.45, 1, 4.5, M['white'])
        box(u - 0.12, 0.35, u + 0.12, 1.45, 4.5, 5, M['green'], bevel=0)
        box(u - 0.04, 1.5, u + 0.04, 1.58, 1, 5, M['darksteel'], bevel=0)
    slab(0.1, 0.2, 2.9, 1.7, 9, 9.6, M['panel'])
    for u in (0.2, 1.5, 2.8):
        box(u - 0.03, 0.25, u + 0.03, 0.31, 1, 9, M['steel'], bevel=0)
        box(u - 0.03, 1.6, u + 0.03, 1.66, 1, 9, M['steel'], bevel=0)


def m_soc(w, h, M):
    # Security operations center: a dark, windowless block with a glass entry, rooftop antennas and a dish.
    pad(w, h, M['concrete'])
    box(0.2, 0.2, 1.8, 1.6, 1, 14, M['darksteel'])
    trim_band(0.2, 0.2, 1.8, 1.6, 11, M, 2)
    box(0.7, 0.16, 1.3, 0.22, 1, 7, M['glass'], bevel=0)
    for u in (0.45, 0.65):
        box(u - 0.02, 1.2, u + 0.02, 1.24, 14, 24, M['steel'], bevel=0)
    cyl(1.4, 1.0, 0.2, 14, 15, M['white'])
    sphere(1.4, 1.0, 16, 0.18, M['white'], squash=0.4)
    box(0.3, 1.75, 1.7, 1.85, 1, 4, M['steel'], bevel=0)


def m_hardening(w, h, M):
    # Grid hardening yard: spare transformers on plinths behind a fence, with surge arresters.
    pad(w, h, M['gravel'])
    for u in (0.4, 1.0, 1.6):
        box(u - 0.2, 0.25, u + 0.2, 0.75, 1, 8, M['darksteel'])
        for k in range(3):
            cyl(u - 0.12 + k * 0.12, 0.35, 0.035, 8, 12, M['white'], verts=12)
    box(0.05, 0.05, 1.95, 0.08, 0, 4, M['steel'], bevel=0)
    box(0.05, 0.92, 1.95, 0.95, 0, 4, M['steel'], bevel=0)


MODELS = {k[2:]: v for k, v in list(globals().items()) if k.startswith('m_') and callable(v)}


# ---------------------------------------------------------------- scene, camera, lights

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = SAMPLES
    # The distro build has no OpenImageDenoise; more samples plus a light filter instead.
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 1.2
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = 0.35
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.55, 0.68, 0.85, 1)
    bg.inputs['Strength'].default_value = 0.9
    sc.world = world
    return sc


def camera_and_lights(sc, w, h):
    width_px = (w + h) * 32
    height_px = (w + h) * 16 + HEADROOM
    sc.render.resolution_x = width_px * SCALE
    sc.render.resolution_y = height_px * SCALE
    sc.render.resolution_percentage = 100
    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = max(width_px, height_px) / PX_PER_UNIT
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    cam.rotation_euler = (math.radians(60), 0, math.radians(45))
    # Sprite origin (back corner of the footprint, ground level) sits at (h*32, HEADROOM) px.
    dx = (width_px / 2 - h * 32) / PX_PER_UNIT
    dy = -(height_px / 2 - HEADROOM) / PX_PER_UNIT
    dist = 60.0
    cam.location = tuple(R[i] * dx + U[i] * dy - D[i] * dist for i in range(3))
    cam_data.clip_end = 200
    sc.camera = cam
    # Key light: warm sun from in front of the viewer and slightly left: the two visible walls are lit
    # (one brighter than the other) and shadows fall behind buildings, into the sprite's headroom.
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 3.6
    sun_data.angle = math.radians(3)
    sun_data.color = (1.0, 0.96, 0.9)
    sun = bpy.data.objects.new('sun', sun_data)
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(12))
    # Shadow catcher: shadows land on the map behind the building, not on an opaque floor.
    bpy.ops.mesh.primitive_plane_add(size=1)
    catcher = bpy.context.active_object
    catcher.scale = (w + h + 4, w + h + 4, 1)
    catcher.location = (w / 2, -h / 2, -0.001)
    catcher.is_shadow_catcher = True
    return catcher


def render(sc, path):
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def make_mask(sc, catcher):
    """Second pass: trim in white, everything else held out, no shadows."""
    catcher.hide_render = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0
    sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    sc.cycles.samples = 8
    sc.cycles.use_denoising = False
    for m in bpy.data.materials:
        nt = m.node_tree
        for n in list(nt.nodes):
            if n.type != 'OUTPUT_MATERIAL':
                nt.nodes.remove(n)
        out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        if m.name == 'TRIM':
            e = nt.nodes.new('ShaderNodeEmission')
            e.inputs['Color'].default_value = (1, 1, 1, 1)
            e.inputs['Strength'].default_value = 1
            nt.links.new(e.outputs[0], out.inputs['Surface'])
        else:
            hld = nt.nodes.new('ShaderNodeHoldout')
            nt.links.new(hld.outputs[0], out.inputs['Surface'])


def main():
    os.makedirs(OUT, exist_ok=True)
    done = []
    for type_id, fn in MODELS.items():
        if type_id not in BUILDINGS or (ONLY and type_id not in ONLY):
            continue
        b = BUILDINGS[type_id]
        w, h = b['w'], b['h']
        sc = reset()
        M = materials()
        catcher = camera_and_lights(sc, w, h)
        fn(w, h, M)
        render(sc, os.path.join(OUT, f'{type_id}.png'))
        make_mask(sc, catcher)
        render(sc, os.path.join(OUT, f'{type_id}_mask.png'))
        done.append(type_id)
        print(f'[plt] rendered {type_id} ({w}x{h})', flush=True)
    # A partial run (ids after the output folder) keeps the sprites already in the manifest.
    path = os.path.join(OUT, 'manifest.json')
    if ONLY and os.path.exists(path):
        done = sorted(set(done) | set(json.load(open(path)).get('sprites', [])))
    with open(path, 'w') as f:
        json.dump({'scale': SCALE, 'headroom': HEADROOM, 'sprites': sorted(done)}, f, indent=2)
    print(f'[plt] done: {len(done)} sprites', flush=True)


if os.environ.get('PLT_IMPORT') != '1':
    main()
