"""First-person hockey stick, held in two knit mittens (the starter tool).
Intent: a well-loved street-hockey stick seen from the player's eyes. Built in camera space around EYE (looking +Y):
blade on the ice ~2 m ahead and a little right, knob near the bottom-right of the view, jacket sleeves running back
past the camera. 3 detail levels: (1) shaft + blade + arms, (2) laminated wood shaft with darker side inlays,
white grip tape and a fat knob, black-taped curved blade, (3) red brand decal, white tape stripes across the blade,
ribbed cream cuffs. Asymmetry: blade curve, decal on one face, hands at different heights.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, bez, tag, knit_mitten, save_eye  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "vm_hockey_stick", "category": "tools", "style": "cozy-winter-sunset", "budget_tris": 4000, "tier": "prop",
        "size_studs": (1.5, 2.6), "intent": "First-person hockey stick in knit mittens (camera-space viewmodel)",
        "fill_range": (0.03, 0.9), "max_complexity": 12.0, "max_materials": 8}  # thin diagonal stick + arms
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
WOOD, INLAY, TAPE_B, TAPE_W, DECAL, MITT, CUFF, SLEEVE = range(8)
M = [kit.material("Wood", "#C8995A", rough=0.6), kit.material("Inlay", P["wood_dark"], rough=0.6), kit.material("TapeBlack", "#1E1F24", rough=0.8),
     kit.material("TapeWhite", "#F2F0EA", rough=0.8), kit.material("Decal", P["print_red"], rough=0.5), kit.material("Mitten", P["mitten_red"], rough=0.95),
     kit.material("Cuff", P["mitten_cuff"], rough=0.95), kit.material("Sleeve", P["zamboni_blue"], rough=0.7)]
EYE = Vector((0, 0, 1.6))
HEEL = Vector((0.1, 2.0, 0.91))   # screen (0.05, -0.45) at 75deg vfov, 1.25 aspect  # viewmodel: ~25 deg below the view centre (the real ice is further down)
KNOB = Vector((0.58, 0.8, 1.08))   # screen (0.75, -0.85)
D = (KNOB - HEEL).normalized()
L = (KNOB - HEEL).length
side = D.cross(Vector((0, 0, 1))).normalized()   # across the wide face of the shaft
face = side.cross(D).normalized()
ROT = Matrix((side, face, D)).transposed()
bm = bmesh.new()

def along(t):
    return HEEL + D * (t * L)

def shaft_box(t0, t1, w, h, mat, off=Vector()):
    s = len(bm.faces)
    kit.box(bm, along((t0 + t1) / 2) + off, (w, h, (t1 - t0) * L), rot=ROT)
    tag(bm, s, mat)

shaft_box(0.0, 1.0, 0.032, 0.026, WOOD)
for sgn in (-1, 1):
    shaft_box(0.04, 0.96, 0.004, 0.012, INLAY, side * sgn * 0.0155)
shaft_box(0.4, 0.55, 0.022, 0.004, DECAL, face * 0.013)
for k in range(9):  # overlapping grip-tape wraps
    t = 0.8 + k * 0.021
    shaft_box(t, t + 0.025, 0.038, 0.032, TAPE_W)
s = len(bm.faces)
kit.rock(bm, along(1.0) + D * 0.015, 0.032, scale=(1.15, 1.15, 0.95), seed=4, subdiv=2, amp=0.06)
tag(bm, s, TAPE_W)
# blade: curved (toe curls forward), black tape, three white tape stripes
path = bez(HEEL + Vector((0, 0, -0.01)), HEEL + Vector((-0.2, 0.06, -0.01)), HEEL + Vector((-0.4, 0.0, 0.0)), 9)
s = len(bm.faces)
kit.strip(bm, path, [Vector((0, -1, 0))] * 9, 0.1, 0.016, inset=0.008)
tag(bm, s, TAPE_B)
for i in (2, 4, 6):
    s = len(bm.faces)
    kit.box(bm, path[i] + Vector((0, -0.004, 0)), (0.02, 0.028, 0.104))
    tag(bm, s, TAPE_W)
shaft_box(0.0, 0.07, 0.05, 0.03, WOOD)  # heel flare where the shaft meets the blade
# arms: top hand on the knob, lower hand down the shaft; sleeves run back past the camera
knit_mitten(bm, along(0.94), Vector((0.05, -1, -0.45)), MITT, CUFF, SLEEVE, size=1.25, seed=1, sleeve_len=0.7)
knit_mitten(bm, along(0.6), Vector((-0.35, -1, -0.05)), MITT, CUFF, SLEEVE, size=1.25, seed=5, sleeve_len=0.95)
E = {"bevel": 0.003, "bevel_angle": 60}
kit.split_by_material(bm, [("Wood", M[0], E), ("Inlay", M[1], {"bevel": 0.0012, "bevel_angle": 60}), ("TapeBlack", M[2], E), ("TapeWhite", M[3], E),
                           ("Decal", M[4], {"bevel": 0.001, "bevel_angle": 60}), ("Mitten", M[5], {"smooth": 60}),
                           ("Cuff", M[6], {"bevel": 0.006, "bevel_angle": 60, "smooth": 50}), ("Sleeve", M[7], {"bevel": 0.01, "bevel_angle": 60, "smooth": 50})], col)
save_eye(col, EYE, HERE, SPEC["id"])
rep = kit.publish(col, SPEC, HERE)
