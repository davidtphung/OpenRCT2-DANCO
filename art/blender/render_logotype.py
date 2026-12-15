# Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
# The 3D logotype: "POWERED LAND" in International Klein Blue over a big gold "TYCOON", extruded
# deep like building blocks, with a fine window-grid on the letter faces. Font: Archivo Black (OFL,
# art/fonts). Rendered on a transparent background for scripts/make-covers.py.
# Usage: blender -b -P art/blender/render_logotype.py -- <out.png> [width] [samples]
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/logotype.png'
W = int(argv[1]) if len(argv) > 1 else 2400
SAMPLES = int(argv[2]) if len(argv) > 2 else 96
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONT = os.path.join(ROOT, 'art', 'fonts', 'ArchivoBlack-Regular.ttf')


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def grid_face(name, base, line, glow=0.0, scale=9.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.22
    b.inputs['Metallic'].default_value = 0.35
    tc = nt.nodes.new('ShaderNodeTexCoord')
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.offset = 0.0
    brick.inputs['Scale'].default_value = scale
    brick.inputs['Mortar Size'].default_value = 0.025
    brick.inputs['Brick Width'].default_value = 0.5
    brick.inputs['Row Height'].default_value = 0.5
    brick.inputs['Bias'].default_value = 0.0
    brick.inputs['Color1'].default_value = (*srgb(base), 1)
    c2 = srgb(base)
    brick.inputs['Color2'].default_value = (min(1, c2[0] * 1.12), min(1, c2[1] * 1.12), min(1, c2[2] * 1.12), 1)
    brick.inputs['Mortar'].default_value = (*srgb(line), 1)
    nt.links.new(tc.outputs['Object'], brick.inputs['Vector'])
    # vertical gradient: lighter at the top of each letter
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'SCREEN'
    nt.links.new(sep.outputs['Y'], mix.inputs['Factor'])
    nt.links.new(brick.outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = (0.18, 0.14, 0.08, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    if glow:
        nt.links.new(mix.outputs['Result'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = glow
    return m


def solid(name, hexc, rough=0.4, metal=0.2):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def text(body, size, y, face, side, depth, rim=None, spacing=1.0):
    font = bpy.data.fonts.load(FONT)
    objs = []
    for (mat, ext, off, z) in ((side, depth, 0.0, -depth), (face, 0.02, 0.0, 0.02)):
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body = body
        cu.font = font
        cu.size = size
        cu.align_x = 'CENTER'
        cu.space_character = spacing
        cu.extrude = ext
        cu.bevel_depth = 0.01 if ext > 0.05 else 0.004
        cu.offset = off
        o = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.append(mat)
        o.location = (0, y, z)
        objs.append(o)
    if rim:
        cu = bpy.data.curves.new('rim', 'FONT')
        cu.body = body
        cu.font = font
        cu.size = size
        cu.align_x = 'CENTER'
        cu.space_character = spacing
        cu.offset = size * 0.035
        cu.extrude = 0.01
        o = bpy.data.objects.new('rim', cu)
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.append(rim)
        o.location = (0, y, -0.005)
        objs.append(o)
    return objs


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.render.film_transparent = True
sc.render.resolution_x = W
sc.render.resolution_y = int(W * 0.5)
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'Medium High Contrast'
sc.view_settings.exposure = 0.05
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.82, 0.95, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
sc.world = world

gold_face = grid_face('goldface', '#ffa800', '#b35f00', glow=0.05, scale=7.0)
gold_side = solid('goldside', '#6e3200', 0.45, 0.3)
blue_face = grid_face('blueface', '#0b3fd6', '#001a7a', glow=0.0, scale=10.0)
blue_side = solid('blueside', '#001a66', 0.45, 0.2)
white = solid('white', '#ffffff', 0.35, 0.0)

parts = []
parts += text('POWERED LAND', 1.05, 1.55, blue_face, blue_side, 0.45, rim=white, spacing=1.05)
parts += text('TYCOON', 2.5, -0.9, gold_face, gold_side, 0.9, rim=white, spacing=1.02)

root = bpy.data.objects.new('logo', None)
sc.collection.objects.link(root)
for o in parts:
    o.parent = root
root.rotation_euler = (math.radians(90), 0, 0)  # stand the letters up, facing the camera (-Y)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 70
cam = bpy.data.objects.new('cam', cam_data)
sc.collection.objects.link(cam)
cam.location = (3.2, -26, -3.4)
cam.rotation_euler = (math.radians(97), 0, math.radians(7))
sc.camera = cam
cam_data.shift_y = 0.035

sun_data = bpy.data.lights.new('sun', 'SUN')
sun_data.energy = 4.0
sun_data.angle = math.radians(3)
sun = bpy.data.objects.new('sun', sun_data)
sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(35), math.radians(-20), math.radians(-25))
fill_data = bpy.data.lights.new('fill', 'AREA')
fill_data.energy = 400
fill_data.size = 12
fill = bpy.data.objects.new('fill', fill_data)
sc.collection.objects.link(fill)
fill.location = (6, -14, 10)
fill.rotation_euler = (math.radians(50), 0, math.radians(20))

sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('[plt] logotype rendered', OUT, flush=True)
