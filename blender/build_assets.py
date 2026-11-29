"""Ledge Rush · Playroom assets: the toy cars, wheels, blocks, books, crate and gem, built by script.

Run it with Blender's own Python, from the repository root:

    blender -b -P blender/build_assets.py            # Blender app, no window
    python blender/build_assets.py                    # or the `bpy` module from PyPI (pip install bpy)

It writes
    js/models.js              the meshes the game loads (positions, normals and triangles per material)
    blender/playroom.blend    every asset side by side, to open and adjust in Blender
    blender/previews/*.png    quick Cycles renders, when called with --previews

Edit the shapes below, run the script again and reload the game. Sizes are in game units (a road is about 17 wide).
Blender is Z up with the car's nose toward +Y; the export turns that into the game's Y up with the nose toward +Z.
Material names matter: the game picks its own material for each name (see TOY_MATS in js/toy.js), and tints
`paint` with the player's colour, so one model serves all four seats.
"""
import base64
import math
import os
import struct
import sys

import bpy  # first: bmesh and mathutils come with it
import bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# preview colours only: the game sets its own (TOY_MATS in js/toy.js)
MAT_COLORS = {
    'paint': (0.75, 0.05, 0.04, 1), 'white': (0.92, 0.9, 0.86, 1), 'trim': (0.03, 0.03, 0.035, 1),
    'glass': (0.02, 0.03, 0.05, 1), 'chrome': (0.7, 0.7, 0.72, 1), 'lamp': (1, 0.92, 0.6, 1),
    'tail': (0.7, 0.03, 0.02, 1), 'tyre': (0.02, 0.02, 0.022, 1), 'rim': (0.6, 0.6, 0.62, 1),
    'wood': (0.62, 0.38, 0.17, 1), 'woodDark': (0.33, 0.18, 0.07, 1), 'helmet': (0.9, 0.9, 0.88, 1),
    'visor': (0.03, 0.06, 0.09, 1), 'suit': (0.08, 0.2, 0.55, 1), 'engine': (0.25, 0.25, 0.27, 1),
    'block': (0.8, 0.6, 0.35, 1), 'cover': (0.5, 0.08, 0.06, 1), 'pages': (0.92, 0.88, 0.78, 1),
    'gem': (0.45, 0.1, 0.8, 1)}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.diffuse_color = MAT_COLORS.get(name, (0.8, 0.8, 0.8, 1))
    try:
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        if b:
            b.inputs['Base Color'].default_value = m.diffuse_color
            b.inputs['Roughness'].default_value = 0.3
            if name == 'chrome':
                b.inputs['Metallic'].default_value = 1
            if name in ('lamp',):
                b.inputs['Emission Color'].default_value = m.diffuse_color
                b.inputs['Emission Strength'].default_value = 2
    except Exception:
        pass
    return m


COLL = None


def collection(name):
    global COLL
    COLL = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(COLL)
    return COLL


