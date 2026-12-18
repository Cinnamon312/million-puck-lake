"""First-person snow shovel (tool 2), held in knit mittens.
Intent: a sturdy aluminium snow shovel. Built in camera space around EYE (looking +Y, 75 deg vfov, 1.25 aspect):
scoop centred low in the view (screen 0, -0.5), D-grip bottom-right (0.72, -0.85). 3 detail levels: (1) scoop +
shaft + D-grip + arms, (2) scoop with back and side walls, raised ribs, steel socket collar, (3) dark wear strip on
the front lip, rivets on the socket, ribbed cuffs. Asymmetry: hands at different heights, the shaft enters off-axis.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, knit_mitten, save_eye, revolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "vm_shovel", "category": "tools", "style": "cozy-winter-sunset", "budget_tris": 5000, "tier": "prop",
        "size_studs": (1.2, 2.4), "intent": "First-person aluminium snow shovel in knit mittens (camera-space viewmodel)",
        "fill_range": (0.05, 0.9), "max_complexity": 12.0, "max_materials": 8}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
ALU, STEEL, WOOD, GRIP, MITT, CUFF, SLEEVE, WEAR = range(8)
M = [kit.material("Aluminium", "#C3CCD8", rough=0.35, metal=0.8), kit.material("Steel", P["metal"], rough=0.4, metal=0.9),
     kit.material("Wood", "#C8995A", rough=0.6), kit.material("Grip", "#26272C", rough=0.7), kit.material("Mitten", P["mitten_red"], rough=0.95),
     kit.material("Cuff", P["mitten_cuff"], rough=0.95), kit.material("Sleeve", P["zamboni_blue"], rough=0.7), kit.material("Wear", "#5E6674", rough=0.5, metal=0.8)]
EYE = Vector((0, 0, 1.6))
SCOOP = Vector((0.0, 1.75, 0.92))      # centre of the scoop's back edge
GRIPC = Vector((0.55, 0.72, 1.1))      # D-grip crossbar
bm = bmesh.new()
W, Dp = 0.52, 0.42                     # scoop width, depth (front-back)
tilt = Matrix.Rotation(-0.25, 3, "X")  # scoop lip tips down toward the ice
def sp(x, y, z):
    return SCOOP + tilt @ Vector((x, y, z))
def boxs(c, size, mat):
    s = len(bm.faces)
    kit.box(bm, sp(*c), size, rot=tilt)
    tag(bm, s, mat)
boxs((0, Dp / 2 + 0.004, 0.001), (W - 0.004, Dp, 0.012), ALU)    # scoop floor (overlaps the walls: no shared verts)
boxs((0, 0.003, 0.068), (W, 0.014, 0.146), ALU)                # back wall
for sx in (-1, 1):                                              # side walls, tapering toward the lip
    s = len(bm.faces)
    out = [(0.0, 0.0), (Dp, 0.0), (Dp, 0.025), (0.0, 0.14)]
    a = [bm.verts.new(sp(sx * W / 2 - sx * 0.006, y, z)) for y, z in out]
    b = [bm.verts.new(sp(sx * W / 2 + sx * 0.006, y, z)) for y, z in out]
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((a[i], b[i], b[j], a[j]))
    tag(bm, s, ALU)
for x in (-0.15, 0.0, 0.15):                                    # raised ribs pressed into the floor
    boxs((x, Dp * 0.45, 0.009), (0.025, Dp * 0.75, 0.01), ALU)
boxs((0, Dp - 0.015, 0.004), (W + 0.004, 0.035, 0.018), WEAR)    # wear strip on the lip
# socket collar + shaft + D-grip
D = (GRIPC - SCOOP).normalized()
s0, s1, _ = kit.frame(D)
ROT = Matrix((s0, s1, D)).transposed()
s = len(bm.faces)
revolve(bm, [(0.03, 0, 0), (0.024, 0.16, 0)], 10, center=SCOOP + Vector((0, 0.02, 0.06)), rot=ROT, bottom_mat=0, top_mat=0)
tag(bm, s, STEEL)
s = len(bm.faces)  # crimped bands on the socket (instead of tiny rivets)
for t in (0.035, 0.125):
    revolve(bm, [(0.034, 0, 0), (0.034, 0.014, 0)], 10, center=SCOOP + Vector((0, 0.02, 0.06)) + D * t, rot=ROT, bottom_mat=0, top_mat=0)
tag(bm, s, STEEL)
top = GRIPC - D * 0.2
s = len(bm.faces)
tube(bm, [SCOOP + Vector((0, 0.02, 0.06)) + D * 0.1, top], 0.018, sides=10)
tag(bm, s, WOOD)
s = len(bm.faces)                                               # D-grip: two arms + crossbar
bar = (s0 if abs(s0.z) < 0.5 else s1)
tube(bm, [top, GRIPC - bar * 0.07], 0.016, sides=8)
tube(bm, [top, GRIPC + bar * 0.07], 0.016, sides=8)
tube(bm, [GRIPC - bar * 0.085, GRIPC + bar * 0.085], 0.02, sides=10)
tag(bm, s, GRIP)
knit_mitten(bm, GRIPC, Vector((0.1, -1, -0.5)), MITT, CUFF, SLEEVE, size=1.25, seed=2, sleeve_len=0.7)
knit_mitten(bm, SCOOP + Vector((0, 0.02, 0.06)) + D * 0.55, Vector((-0.4, -1, -0.1)), MITT, CUFF, SLEEVE, size=1.25, seed=7, sleeve_len=0.95)
E = {"bevel": 0.003, "bevel_angle": 60}
kit.split_by_material(bm, [("Aluminium", M[0], E), ("Steel", M[1], {**E, "smooth": 40}), ("Wood", M[2], {**E, "smooth": 40}), ("Grip", M[3], {**E, "smooth": 40}),
                           ("Mitten", M[4], {"smooth": 60}), ("Cuff", M[5], {"bevel": 0.006, "bevel_angle": 60, "smooth": 50}),
                           ("Sleeve", M[6], {"bevel": 0.01, "bevel_angle": 60, "smooth": 50}), ("Wear", M[7], E)], col)
save_eye(col, EYE, HERE, SPEC["id"])
rep = kit.publish(col, SPEC, HERE)
