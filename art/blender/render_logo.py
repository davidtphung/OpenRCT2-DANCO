# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# Powered Land Tycoon app icon: an isometric parcel of powered land (grass over layered earth)
# with a data hall, a wind turbine, solar panels and trees, and a bold glowing gold lightning
# bolt rising from its centre. Same camera angle and light as the building sprites.
# Renders the object on a transparent background; scripts/make-logo.py adds the Klein-blue tile.
# Usage: blender -b -P art/blender/render_logo.py -- <out.png> [samples]
import math
import sys

import bmesh
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/logo.png'
SAMPLES = int(argv[1]) if len(argv) > 1 else 160


def srgb(hex_):
    h = hex_.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def principled(name, hex_, rough=0.55, metal=0.0, emit=None, strength=0.0, noise=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    col = srgb(hex_)
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = strength
    if noise:
        t = nt.nodes.new('ShaderNodeTexNoise')
        t.inputs['Scale'].default_value = 22.0
        t.inputs['Detail'].default_value = 8.0
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['A'].default_value = (*col, 1)
        mix.inputs['B'].default_value = (col[0] * 0.7, col[1] * 0.78, col[2] * 0.7, 1)
        nt.links.new(t.outputs['Fac'], mix.inputs['Factor'])
        nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m


def strata(name):
    """Layered earth: horizontal bands of sand, clay and rock."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.85
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs['Vector'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 3.0
    noise.inputs['Detail'].default_value = 4.0
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'MULTIPLY_ADD'
    nt.links.new(noise.outputs['Fac'], add.inputs[0])
    add.inputs[1].default_value = 0.08
    nt.links.new(sep.outputs['Z'], add.inputs[2])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(add.outputs['Value'], ramp.inputs['Fac'])
    els = ramp.color_ramp.elements
    els[0].position = 0.0
    els[0].color = (*srgb('#6b4a32'), 1)
    els[1].position = 1.0
    els[1].color = (*srgb('#c8935a'), 1)
    for pos, hx in ((0.25, '#8a6040'), (0.42, '#b5824f'), (0.58, '#7d5639'), (0.78, '#d1a066')):
        e = els.new(pos)
        e.color = (*srgb(hx), 1)
    ramp.color_ramp.interpolation = 'CONSTANT'
    # map z from [-0.62, -0.1] into the ramp
    mapr = nt.nodes.new('ShaderNodeMapRange')
    mapr.inputs['From Min'].default_value = -0.62
    mapr.inputs['From Max'].default_value = -0.08
    nt.links.new(add.outputs['Value'], mapr.inputs['Value'])
    nt.links.new(mapr.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def box(name, size, loc, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
    o.data.materials.append(material)
    return o


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def sphere(name, r, loc, material):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=3, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return o


def bolt(material):
    pts = [(0.10, 1.00), (0.58, 1.00), (0.24, 0.16), (0.56, 0.16), (-0.20, -1.00), (0.02, -0.10), (-0.32, -0.10)]
    me = bpy.data.meshes.new('bolt')
    bm = bmesh.new()
    vs = [bm.verts.new(((x - 0.12) * 1.05, 0.0, y)) for x, y in pts]
    bm.faces.new(vs)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('bolt', me)
    bpy.context.scene.collection.objects.link(o)
    sol = o.modifiers.new('solid', 'SOLIDIFY')
    sol.thickness = 0.22
    sol.offset = 0
    bev = o.modifiers.new('bevel', 'BEVEL')
    bev.width = 0.035
    bev.segments = 4
    bev.limit_method = 'ANGLE'
    o.data.materials.append(material)
    o.scale = (1.15, 1.15, 1.15)
    o.rotation_euler = (0, 0, math.radians(45))
    o.location = (0.22, -0.22, 1.28)
    return o


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False
    sc.cycles.filter_width = 1.1
    sc.render.film_transparent = True
    sc.render.resolution_x = 1024
    sc.render.resolution_y = 1024
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '16'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = 0.45
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.6, 0.72, 0.9, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    sc.world = world

    grass = principled('grass', '#4fae57', rough=0.8, noise=0.6)
    earth = strata('earth')
    white = principled('white', '#eef2f5', rough=0.35)
    ikb = principled('ikb', '#002fa7', rough=0.3)
    steel = principled('steel', '#9aa4ad', rough=0.35, metal=0.6)
    glass = principled('glass', '#1c3d73', rough=0.08, metal=0.2)
    solar = principled('solar', '#152a52', rough=0.12, metal=0.35)
    leaf = principled('leaf', '#2f8f45', rough=0.7, noise=0.5)
    trunk = principled('trunk', '#6b4a2c', rough=0.8)
    gold = principled('gold', '#f59e00', rough=0.3, metal=0.35, emit='#ff8c00', strength=0.25)

    # the parcel: layered earth with a grass slab on top
    box('earth', (2.5, 2.5, 0.52), (0, 0, -0.36), earth, bevel=0.035)
    box('grass', (2.5, 2.5, 0.12), (0, 0, -0.06), grass, bevel=0.04)

    # data hall at the back-left, with a Klein-blue roof band and rooftop units
    box('hall', (0.95, 0.62, 0.34), (-0.6, 0.62, 0.17), white, bevel=0.02)
    box('hall_band', (0.97, 0.64, 0.05), (-0.6, 0.62, 0.30), ikb)
    box('hall_glass', (0.02, 0.5, 0.12), (-0.12, 0.62, 0.13), glass)
    for i in range(3):
        cyl(f'fan{i}', 0.07, 0.05, (-0.9 + i * 0.28, 0.62, 0.37), steel)

    # wind turbine at the back-right; the rotor turns in the plane facing the viewer
    cyl('tower', 0.035, 1.55, (0.78, 0.78, 0.775), white, verts=16)
    hub_z = 1.55
    rotor = bpy.data.objects.new('rotor', None)
    sc.collection.objects.link(rotor)
    rotor.location = (0.78, 0.78, hub_z)
    rotor.rotation_euler = (0, 0, math.radians(45))
    sphere('hub', 0.065, (0.78, 0.78, hub_z), white)
    for k in range(3):
        me = bpy.data.meshes.new(f'blade{k}')
        bm = bmesh.new()
        L, w, t = 0.62, 0.075, 0.025
        verts = [bm.verts.new((x, y, z)) for x in (-w / 2, w / 2) for y in (-t / 2, t / 2) for z in (0.05, L)]
        bmesh.ops.convex_hull(bm, input=verts)
        bm.to_mesh(me)
        bm.free()
        blade = bpy.data.objects.new(f'blade{k}', me)
        sc.collection.objects.link(blade)
        blade.data.materials.append(white)
        blade.parent = rotor
        blade.rotation_euler = (0, math.radians(20 + 120 * k), 0)

    # solar rows at the front-left
    for i in range(3):
        p = box(f'pv{i}', (0.66, 0.24, 0.025), (-0.62, -0.28 - i * 0.3, 0.1), solar)
        p.rotation_euler = (math.radians(-22), 0, 0)
        box(f'pvleg{i}', (0.5, 0.03, 0.08), (-0.62, -0.28 - i * 0.3, 0.04), steel)

    # trees at the front-right
    for (x, y, s) in ((0.92, -0.45, 1.0), (0.7, -0.8, 0.85), (1.0, -0.88, 0.75), (0.95, 0.05, 0.8)):
        cyl(f'trunk{x}', 0.025 * s, 0.14 * s, (x, y, 0.07 * s), trunk, verts=10)
        sphere(f'crown{x}', 0.14 * s, (x, y, 0.2 * s), leaf)

    bolt(gold)

    # camera: the game's isometric angle, looking at the middle of the composition
    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 4.55
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    cam.rotation_euler = (math.radians(60), 0, math.radians(45))
    d = 40.0
    f = (-0.6124, 0.6124, -0.5)
    target = (0.0, 0.0, 0.62)
    cam.location = (target[0] - f[0] * d, target[1] - f[1] * d, target[2] - f[2] * d)
    cam_data.clip_end = 200
    sc.camera = cam

    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 3.8
    sun_data.angle = math.radians(4)
    sun_data.color = (1.0, 0.95, 0.88)
    sun = bpy.data.objects.new('sun', sun_data)
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(48), 0, math.radians(18))
    rim_data = bpy.data.lights.new('rim', 'AREA')
    rim_data.energy = 260
    rim_data.size = 4
    rim_data.color = (0.75, 0.85, 1.0)
    rim = bpy.data.objects.new('rim', rim_data)
    sc.collection.objects.link(rim)
    rim.location = (-4, 4, 5)
    rim.rotation_euler = (math.radians(-45), math.radians(-35), 0)

    # gentle bloom on the glowing bolt
    sc.use_nodes = True
    nt = sc.node_tree
    rl = nt.nodes['Render Layers']
    comp = nt.nodes['Composite']
    glare = nt.nodes.new('CompositorNodeGlare')
    glare.glare_type = 'FOG_GLOW'
    glare.quality = 'HIGH'
    glare.threshold = 1.2
    glare.size = 7
    glare.mix = -0.55
    nt.links.new(rl.outputs['Image'], glare.inputs['Image'])
    nt.links.new(glare.outputs['Image'], comp.inputs['Image'])
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)


build()