def obj_from_bm(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    return ob


def bake(ob):
    """Apply all modifiers: the object keeps the evaluated mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return ob


def bevel(ob, width, seg=3, angle=35, clamp=True):
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = seg
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.use_clamp_overlap = clamp
    m.harden_normals = False
    return m


def cutter_cyl(r, depth, loc, axis='X', verts=28):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    ob = obj_from_bm('cut', bm, 'trim')
    if axis == 'X':
        ob.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Y':
        ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.location = loc
    ob.hide_render = True
    return ob


def subtract(ob, cutters):
    for c in cutters:
        m = ob.modifiers.new('cut', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.object = c
        m.solver = 'EXACT'
    bake(ob)
    for c in cutters:
        bpy.data.objects.remove(c)
    return ob


def slab(name, prof, width, mat='paint', taper=1.0, bev=0.12, seg=3, x=0.0, cut=None):
    """A side profile [(y, z), ...] pushed out across the car to `width`, its top pulled in by `taper`, edges rounded."""
    bm = bmesh.new()
    vs = [bm.verts.new((x - width / 2, y, z)) for y, z in prof]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(width, 0, 0), verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if taper != 1.0:
        z0, z1 = min(z for _, z in prof), max(z for _, z in prof)
        for v in bm.verts:
            k = (v.co.z - z0) / (z1 - z0)
            v.co.x = x + (v.co.x - x) * (1 + (taper - 1) * k)
    ob = obj_from_bm(name, bm, mat)
    if cut:
        subtract(ob, cut)
    if bev:
        bevel(ob, bev, seg)
        bake(ob)
    return ob


def box(name, size, loc, mat, bev=0.05, seg=2, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    ob = obj_from_bm(name, bm, mat)
    if bev:
        bevel(ob, bev, seg, clamp=True)
        bake(ob)
    ob.rotation_euler = rot
    ob.location = loc
    return ob


def cyl(name, r, depth, loc, mat, axis='Z', bev=0.03, seg=2, verts=20, r2=None, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    ob = obj_from_bm(name, bm, mat)
    if bev:
        bevel(ob, bev, seg)
        bake(ob)
    if rot:
        ob.rotation_euler = rot
    elif axis == 'X':
        ob.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Y':
        ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.location = loc
    return ob


def ball(name, r, loc, mat, scale=(1, 1, 1), seg=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
    ob = obj_from_bm(name, bm, mat)
    ob.scale = scale
    ob.location = loc
    return ob


def tube(name, pts, r, mat, res=8):
    """A round bar through the points, like a roll cage tube."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 2
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (c[0], c[1], c[2], 1)
    ob = bpy.data.objects.new(name, cu)
    COLL.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    me.materials.clear()
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    return ob


def paint_faces(ob, planes, rule):
    """Split the mesh along the given planes [(point, normal)], then give each face the material rule(center, normal)
    returns (a material name, or None to leave it)."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    for co, no in planes:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no)
    names = [m.name for m in me.materials]
    for f in bm.faces:
        m = rule(f.calc_center_median(), f.normal)
        if m:
            if m not in names:
                me.materials.append(material(m))
                names.append(m)
            f.material_index = names.index(m)
    bm.to_mesh(me)
    bm.free()
    return ob


def join(name, parts):
    """Join parts into one object (materials kept per face)."""
    parts = [p for p in parts if p]
    for p in parts:
        p.data.transform(p.matrix_basis)
        p.matrix_basis = Matrix.Identity(4)
    bm = bmesh.new()
    mats = []
    for p in parts:
        me = p.data
        off = len(mats)
        local = []
        for m in me.materials:
            if m.name not in mats:
                mats.append(m.name)
            local.append(mats.index(m.name))
        tmp = bmesh.new()
        tmp.from_mesh(me)
        for f in tmp.faces:
            f.material_index = local[f.material_index] if local else 0
        tme = bpy.data.meshes.new('tmp')
        tmp.to_mesh(tme)
        tmp.free()
        bm.from_mesh(tme)
        bpy.data.meshes.remove(tme)
    for p in parts:
        me = p.data
        bpy.data.objects.remove(p)
        if me.users == 0:
            bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(material(m))
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    return ob


def glass_rule(base, x_in, y_front, y_back, z_lo, z_hi):
    """Windows on a cabin: side glass between the pillars, a windscreen and a rear window inside x_in."""
    def rule(c, n):
        if c.z < z_lo or c.z > z_hi or n.z > 0.85:
            return None
        if abs(n.x) > 0.6 and y_back < c.y < y_front:
            return 'glass'
        if abs(n.y) > 0.35 and abs(c.x) < x_in:
            return 'glass'
        return None
    return rule


def cabin_planes(x_in, y_front, y_back, z_lo, z_hi):
    return [((x_in, 0, 0), (1, 0, 0)), ((-x_in, 0, 0), (1, 0, 0)), ((0, y_front, 0), (0, 1, 0)), ((0, y_back, 0), (0, 1, 0)),
            ((0, 0, z_lo), (0, 0, 1)), ((0, 0, z_hi), (0, 0, 1))]


def arches(wheels, grow=0.12, width=3.4):
    return [cutter_cyl(r + grow, width, (x, y, r)) for x, y, r, w in wheels]


# ---------------------------------------------------------------- cars
# wheels: (x, y, radius, width) in Blender coordinates. They must match `wp` for that car in js/cars.js.
WHEELS = {
    'rally': [(-1.02, 1.2, .52, .46), (1.02, 1.2, .52, .46), (-1.02, -1.2, .52, .46), (1.02, -1.2, .52, .46)],
    'hauler': [(-1.2, 1.45, .72, .6), (1.2, 1.45, .72, .6), (-1.2, -1.45, .72, .6), (1.2, -1.45, .72, .6)],
    'dart': [(-.98, .95, .5, .42), (.98, .95, .5, .42), (-1.02, -.95, .66, .6), (1.02, -.95, .66, .6)],
    'slider': [(-1.05, 1.3, .48, .42), (1.05, 1.3, .48, .42), (-1.08, -1.3, .54, .6), (1.08, -1.3, .54, .6)],
}


def stripes(xs):
    def rule(c, n):
        if n.z > 0.45 and any(a < abs(c.x) < b for a, b in xs):
            return 'white'
        return None
    planes = []
    for a, b in xs:
        for v in (a, b):
            planes += [((v, 0, 0), (1, 0, 0)), ((-v, 0, 0), (1, 0, 0))]
    return planes, rule


def mirror_pair(fn, *a, **k):
    out = []
    for s in (-1, 1):
        out.append(fn(s, *a, **k))
    return out


def rally():
    W = WHEELS['rally']
    body = slab('rally_body', [(-1.9, .3), (1.9, .3), (1.95, .62), (1.88, .96), (.9, 1.12), (-1.65, 1.15), (-1.93, 1.02)], 2.1,
                taper=.93, bev=.16, cut=arches(W, .13))
    cab = slab('rally_cab', [(-1.62, 1.05), (.8, 1.05), (.18, 1.86), (-1.2, 1.88), (-1.58, 1.42)], 1.86, taper=.84, bev=.16)
    paint_faces(cab, cabin_planes(.66, .45, -1.12, 1.2, 1.76), glass_rule(cab, .66, .45, -1.12, 1.2, 1.76))
    pl, rule = stripes([(.1, .32)])
    paint_faces(body, pl, rule)
    paint_faces(cab, pl, rule)
    parts = [body, cab]
    parts.append(box('bumper_f', (2.16, .26, .26), (0, 1.9, .44), 'trim', .09))
    parts.append(box('bumper_r', (2.16, .26, .26), (0, -1.9, .44), 'trim', .09))
    parts.append(box('grille', (1.0, .1, .22), (0, 1.94, .74), 'trim', .04))
    for s in (-1, 1):
        parts.append(cyl('head', .17, .1, (s * .66, 1.96, .76), 'lamp', 'Y', .02))
        parts.append(box('tail', (.4, .08, .17), (s * .66, -1.95, .84), 'tail', .03))
        parts.append(box('flap', (.36, .05, .34), (s * 1.0, -1.82, .42), 'trim', .02))
        parts.append(box('mirror', (.18, .14, .14), (s * 1.0, .62, 1.18), 'paint', .04))
        parts.append(box('sill', (.06, 1.3, .12), (s * 1.06, 0, .42), 'trim', .03))
    parts.append(box('roofbar', (1.2, .24, .13), (0, .1, 1.94), 'trim', .05))
    for k in range(4):
        parts.append(cyl('roofl', .11, .1, (-.42 + k * .28, .25, 1.96), 'lamp', 'Y', .02, verts=14))
    parts.append(cyl('pipe', .09, .4, (-.62, -1.98, .38), 'chrome', 'Y', .02, verts=12))
    parts.append(box('spoiler', (1.9, .42, .07), (0, -1.75, 1.3), 'paint', .03, rot=(-.25, 0, 0)))
    return join('rally', parts)


def hauler():
    W = WHEELS['hauler']
    body = slab('hauler_body', [(-2.3, .5), (2.32, .5), (2.36, .95), (2.3, 1.55), (.75, 1.62), (-.4, 1.62), (-.4, 1.26), (-2.3, 1.26)],
                2.4, taper=.97, bev=.14, cut=arches(W, .12))
    cab = slab('hauler_cab', [(-.45, 1.5), (.82, 1.5), (.55, 2.58), (-.4, 2.6)], 2.28, taper=.92, bev=.16)
    paint_faces(cab, cabin_planes(.85, .62, -.3, 1.72, 2.42), glass_rule(cab, .85, .62, -.3, 1.72, 2.42))
    parts = [body, cab]
    for s in (-1, 1):
        parts.append(box('bedwall', (.16, 1.92, .62), (s * 1.12, -1.33, 1.55), 'paint', .05))
        parts.append(cyl('head', .2, .1, (s * .8, 2.37, 1.22), 'lamp', 'Y', .02))
        parts.append(box('tail', (.42, .08, .22), (s * .82, -2.32, 1.12), 'tail', .03))
        parts.append(box('step', (.2, 1.4, .1), (s * 1.24, .1, .62), 'trim', .03))
        parts.append(box('mirror', (.12, .22, .22), (s * 1.22, .62, 2.0), 'trim', .04))
        parts.append(box('flare_f', (.2, 1.62, .2), (s * 1.2, 1.45, 1.5), 'trim', .07))
        parts.append(box('flare_r', (.2, 1.62, .2), (s * 1.2, -1.45, 1.5), 'trim', .07))
    parts.append(box('tailgate', (2.4, .16, .62), (0, -2.22, 1.55), 'paint', .05))
    parts.append(box('grille', (1.5, .1, .46), (0, 2.35, 1.08), 'chrome', .04))
    for k in (-1, 0, 1):
        parts.append(box('slat', (1.4, .06, .05), (0, 2.4, 1.08 + k * .13), 'trim', 0))
    parts.append(tube('bull1', [(-1.0, 2.58, .74), (1.0, 2.58, .74)], .07, 'trim'))
    parts.append(tube('bull2', [(-.9, 2.58, 1.32), (.9, 2.58, 1.32)], .06, 'trim'))
    for s in (-.6, .6):
        parts.append(tube('bullv', [(s, 2.36, .6), (s, 2.58, .7), (s, 2.58, 1.36), (s, 2.36, 1.45)], .06, 'trim'))
    parts.append(box('bumper_r', (2.4, .22, .22), (0, -2.36, .62), 'trim', .07))
    parts.append(box('roofbar', (1.6, .22, .13), (0, .25, 2.68), 'trim', .05))
    for k in range(4):
        parts.append(cyl('roofl', .12, .1, (-.54 + k * .36, .4, 2.7), 'lamp', 'Y', .02, verts=14))
    parts.append(cyl('stack', .1, 1.75, (-.92, -.5, 2.2), 'chrome', 'Z', .02, verts=12))
    parts.append(cyl('stacktop', .13, .1, (-.92, -.5, 3.1), 'trim', 'Z', .02, verts=12))
    parts.append(crate_parts(.9, (-.08, -1.18, 1.26), .12))
    return join('hauler', parts)


def dart():
    body = slab('dart_body', [(-1.38, .42), (1.15, .42), (1.78, .6), (1.74, .78), (1.0, .96), (-1.38, 1.0)], 1.42, taper=.88, bev=.16)
    parts = [body]
    parts.append(box('seat', (.92, .82, .14), (0, -.3, 1.0), 'trim', .05))
    parts.append(box('seatback', (.82, .16, .6), (0, -.68, 1.3), 'trim', .06, rot=(.2, 0, 0)))
    # driver: suit, arms on the wheel, helmet with a visor
    parts.append(box('torso', (.62, .4, .62), (0, -.4, 1.36), 'suit', .14, 3))
    parts.append(tube('arms', [(-.3, -.32, 1.52), (-.24, .1, 1.3), (0, .3, 1.36), (.24, .1, 1.3), (.3, -.32, 1.52)], .085, 'suit'))
    parts.append(cyl('wheel', .2, .05, (0, .32, 1.38), 'trim', rot=(math.radians(60), 0, 0), bev=.01, verts=16))
    helmet = ball('helmet', .34, (0, -.32, 1.88), 'helmet', seg=20)
    bm = bmesh.new()
    bm.from_mesh(helmet.data)
    bm.to_mesh(helmet.data)
    bm.free()
    helmet.data.transform(Matrix.Translation(helmet.location))
    helmet.location = (0, 0, 0)
    paint_faces(helmet, [((0, 0, 1.78), (0, 0, 1)), ((0, 0, 1.98), (0, 0, 1))],
                lambda c, n: 'visor' if 1.78 < c.z < 1.98 and n.y > .25 else ('paint' if c.z > 2.1 else None))
    parts.append(helmet)
    for s in (-1, 1):
        parts.append(tube('cage', [(s * .64, .72, .95), (s * .56, -.15, 2.12), (s * .56, -.72, 2.12), (s * .6, -.72, .98)], .07, 'trim'))
        parts.append(tube('cageb', [(s * .56, -.72, 2.12), (s * .45, -1.38, 1.18)], .06, 'trim'))
        parts.append(box('fender_f', (.5, .95, .09), (s * .98, .95, 1.06), 'paint', .04))
        parts.append(box('fender_r', (.7, 1.2, .09), (s * 1.03, -.95, 1.42), 'paint', .04))
        parts.append(tube('strut_f', [(s * .62, .95, .82), (s * .95, .95, 1.03)], .05, 'trim'))
        parts.append(tube('strut_r', [(s * .55, -.95, .95), (s * 1.0, -.95, 1.38)], .05, 'trim'))
        parts.append(cyl('head', .13, .08, (s * .42, 1.8, .78), 'lamp', 'Y', .02, verts=14))
        parts.append(box('tail', (.24, .06, .14), (s * .48, -1.42, .88), 'tail', .02))
        parts.append(cyl('pipe', .08, .55, (s * .3, -1.82, 1.32), 'chrome', rot=(math.radians(55), 0, 0), bev=.02, verts=12))
    parts.append(tube('cagetop', [(-.56, -.15, 2.12), (.56, -.15, 2.12)], .07, 'trim'))
    parts.append(tube('cagetop2', [(-.56, -.72, 2.12), (.56, -.72, 2.12)], .07, 'trim'))
    parts.append(tube('nosebar', [(-.72, 1.95, .55), (.72, 1.95, .55)], .08, 'trim'))
    parts.append(box('engine', (.98, .62, .5), (0, -1.45, 1.02), 'engine', .08))
    parts.append(box('enginetop', (1.02, .66, .07), (0, -1.45, 1.29), 'chrome', .03))
    parts.append(box('wing', (1.5, .4, .06), (0, -1.6, 1.78), 'paint', .03))
    for s in (-1, 1):
        parts.append(tube('wingpost', [(s * .4, -1.5, 1.3), (s * .4, -1.58, 1.76)], .045, 'trim'))
    return join('dart', parts)


def slider():
    W = WHEELS['slider']
    body = slab('slider_body', [(-2.0, .3), (2.0, .3), (2.1, .48), (1.98, .66), (.55, .98), (-1.7, 1.02), (-2.03, .9)], 2.12,
                taper=.92, bev=.15, cut=arches(W, .12))
    cab = slab('slider_cab', [(-1.4, .92), (.6, .92), (-.15, 1.42), (-1.0, 1.45), (-1.48, 1.12)], 1.74, taper=.78, bev=.14)
    paint_faces(cab, cabin_planes(.62, .28, -1.12, 1.0, 1.38), glass_rule(cab, .62, .28, -1.12, 1.0, 1.38))
    parts = [body, cab]
    parts.append(box('splitter', (2.2, .4, .07), (0, 1.95, .33), 'trim', .03))
    parts.append(box('diffuser', (1.9, .3, .14), (0, -1.98, .38), 'trim', .04))
    parts.append(box('ducktail', (1.96, .36, .1), (0, -1.86, 1.03), 'paint', .04, rot=(-.3, 0, 0)))
    for s in (-1, 1):
        parts.append(box('head', (.5, .1, .12), (s * .62, 2.0, .62), 'lamp', .03, rot=(-.35, 0, 0)))
        parts.append(box('tail', (.5, .08, .12), (s * .62, -2.02, .76), 'tail', .03))
        parts.append(box('intake', (.06, .62, .22), (s * 1.03, -.45, .62), 'trim', .03))
        parts.append(box('mirror', (.18, .14, .12), (s * .96, .32, 1.02), 'paint', .04))
        parts.append(box('sill', (.06, 1.5, .1), (s * 1.06, 0, .36), 'trim', .03))
    for s in (-.22, .22):
        parts.append(cyl('pipe', .09, .3, (s, -2.08, .4), 'chrome', 'Y', .02, verts=12))
    return join('slider', parts)


def wheel():
    """One wheel of radius 1 and width 1 along X; the game scales it per car."""
    tyre = cyl('tyre', 1, 1, (0, 0, 0), 'tyre', 'X', bev=.3, seg=3, verts=22)
    rim = cyl('rim', .62, 1.04, (0, 0, 0), 'rim', 'X', bev=.06, seg=1, verts=20)
    hub = cyl('hub', .2, 1.12, (0, 0, 0), 'chrome', 'X', bev=.04, verts=12)
    parts = [tyre, rim, hub]
    for k in range(5):
        a = k / 5 * math.pi * 2
        parts.append(cyl('hole', .1, 1.08, (0, math.cos(a) * .4, math.sin(a) * .4), 'trim', 'X', bev=0, verts=10))
    return join('wheel', parts)


# ---------------------------------------------------------------- props
def crate_parts(s, loc, rotz=0):
    """A slatted wooden crate, s wide, standing on loc."""
    parts = [box('core', (s * .92, s * .92, s * .92), (0, 0, s / 2), 'woodDark', 0)]
    t, h = s * .07, s * .27
    for k in range(3):
        z = s * (.18 + k * .32)
        for ax in range(4):
            a = ax * math.pi / 2
            parts.append(box('plank', (s * .9, t, h), (math.sin(a) * s * .46, math.cos(a) * s * .46, z), 'wood', t * .4, 1, rot=(0, 0, a)))
        parts.append(box('lid', (s * .9, h, t), (0, (k - 1) * s * .31, s * .97), 'wood', t * .4, 1))
    for x in (-1, 1):
        for y in (-1, 1):
            parts.append(box('post', (s * .14, s * .14, s), (x * s * .45, y * s * .45, s / 2), 'wood', s * .03))
    ob = join('crate_tmp', parts)
    ob.data.transform(Matrix.Translation(loc) @ Matrix.Rotation(rotz, 4, 'Z'))
    return ob


def block():
    return box('block', (1, 1, 1), (0, 0, .5), 'block', .055, 3)


def roof():
    ob = slab('roof', [(-.5, 0), (.5, 0), (0, .62)], 1, 'block', bev=.05, seg=3)
    return ob


def cylblock():
    return cyl('cylblock', .5, 1, (0, 0, .5), 'block', 'Z', bev=.05, seg=2, verts=18)


def archblock():
    ob = box('archblock', (1, 2, 1), (0, 0, .5), 'block', 0)
    return bevel_after(subtract(ob, [cutter_cyl(.55, 1.4, (0, 0, 0), 'X', 24)]), .05)


def bevel_after(ob, w):
    bevel(ob, w, 3)
    return bake(ob)


def book():
    """A hardback book 1 long (X), .72 deep (Y) and .15 thick, lying flat."""
    th, cv = .15, .018
    parts = [box('pages', (.96, .69, th - 2 * cv), (.01, 0, th / 2), 'pages', .004, 1)]
    for z in (cv / 2, th - cv / 2):
        parts.append(box('board', (1.0, .74, cv), (0, 0, z), 'cover', .006, 1))
    parts.append(cyl('spine', th / 2, .74, (-.49, 0, th / 2), 'cover', 'Y', bev=0, verts=10))
    return join('book', parts)


def gem():
    bm = bmesh.new()
    n = 8
    top = [bm.verts.new((math.cos(a) * .55, math.sin(a) * .55, .42)) for a in [(k + .5) / n * math.tau for k in range(n)]]
    mid = [bm.verts.new((math.cos(a) * 1, math.sin(a) * 1, 0)) for a in [k / n * math.tau for k in range(n)]]
    tip = bm.verts.new((0, 0, -1.05))
    bm.faces.new(top)
    for k in range(n):
        a, b = mid[k], mid[(k + 1) % n]
        bm.faces.new((a, b, top[k]))
        bm.faces.new((top[k], b, top[(k + 1) % n]))
        bm.faces.new((b, a, tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm('gem', bm, 'gem')


# ---------------------------------------------------------------- export
SHARP = {'gem': 10, 'block': 35, 'roof': 35, 'cylblock': 35, 'archblock': 35, 'book': 40, 'crate': 35}


def export(ob, sharp=40):
    """Triangles per material, as base64 strings: positions as int16 (times q), normals as int8, indices as uint16."""
    me = ob.data
    me.set_sharp_from_angle(angle=math.radians(sharp))
    me.calc_loop_triangles()
    nrm = me.corner_normals
    parts = {}
    for tri in me.loop_triangles:
        name = me.materials[tri.material_index].name if me.materials else 'paint'
        p = parts.setdefault(name, {'map': {}, 'pos': [], 'nor': [], 'idx': []})
        for li in tri.loops:
            v = me.vertices[me.loops[li].vertex_index].co
            n = nrm[li].vector
            # Blender (x, y, z), Z up, nose +Y  ->  game (-x, z, y), Y up, nose +Z
            P = (-v.x, v.z, v.y)
            Nn = (-n.x, n.z, n.y)
            key = (round(P[0], 4), round(P[1], 4), round(P[2], 4), round(Nn[0], 2), round(Nn[1], 2), round(Nn[2], 2))
            i = p['map'].get(key)
            if i is None:
                i = len(p['pos']) // 3
                p['map'][key] = i
                p['pos'] += P
                p['nor'] += Nn
            p['idx'].append(i)
    ext = max(max(abs(c) for c in p['pos']) for p in parts.values()) or 1
    q = ext / 32000
    out = []
    for name, p in sorted(parts.items()):
        nv = len(p['pos']) // 3
        assert nv < 65536, (ob.name, name, nv)
        pos = struct.pack('<%dh' % len(p['pos']), *[int(round(c / q)) for c in p['pos']])
        nor = struct.pack('<%db' % len(p['nor']), *[max(-127, min(127, int(round(c * 127)))) for c in p['nor']])
        idx = struct.pack('<%dH' % len(p['idx']), *p['idx'])
        out.append('{m:%r,p:"%s",n:"%s",i:"%s"}' % (name, base64.b64encode(pos).decode(), base64.b64encode(nor).decode(),
                                                     base64.b64encode(idx).decode()))
    tris = sum(len(p['idx']) for p in parts.values()) // 3
    return '{q:%.8g,parts:[%s]}' % (q, ','.join(out)), tris


def build():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    collection('playroom')
    models = {}
    builders = [('rally', rally), ('hauler', hauler), ('dart', dart), ('slider', slider), ('wheel', wheel),
                ('block', block), ('roof', roof), ('cylblock', cylblock), ('archblock', archblock), ('book', book),
                ('crate', lambda: crate_parts(1, (0, 0, 0))), ('gem', gem)]
    x = 0
    for name, fn in builders:
        ob = fn()
        ob.name = name
        models[name] = ob
        ob.location.x = x  # laid out in a row in the .blend; the export ignores the object's location
        x += 6
    return models


def main():
    models = build()
    lines, total = [], 0
    for name, ob in models.items():
        s, tris = export(ob, SHARP.get(name, 40))
        total += tris
        lines.append('  %s:%s' % (name, s))
        print('%-10s %6d triangles' % (name, tris))
    js = ('// Ledge Rush · Playroom models, made by blender/build_assets.py. Do not edit by hand: change the script and run it again.\n'
          '// Each model is a list of parts, one per material, with base64 int16 positions (times q), int8 normals and uint16 triangles.\n'
          'const MODELS={\n' + ',\n'.join(lines) + '};\n')
    with open(os.path.join(ROOT, 'js', 'models.js'), 'w') as f:
        f.write(js)
    print('total %d triangles, js/models.js %d KB' % (total, len(js) // 1024))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'playroom.blend'), compress=True)
    if '--previews' in sys.argv:
        previews(models)


def previews(models):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    sc.render.resolution_x, sc.render.resolution_y = 520, 360
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.8, 0.65, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    sc.world = w
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4
    sun.data.angle = math.radians(8)
    sun.rotation_euler = (math.radians(40), 0, math.radians(-35))
    COLL.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 50
    COLL.objects.link(cam)
    sc.camera = cam
    floor = box('floor', (400, 400, .1), (0, 0, -.05), 'pages', 0)
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    cars = ['rally', 'hauler', 'dart', 'slider']
    wheels = []
    for name in cars:
        ob = models[name]
        for wx, wy, r, wd in WHEELS[name]:
            wo = bpy.data.objects.new('w', models['wheel'].data)
            wo.location = (ob.location.x + wx, wy, r)
            wo.scale = (wd, r, r)
            COLL.objects.link(wo)
            wheels.append(wo)
    for name in cars + ['crate', 'book', 'block']:
        ob = models[name]
        for o in models.values():
            o.hide_render = o is not ob
        for wo in wheels:
            wo.hide_render = abs(wo.location.x - ob.location.x) > 3
        target = Vector((ob.location.x, 0, .9))
        cam.location = target + Vector((7.5, 8.5, 6.5))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(HERE, 'previews', name + '.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
