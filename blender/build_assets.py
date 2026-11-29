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


def arches(wheels, grow=0.12, width=None):
    """Cutters for the wheel arches. With a width, one through the whole body; without, one per side, only as deep as the tyre."""
    if width:
        return [cutter_cyl(r + grow, width, (x, y, r)) for x, y, r, w in wheels]
    return [cutter_cyl(r + grow, w + .5, (x + math.copysign(.25, x), y, r)) for x, y, r, w in wheels]


# ---------------------------------------------------------------- cars
# wheels: (x, y, radius, width) in Blender coordinates. They must match `wp` for that car in js/cars.js.
WHEELS = {
    'rally': [(-1.0, 1.22, .6, .5), (1.0, 1.22, .6, .5), (-1.0, -1.22, .6, .5), (1.0, -1.22, .6, .5)],
    'hauler': [(-1.18, 1.45, .78, .62), (1.18, 1.45, .78, .62), (-1.18, -1.45, .78, .62), (1.18, -1.45, .78, .62)],
    'dart': [(-.98, .98, .54, .44), (.98, .98, .54, .44), (-1.02, -.95, .72, .62), (1.02, -.95, .72, .62)],
    'slider': [(-1.04, 1.32, .52, .44), (1.04, 1.32, .52, .44), (-1.06, -1.3, .58, .6), (1.06, -1.3, .58, .6)],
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


def loft(name, stations, mat='paint', levels=2, crease=(.8, .7, .55, .45)):
    """A smooth one-piece body: cross-sections along the car, joined and rounded with a subdivision surface.
    Each station is (y, z bottom, half-width at the bottom, z of the belt line, half-width at the belt, z top, half-width at the top)."""
    bm = bmesh.new()
    rings = []
    for y, zb, wb, zl, wl, zt, wt in stations:
        pts = [(0, zb), (wb, zb), (wl, zl), (wt, zt), (0, zt), (-wt, zt), (-wl, zl), (-wb, zb)]
        rings.append([bm.verts.new((x, y, z)) for x, z in pts])
    n = 8
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # creases keep the toy's flat sides, bonnet and roof while still rounding every edge
    cr = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    along = {1: crease[0], 7: crease[0], 2: crease[1], 6: crease[1], 3: crease[2], 5: crease[2]}
    for a, b in zip(rings, rings[1:]):
        for k, c in along.items():
            e = bm.edges.get((a[k], b[k]))
            if e:
                e[cr] = c
    for ring in (rings[0], rings[-1]):
        for k in range(n):
            e = bm.edges.get((ring[k], ring[(k + 1) % n]))
            if e:
                e[cr] = crease[3]
    ob = obj_from_bm(name, bm, mat)
    m = ob.modifiers.new('sub', 'SUBSURF')
    m.levels = m.render_levels = levels
    bake(ob)
    return ob


def wheel_wells(ob, wheels, grow):
    """Cut round wheel arches and paint the inside of each one dark."""
    subtract(ob, arches(wheels, grow))

    def rule(c, n):
        for x, y, r, w in wheels:
            d = math.hypot(c.y - y, c.z - r)
            if d < r + grow + .03 and abs(n.x) < .7 and abs(c.x) > abs(x) - w / 2 - .3 and (n.y * (c.y - y) + n.z * (c.z - r)) / (d or 1) < -.3:
                return 'trim'
        return None
    return paint_faces(ob, [], rule)


def windows(ob, y_front, y_back, z_lo, z_hi, x_in, ws=None, rw=None):
    """Glass on a one-piece body: side windows between the pillars, and a windscreen and rear window inside x_in.
    ws / rw: (y_lo, y_hi) ranges of the windscreen and the rear window."""
    planes = [((0, 0, z_lo), (0, 0, 1)), ((0, 0, z_hi), (0, 0, 1)), ((0, y_front, 0), (0, 1, 0)), ((0, y_back, 0), (0, 1, 0)),
              ((x_in, 0, 0), (1, 0, 0)), ((-x_in, 0, 0), (1, 0, 0))]

    def rule(c, n):
        if not (z_lo < c.z < z_hi):
            return None
        if abs(n.x) > .55 and y_back < c.y < y_front:
            return 'glass'
        if abs(c.x) < x_in and n.z < .93:
            if ws and ws[0] < c.y < ws[1] and n.y > .15:
                return 'glass'
            if rw and rw[0] < c.y < rw[1] and n.y < -.15:
                return 'glass'
        return None
    return paint_faces(ob, planes, rule)


def lamp_pair(parts, y, z, x, r, mat='lamp', facing=1):
    for s in (-1, 1):
        parts.append(cyl('lamp', r, .12, (s * x, y, z), mat, 'Y', .03, verts=18))


def rally():
    """A boxy little rally saloon: long bonnet, upright glasshouse, short boot, twin stripes and a roof light pod."""
    W = WHEELS['rally']
    body = loft('rally_body', [
        (2.0, .42, .86, .66, .95, .92, .88),
        (1.86, .3, 1.0, .68, 1.06, 1.0, .98),
        (1.0, .3, 1.02, .7, 1.07, 1.08, 1.0),
        (.5, .3, 1.02, .72, 1.07, 1.12, .98),
        (.02, .3, 1.02, .72, 1.06, 1.9, .8),
        (-.98, .3, 1.02, .72, 1.06, 1.92, .8),
        (-1.38, .3, 1.02, .72, 1.06, 1.2, .98),
        (-1.86, .3, 1.0, .7, 1.05, 1.16, .96),
        (-2.0, .42, .86, .66, .94, 1.04, .86)])
    wheel_wells(body, W, .08)
    pl, rule = stripes([(.1, .3)])
    paint_faces(body, pl, lambda c, n: rule(c, n) if c.z > .9 else None)
    windows(body, .28, -1.02, 1.2, 1.78, .64, ws=(.0, .62), rw=(-1.5, -.9))  # after the stripes, so the glass stays clear
    parts = [body]
    parts.append(box('bumper_f', (2.12, .3, .26), (0, 1.95, .46), 'trim', .12, 3))
    parts.append(box('bumper_r', (2.12, .3, .26), (0, -1.95, .46), 'trim', .12, 3))
    parts.append(box('grille', (.9, .08, .18), (0, 2.0, .76), 'trim', .04))
    lamp_pair(parts, 2.0, .78, .66, .17)
    for s in (-1, 1):
        parts.append(box('tail', (.42, .08, .18), (s * .64, -2.0, .86), 'tail', .04))
        parts.append(box('mirror', (.2, .16, .14), (s * 1.02, .42, 1.2), 'paint', .06))
        parts.append(box('flap', (.34, .05, .3), (s * .98, -1.86, .38), 'trim', .02))
    parts.append(box('roofpod', (1.16, .28, .14), (0, -.05, 1.98), 'trim', .06))
    for k in range(4):
        parts.append(cyl('roofl', .11, .1, (-.42 + k * .28, .1, 2.0), 'lamp', 'Y', .03, verts=16))
    parts.append(cyl('pipe', .09, .4, (-.62, -2.0, .36), 'chrome', 'Y', .02, verts=12))
    return join('rally', parts)


def hauler():
    """A chunky pickup: rounded cab, tall bonnet, open bed with a crate, bull bar and roof lights."""
    W = WHEELS['hauler']
    body = loft('hauler_body', [
        (2.4, .58, 1.04, .95, 1.12, 1.4, 1.02),
        (2.26, .5, 1.14, .98, 1.2, 1.6, 1.12),
        (1.15, .5, 1.15, 1.0, 1.2, 1.68, 1.12),
        (.72, .5, 1.15, 1.02, 1.2, 2.66, 1.0),
        (-.08, .5, 1.15, 1.02, 1.2, 2.7, 1.0),
        (-.22, .5, 1.15, 1.02, 1.2, 2.62, 1.04),
        (-.36, .5, 1.15, 1.02, 1.2, 1.86, 1.16),
        (-2.25, .5, 1.15, 1.02, 1.2, 1.84, 1.16),
        (-2.4, .58, 1.04, .98, 1.12, 1.74, 1.06)])
    subtract(body, [box('bedcut', (2.04, 1.86, 2), (0, -1.33, 2.28), 'trim', 0)])
    wheel_wells(body, W, .1)
    windows(body, .55, -.05, 1.86, 2.5, .86, ws=(.55, 1.2), rw=(-.4, -.05))
    parts = [body]
    parts.append(box('bedfloor', (2.0, 1.84, .06), (0, -1.33, 1.3), 'woodDark', .02))
    lamp_pair(parts, 2.42, 1.22, .78, .2)
    for s in (-1, 1):
        parts.append(box('tail', (.3, .08, .3), (s * .9, -2.42, 1.4), 'tail', .04))
        parts.append(box('step', (.22, 1.5, .1), (s * 1.24, .3, .62), 'trim', .04))
        parts.append(box('mirror', (.14, .24, .24), (s * 1.24, .62, 2.0), 'trim', .06))
    parts.append(box('grille', (1.3, .08, .44), (0, 2.43, 1.1), 'chrome', .05))
    for k in (-1, 0, 1):
        parts.append(box('slat', (1.2, .06, .05), (0, 2.47, 1.1 + k * .13), 'trim', 0))
    parts.append(tube('bull1', [(-1.0, 2.62, .72), (1.0, 2.62, .72)], .08, 'trim'))
    parts.append(tube('bull2', [(-.9, 2.62, 1.3), (.9, 2.62, 1.3)], .07, 'trim'))
    for s in (-.62, .62):
        parts.append(tube('bullv', [(s, 2.42, .6), (s, 2.62, .7), (s, 2.62, 1.34), (s, 2.42, 1.44)], .07, 'trim'))
    parts.append(box('bumper_r', (2.4, .24, .24), (0, -2.42, .62), 'trim', .1, 3))
    parts.append(box('roofbar', (1.6, .24, .14), (0, .3, 2.76), 'trim', .06))
    for k in range(4):
        parts.append(cyl('roofl', .12, .1, (-.54 + k * .36, .45, 2.78), 'lamp', 'Y', .03, verts=16))
    parts.append(cyl('stack', .1, 1.75, (-.92, -.5, 2.2), 'chrome', 'Z', .02, verts=12))
    parts.append(cyl('stacktop', .13, .1, (-.92, -.5, 3.1), 'trim', 'Z', .02, verts=12))
    parts.append(crate_parts(.9, (-.08, -1.25, 1.33), .12))
    return join('hauler', parts)


def fender(name, x, y, r, width, mat='paint', arc=150):
    """A curved mudguard over a wheel: part of a tube around the wheel, a little bigger than the tyre."""
    bm = bmesh.new()
    n = 16
    ring_o, ring_i = [], []
    a0 = math.radians(90 - arc / 2)
    for k in range(n + 1):
        a = a0 + math.radians(arc) * k / n
        for lst, rr in ((ring_o, r + .2), (ring_i, r + .12)):
            lst.append([bm.verts.new((x + s * width / 2, y + math.cos(a) * rr, r + math.sin(a) * rr)) for s in (-1, 1)])
    for k in range(n):
        o0, o1, i0, i1 = ring_o[k], ring_o[k + 1], ring_i[k], ring_i[k + 1]
        bm.faces.new((o0[0], o1[0], o1[1], o0[1]))
        bm.faces.new((i0[1], i1[1], i1[0], i0[0]))
        bm.faces.new((o0[0], i0[0], i1[0], o1[0]))
        bm.faces.new((o1[1], i1[1], i0[1], o0[1]))
    for e in (0, n):
        o, i = ring_o[e], ring_i[e]
        bm.faces.new((o[0], o[1], i[1], i[0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, mat)
    bevel(ob, .03, 2)
    return bake(ob)


def dart():
    """An open dune buggy: a rounded tub, roll cage, driver in a helmet, big rear tyres, mudguards and a wing."""
    W = WHEELS['dart']
    body = loft('dart_body', [
        (1.92, .5, .42, .62, .48, .74, .42),
        (1.4, .44, .62, .62, .7, .95, .62),
        (.5, .42, .7, .62, .76, 1.04, .7),
        (-.9, .42, .72, .62, .76, 1.08, .72),
        (-1.45, .46, .62, .62, .68, 1.0, .6)])
    subtract(body, [box('cockpit', (1.08, 1.2, 1.2), (0, -.3, 1.5), 'trim', 0)])
    parts = [body]
    parts.append(box('seat', (.9, .9, .1), (0, -.35, .96), 'trim', .04))
    parts.append(box('seatback', (.8, .16, .62), (0, -.78, 1.28), 'trim', .07, rot=(.2, 0, 0)))
    parts.append(box('torso', (.6, .4, .6), (0, -.48, 1.34), 'suit', .16, 3))
    parts.append(tube('arms', [(-.3, -.4, 1.5), (-.24, .05, 1.28), (0, .28, 1.32), (.24, .05, 1.28), (.3, -.4, 1.5)], .09, 'suit'))
    parts.append(cyl('wheel', .2, .05, (0, .3, 1.36), 'trim', rot=(math.radians(60), 0, 0), bev=.01, verts=16))
    helmet = ball('helmet', .34, (0, -.4, 1.86), 'helmet', seg=20)
    helmet.data.transform(Matrix.Translation(helmet.location))
    helmet.location = (0, 0, 0)
    paint_faces(helmet, [((0, 0, 1.76), (0, 0, 1)), ((0, 0, 1.96), (0, 0, 1))],
                lambda c, n: 'visor' if 1.76 < c.z < 1.96 and n.y > .25 else ('paint' if c.z > 2.08 else None))
    parts.append(helmet)
    for s in (-1, 1):
        parts.append(tube('cage', [(s * .62, .62, .98), (s * .56, -.1, 2.14), (s * .56, -.8, 2.14), (s * .6, -.8, 1.0)], .07, 'trim'))
        parts.append(tube('cageb', [(s * .56, -.8, 2.14), (s * .45, -1.42, 1.2)], .06, 'trim'))
        parts.append(tube('strut_f', [(s * .6, .95, .7), (s * .98, .95, .5)], .06, 'trim'))
        parts.append(tube('strut_r', [(s * .6, -.95, .78), (s * 1.02, -.95, .66)], .07, 'trim'))
        parts.append(cyl('head', .14, .1, (s * .4, 1.86, .76), 'lamp', 'Y', .03, verts=16))
        parts.append(box('tail', (.24, .06, .14), (s * .46, -1.46, .86), 'tail', .02))
        parts.append(cyl('pipe', .08, .55, (s * .3, -1.82, 1.32), 'chrome', rot=(math.radians(55), 0, 0), bev=.02, verts=12))
    for x, y, r, w in W:
        parts.append(fender('fender', x, y, r, w + .14, arc=130 if y > 0 else 150))
    parts.append(tube('cagetop', [(-.56, -.1, 2.14), (.56, -.1, 2.14)], .07, 'trim'))
    parts.append(tube('cagetop2', [(-.56, -.8, 2.14), (.56, -.8, 2.14)], .07, 'trim'))
    parts.append(tube('nosebar', [(-.7, 2.02, .55), (.7, 2.02, .55)], .08, 'trim'))
    parts.append(box('engine', (.96, .62, .5), (0, -1.5, 1.0), 'engine', .1, 3))
    parts.append(box('enginetop', (1.0, .66, .07), (0, -1.5, 1.27), 'chrome', .03))
    parts.append(box('wing', (1.56, .46, .07), (0, -1.66, 1.86), 'paint', .03, rot=(-.12, 0, 0)))
    for s in (-1, 1):
        parts.append(box('wingend', (.06, .5, .26), (s * .78, -1.66, 1.82), 'paint', .02))
        parts.append(tube('wingpost', [(s * .4, -1.52, 1.25), (s * .4, -1.62, 1.84)], .045, 'trim'))
    return join('dart', parts)


def slider():
    """A low wedge sports car: long sloping nose, low glass canopy, flat engine deck and a ducktail."""
    W = WHEELS['slider']
    body = loft('slider_body', [
        (2.1, .3, .8, .38, .9, .44, .82),
        (1.94, .26, .98, .4, 1.05, .52, .96),
        (.8, .26, 1.03, .5, 1.08, .8, 1.0),
        (.12, .26, 1.03, .52, 1.08, 1.3, .7),
        (-.7, .26, 1.03, .54, 1.08, 1.33, .72),
        (-1.45, .26, 1.03, .56, 1.08, 1.0, .98),
        (-1.92, .28, 1.0, .58, 1.06, 1.04, .98),
        (-2.06, .36, .9, .55, .96, .98, .9)])
    wheel_wells(body, W, .08)
    windows(body, .08, -.95, .9, 1.27, .6, ws=(.1, .85), rw=(-1.45, -.65))
    parts = [body]
    parts.append(box('splitter', (2.1, .36, .07), (0, 1.98, .3), 'trim', .03))
    parts.append(box('diffuser', (1.9, .3, .16), (0, -2.02, .38), 'trim', .05))
    for s in (-1, 1):
        parts.append(box('head', (.52, .1, .12), (s * .6, 2.02, .56), 'lamp', .04, rot=(-.4, 0, 0)))
        parts.append(box('tail', (.56, .08, .12), (s * .58, -2.07, .82), 'tail', .04))
        parts.append(box('intake', (.06, .6, .24), (s * 1.06, -.75, .66), 'trim', .04))
        parts.append(box('mirror', (.2, .14, .12), (s * .98, .2, 1.06), 'paint', .05))
    for s in (-.22, .22):
        parts.append(cyl('pipe', .09, .3, (s, -2.1, .42), 'chrome', 'Y', .02, verts=12))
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
        cam.location = target + Vector((8.2, 6.2, 3.6))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(HERE, 'previews', name + '.png')
        bpy.ops.render.render(write_still=True)
    lineup(models, cam, sc)


def lineup(models, cam, sc):
    """The four cars in their player colours on wooden plinths, like the lobby cards."""
    for o in COLL.objects:
        o.hide_render = True
    cols = {'rally': (.75, .04, .03, 1), 'hauler': (.03, .2, .75, 1), 'dart': (.95, .62, .02, 1), 'slider': (.03, .5, .1, 1)}
    for k, name in enumerate(['rally', 'hauler', 'dart', 'slider']):
        x0 = (k - 1.5) * 6.2
        ob = bpy.data.objects.new(name + '_lineup', models[name].data.copy())
        ob.location = (x0, 0, .36)
        COLL.objects.link(ob)
        m = bpy.data.materials['paint'].copy()
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = cols[name]
        for i, sl in enumerate(ob.data.materials):
            if sl and sl.name == 'paint':
                ob.data.materials[i] = m
            if sl and sl.name == 'rim' and name == 'dart':
                ob.data.materials[i] = m
        for wx, wy, r, wd in WHEELS[name]:
            wo = bpy.data.objects.new('w', models['wheel'].data)
            wo.location = (x0 + wx, wy, r + .36)
            wo.scale = (wd, r, r)
            COLL.objects.link(wo)
        plinth = cyl('plinth', 2.7, .36, (x0, 0, .18), 'wood', 'Z', bev=.08, seg=3, verts=40)
        plinth.hide_render = False
    sc.render.resolution_x, sc.render.resolution_y = 1200, 420
    cam.data.lens = 50
    cam.location = Vector((-3, 31, 10.5))
    cam.rotation_euler = (Vector((0, 0, 1.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(HERE, 'previews', 'lineup.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
