"""Shared Blender helpers for Million Puck Lake assets (on top of ~/RobloxAssetLibrary/tools/assetkit.py).
Run any asset: "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python build.py
Exports land in <asset>/export/<id>.glb; `node art/sync.mjs` copies them to public/models/.
Units: 1 Blender unit = 1 metre in the game. Front = +Y (three.js -Z)."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.expanduser("~"), "RobloxAssetLibrary", "tools"))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
import assetkit as kit  # noqa: E402,F401


def revolve(bm, profile, steps, center=(0, 0, 0), rot=None, bottom_mat=None, top_mat=None, rfn=None, closed=False):
    """Closed solid of revolution. profile: [(r, z, mat)] from the bottom cap out and up to the top cap; the band
    between point i and i+1 gets mat of point i. bottom_mat/top_mat: ngon caps on the first/last ring (None = open).
    rfn(ring_index, step) -> radius multiplier (knurling, scallops). closed=True: the profile is a loop (rings, tyres
    with a hollow, steering wheels): the last point joins back to the first."""
    rings = []
    for j, (r, z, _) in enumerate(profile):
        ring = []
        for i in range(steps):
            a = 2 * math.pi * i / steps
            k = rfn(j, i) if rfn else 1.0
            p = Vector((r * k * math.cos(a), r * k * math.sin(a), z))
            if rot is not None:
                p = rot @ p
            ring.append(bm.verts.new(Vector(center) + p))
        rings.append(ring)
    for j in range(len(rings) if closed else len(rings) - 1):
        a, b = rings[j], rings[(j + 1) % len(rings)]
        for i in range(steps):
            k = (i + 1) % steps
            f = bm.faces.new((a[i], a[k], b[k], b[i]))
            f.material_index = profile[j][2]
    if bottom_mat is not None:
        bm.faces.new(list(reversed(rings[0]))).material_index = bottom_mat
    if top_mat is not None:
        bm.faces.new(rings[-1]).material_index = top_mat
    return rings


def tube(bm, path, radius, sides=8, rfn=None, caps=True, mat=0):
    """Round tube along a polyline (hoses, handles, rails). rfn(t) -> radius multiplier along the path."""
    rings, n, s = [], len(path), None
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(i + 1, n - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
        if s is None:
            s, s2, _ = kit.frame(t)
        else:  # carry the frame along the path (parallel transport): no flip when the path passes vertical
            s = (s - t * s.dot(t)).normalized()
            s2 = t.cross(s)
        r = radius * (rfn(i / (n - 1)) if rfn else 1)
        rings.append([bm.verts.new(p + (s * math.cos(2 * math.pi * k / sides) + s2 * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            bm.faces.new((a[k], a[j], b[j], b[k])).material_index = mat
    if caps:
        bm.faces.new(list(reversed(rings[0]))).material_index = mat
        bm.faces.new(rings[-1]).material_index = mat
    return rings


def bez(p0, p1, p2, n):
    """Quadratic Bezier points (smooth curves for hoses, stick blades)."""
    p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
    return [(1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2 for t in (i / (n - 1) for i in range(n))]


def mitten(bm, at, direction, size=1.0, seed=0, thumb_side=1):
    """Chunky knit mitten wrapped around a handle at `at`, pointing along `direction`: palm blob + thumb + cuff.
    Returns (hand bmesh verts added to bm, cuff rings) - hand and cuff are both added to bm (caller splits by mat)."""
    s, s2, d = kit.frame(direction)
    c = Vector(at)
    kit.rock(bm, c, 0.075 * size, scale=(1.05, 1.0, 1.25), seed=seed, subdiv=2, amp=0.08)
    kit.rock(bm, c + s * thumb_side * 0.06 * size + d * 0.03 * size, 0.032 * size, scale=(1, 1, 1.4), seed=seed + 1, subdiv=1, amp=0.05)
    return c - d * 0.085 * size


def split(bm, col, parts):
    """kit.split_by_material with defaults: parts = [(name, material, kwargs)]."""
    return kit.split_by_material(bm, parts, col)


def tag(bm, start, mat):
    """Set material_index on every face added to bm since len(bm.faces) was `start`."""
    bm.faces.ensure_lookup_table()
    for f in bm.faces[start:]:
        f.material_index = mat


def knit_mitten(bm, at, arm, hand_mat, cuff_mat, sleeve_mat=None, size=1.0, seed=0, sleeve_len=0.45):
    """First-person arm gripping a handle at `at`. arm: direction from the hand back toward the player's body.
    Layers: (1) a shaped mitten pouch (flat oval section, rounded fingertip end) + a curved thumb on the inner side,
    (2) a cream knit band with a zig-zag edge across the back of the hand, a ribbed knit cuff with a rolled top,
    (3) a quilted puffer-jacket sleeve: 5 stitched baffles that swell between seams, tapering to the wrist, plus a
    reflective band. Everything overlaps its neighbour so the gate sees one grounded arm."""
    arm = Vector(arm).normalized()
    s0, s1, _ = kit.frame(arm)
    c, z = Vector(at), size
    h = size * 1.25                                           # mitten scale: chunky enough to read at a glance
    fwd = Matrix((s0, -s1, -arm)).transposed()                # local +z runs from the wrist toward the fingertips
    back = Matrix((s0, s1, arm)).transposed()                 # local +z runs up the arm
    oval = lambda j, i: 1.0 / math.sqrt(math.cos(2 * math.pi * i / 16) ** 2 + (math.sin(2 * math.pi * i / 16) / 0.66) ** 2)
    wrist = c + arm * 0.065 * z
    st = len(bm.faces)                                         # mitten pouch
    revolve(bm, [(0.046 * h, 0, 0), (0.058 * h, 0.03 * h, 0), (0.064 * h, 0.07 * h, 0), (0.062 * h, 0.1 * h, 0), (0.05 * h, 0.125 * h, 0),
                 (0.03 * h, 0.14 * h, 0), (0.008 * h, 0.146 * h, 0)], 16, center=wrist, rot=fwd, bottom_mat=0, top_mat=0, rfn=oval)
    side = s0 if s0.x * c.x < 0 else -s0                       # thumb on the inner side (toward the middle of the view)
    t0 = wrist - arm * 0.03 * h + side * 0.04 * h
    tp = bez(t0, t0 + side * 0.035 * h - arm * 0.035 * h, c + side * 0.045 * h - arm * 0.06 * h, 7)
    tube(bm, tp, 0.021 * h, sides=8, rfn=lambda t: 1.0 - 0.15 * t)
    kit.rock(bm, tp[-1], 0.019 * h, seed=seed, subdiv=1, amp=0.0)  # rounded thumb tip
    tag(bm, st, hand_mat)
    st = len(bm.faces)                                         # knit band with a zig-zag edge
    revolve(bm, [(0.058 * h, 0.018 * h, 0), (0.0615 * h, 0.026 * h, 0), (0.0615 * h, 0.042 * h, 0), (0.06 * h, 0.05 * h, 0)], 16,
            center=wrist, rot=fwd, bottom_mat=0, top_mat=0, rfn=lambda j, i: oval(j, i) * (1.0 + 0.05 * (j in (1, 2)) * (i % 2)))
    revolve(bm, [(0.044 * z, -0.006 * z, 0), (0.054 * z, 0.0, 0), (0.056 * z, 0.035 * z, 0), (0.062 * z, 0.045 * z, 0), (0.064 * z, 0.06 * z, 0),
                 (0.054 * z, 0.068 * z, 0)], 16, center=wrist - arm * 0.004 * z, rot=back, bottom_mat=0, top_mat=0,
            rfn=lambda j, i: 1.0 + (0.07 if i % 2 else 0.0) * (j in (1, 2)))  # ribbed cuff, rolled top
    tag(bm, st, cuff_mat)
    if sleeve_mat is None:
        return
    L, base = sleeve_len, wrist + arm * 0.05 * z
    prof = []
    for k in range(11):                                        # 5 baffles: seam, swell, seam ...
        f = k / 10
        r = (0.06 + 0.035 * f) * z * (1.0 if k % 2 == 0 else 1.17)
        prof.append((r, L * f, 0))
    st = len(bm.faces)
    revolve(bm, prof, 14, center=base, rot=back, bottom_mat=0, top_mat=0)
    tag(bm, st, sleeve_mat)
    st = len(bm.faces)                                         # reflective band between baffles 1 and 2
    rb = 0.06 + 0.035 * 0.25
    revolve(bm, [(rb * 0.95 * z, L * 0.22, 0), (rb * 1.2 * z, L * 0.235, 0), (rb * 1.2 * z, L * 0.265, 0), (rb * 0.95 * z, L * 0.28, 0)], 14,
            center=base, rot=back, bottom_mat=0, top_mat=0)
    tag(bm, st, cuff_mat)


def export_rig(parts, mats, path, bevel=0.006):
    """Characters: parts = [(name, bm, joint, parent_name|None)] -> one object per body part, origin at its joint,
    parented into a hierarchy, exported as one GLB (three.js animates the joints; Stage 2 ragdolls use the parts)."""
    import bpy
    col = bpy.data.collections.new("rig")
    bpy.context.scene.collection.children.link(col)
    obs = {}
    for name, bm, joint, parent in parts:
        b = bm.copy()
        bmesh.ops.translate(b, verts=b.verts, vec=-Vector(joint))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        me = bpy.data.meshes.new(name)
        b.to_mesh(me)
        b.free()
        for m in mats:
            me.materials.append(m)
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(40))
        ob = bpy.data.objects.new(name, me)
        col.objects.link(ob)
        bv = ob.modifiers.new("bevel", "BEVEL")
        bv.width, bv.limit_method, bv.angle_limit = bevel, "ANGLE", math.radians(50)
        obs[name] = (ob, Vector(joint), parent)
    for name, (ob, joint, parent) in obs.items():
        ob.location = joint - obs[parent][1] if parent else joint
        if parent:
            ob.parent = obs[parent][0]
    bpy.ops.object.select_all(action="DESELECT")
    for ob, _, _ in obs.values():
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)


def save_eye(col, eye, asset_dir, aid):
    """Viewmodels are built around a virtual eye (Blender coords, looking +Y). kit.publish grounds the asset, so
    record where that eye ends up, in three.js axes (x, z, -y): the game puts the camera exactly there."""
    import json
    obs = [o for o in col.objects if o.type == "MESH"]
    pts = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
    lo = Vector([min(p[k] for p in pts) for k in range(3)])
    hi = Vector([max(p[k] for p in pts) for k in range(3)])
    e = Vector(eye) + Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))  # same shift as kit.ground
    os.makedirs(os.path.join(asset_dir, "export"), exist_ok=True)
    with open(os.path.join(asset_dir, "export", aid + ".eye.json"), "w") as f:
        json.dump([round(e.x, 4), round(e.z, 4), round(-e.y, 4)], f)
