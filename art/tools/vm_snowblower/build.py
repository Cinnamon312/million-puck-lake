"""First-person snowblower (tool 3), pushed by its handlebar.
Intent: a chunky orange two-stage snowblower that inhales pucks. Built in camera space around EYE (looking +Y):
handlebar grips at screen (+-0.5, -0.85), machine centred low ahead (0, -0.55). 3 detail levels: (1) housing,
auger bucket, chute, wheels, handlebar + arms, (2) spiral auger blades and impeller inside the bucket, scraper bar,
engine cover with pull-cord, curved discharge chute with deflector, treaded tyres, (3) control bail, two levers,
headlight, fuel cap, bolts. Asymmetry: chute and pull-cord on the right, fuel cap on the left.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, knit_mitten, save_eye, revolve, bez  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "vm_snowblower", "category": "tools", "style": "cozy-winter-sunset", "budget_tris": 6000, "tier": "prop",
        "size_studs": (1.4, 2.8), "intent": "First-person orange snowblower with handlebar and mittens (camera-space viewmodel)",
        "fill_range": (0.1, 0.9), "max_complexity": 12.0, "max_materials": 8, "allow_see_through": True}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
ORANGE, DARK, STEEL, TIRE, MITT, CUFF, SLEEVE, LAMP = range(8)
M = [kit.material("Orange", "#F08A24", rough=0.4), kit.material("Dark", "#2C2E35", rough=0.6), kit.material("Steel", P["metal"], rough=0.35, metal=0.9),
     kit.material("Tire", P["tire"], rough=0.9), kit.material("Mitten", P["mitten_red"], rough=0.95), kit.material("Cuff", P["mitten_cuff"], rough=0.95),
     kit.material("Sleeve", P["zamboni_blue"], rough=0.7), kit.material("Lamp", P["glow_warm"], rough=0.2, emit=2.0)]
EYE = Vector((0, 0, 1.6))
bm = bmesh.new()
def add(mat, fn, *a, **k):
    s = len(bm.faces)
    r = fn(bm, *a, **k)
    tag(bm, s, mat)
    return r
Y0, Z0 = 1.55, 0.55   # machine reference: rear axle line, ground level in view space
# auger bucket: open-front half drum (revolve a C-section around X), side plates, scraper bar
for sx in (-1, 1):
    add(ORANGE, kit.box, Vector((sx * 0.36, Y0 + 0.55, Z0 + 0.22)), (0.03, 0.42, 0.44))
s = len(bm.faces)  # closed C-shaped shell (back half of the drum), 2 cm thick
arc = [(math.pi * 0.5 + math.pi * k / 10) for k in range(11)]
C = Vector((0, Y0 + 0.55, Z0 + 0.22))
def rv(r, a, x):
    return bm.verts.new(C + Vector((x, r * math.cos(a), r * math.sin(a))))
o0, o1, i0, i1 = ([rv(r, a, x) for a in arc] for r, x in ((0.23, -0.35), (0.23, 0.35), (0.21, -0.35), (0.21, 0.35)))
for k in range(10):
    j = k + 1
    bm.faces.new((o0[k], o0[j], o1[j], o1[k]))      # outer skin
    bm.faces.new((i0[k], i1[k], i1[j], i0[j]))      # inner skin
    bm.faces.new((o0[k], i0[k], i0[j], o0[j]))      # left rim
    bm.faces.new((o1[k], o1[j], i1[j], i1[k]))      # right rim
for k in (0, 10):
    bm.faces.new((o0[k], o1[k], i1[k], i0[k]))      # arc ends
tag(bm, s, ORANGE)
add(STEEL, kit.box, Vector((0, Y0 + 0.63, Z0 + 0.02)), (0.74, 0.08, 0.04))      # scraper bar
# spiral auger: two counter-wound helix blades on a shaft + centre impeller
add(STEEL, tube, [Vector((-0.34, Y0 + 0.55, Z0 + 0.22)), Vector((0.34, Y0 + 0.55, Z0 + 0.22))], 0.02, sides=8)
for hand in (-1, 1):  # two counter-wound spirals of flight paddles: they read as the auger and stay clean geometry
    for k in range(12):
        ang = k * 0.62 * hand
        x = hand * (0.06 + 0.024 * k)
        rot = Matrix.Rotation(ang, 3, "X") @ Matrix.Rotation(0.35 * hand, 3, "Z")
        add(STEEL, kit.box, C + Vector((x, 0, 0)) + Matrix.Rotation(ang, 3, "X") @ Vector((0, 0, 0.085)), (0.05, 0.016, 0.13), rot=rot)
add(ORANGE, kit.box, Vector((0, Y0 + 0.5, Z0 + 0.22)), (0.07, 0.2, 0.22))       # impeller paddles
# main housing + engine cover + pull cord + fuel cap
add(ORANGE, kit.box, Vector((0, Y0 + 0.2, Z0 + 0.32)), (0.56, 0.42, 0.36))
add(DARK, kit.box, Vector((0, Y0 + 0.12, Z0 + 0.56)), (0.42, 0.3, 0.16))
add(DARK, kit.box, Vector((0.24, Y0 + 0.1, Z0 + 0.6)), (0.09, 0.05, 0.05))     # pull-cord handle (sunk into the cover)
add(DARK, revolve, [(0.04, 0, 0), (0.04, 0.04, 0)], 8, center=Vector((-0.12, Y0 + 0.18, Z0 + 0.62)), bottom_mat=0, top_mat=0)  # fuel cap
add(LAMP, revolve, [(0.045, 0, 0), (0.04, 0.03, 0)], 10, center=Vector((0, Y0 + 0.41, Z0 + 0.48)), rot=Matrix.Rotation(-math.pi / 2, 3, "X"), bottom_mat=0, top_mat=0)
# discharge chute: curved tube up and out to the right, with a deflector cap
path = bez((0.18, Y0 + 0.42, Z0 + 0.4), (0.22, Y0 + 0.5, Z0 + 0.9), (0.42, Y0 + 0.62, Z0 + 0.95), 7)
add(ORANGE, tube, path, 0.075, sides=10)
add(DARK, kit.box, Vector((0.48, Y0 + 0.64, Z0 + 0.98)), (0.16, 0.16, 0.04), rot=Matrix.Rotation(-0.4, 3, "Y"))
# wheels with chunky tread
for sx in (-1, 1):
    add(TIRE, revolve, [(0.12, -0.05, 0), (0.17, -0.05, 0), (0.18, 0, 0), (0.17, 0.05, 0), (0.12, 0.05, 0)], 16,
        center=Vector((sx * 0.33, Y0, Z0 + 0.18)), rot=Matrix.Rotation(math.pi / 2, 3, "Y"), bottom_mat=0, top_mat=0,
        rfn=lambda j, i: 1.07 if (j == 2 and i % 2) else 1.0)
    add(STEEL, revolve, [(0.07, 0.05, 0), (0.05, 0.07, 0)], 8, center=Vector((sx * 0.33, Y0, Z0 + 0.18)), rot=Matrix.Rotation(sx * math.pi / 2, 3, "Y"), bottom_mat=0, top_mat=0)
# handlebar: two rails rising back toward the player, a loop across, control bail, levers
L, R = Vector((-0.42, 0.75, 1.1)), Vector((0.42, 0.75, 1.1))
for sx, top in ((-1, L), (1, R)):
    add(DARK, tube, [Vector((sx * 0.25, Y0 + 0.05, Z0 + 0.35)), Vector((sx * 0.35, Y0 - 0.4, Z0 + 0.5)), top], 0.02, sides=8)
add(DARK, tube, bez(L, (L + R) / 2 + Vector((0, -0.12, 0.05)), R, 9), 0.022, sides=8)
add(STEEL, tube, bez(L + Vector((0.05, 0.06, -0.03)), (L + R) / 2 + Vector((0, -0.02, 0.0)), R + Vector((-0.05, 0.06, -0.03)), 9), 0.012, sides=6)
add(DARK, kit.box, Vector((0, 1.15, 1.04)), (0.72, 0.09, 0.05))                          # dash plate bridging both rails
add(STEEL, tube, [Vector((-0.1, 1.15, 1.05)), Vector((-0.07, 1.12, 1.14))], 0.016, sides=6)   # throttle lever
add(STEEL, tube, [Vector((0.12, 1.15, 1.05)), Vector((0.1, 1.12, 1.15))], 0.016, sides=6)     # chute lever
knit_mitten(bm, L, Vector((0.25, -1, -0.45)), MITT, CUFF, SLEEVE, size=1.25, seed=3, sleeve_len=0.7)
knit_mitten(bm, R, Vector((-0.25, -1, -0.45)), MITT, CUFF, SLEEVE, size=1.25, seed=9, sleeve_len=0.7)
E = {"bevel": 0.006, "bevel_angle": 60}
kit.split_by_material(bm, [("Orange", M[0], {**E, "smooth": 35}), ("Dark", M[1], {**E, "smooth": 35}), ("Steel", M[2], {**E, "smooth": 35}),
                           ("Tire", M[3], {"bevel": 0.006, "bevel_angle": 60, "smooth": 40}), ("Mitten", M[4], {"smooth": 60}),
                           ("Cuff", M[5], {"bevel": 0.006, "bevel_angle": 60, "smooth": 50}), ("Sleeve", M[6], {"bevel": 0.01, "bevel_angle": 60, "smooth": 50}),
                           ("Lamp", M[7], {"bevel": 0.004, "bevel_angle": 60})], col)
save_eye(col, EYE, HERE, SPEC["id"])
rep = kit.publish(col, SPEC, HERE)
