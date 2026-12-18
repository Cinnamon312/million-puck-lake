"""Zamboni Depot: the delivery and shop building at the lake's edge (the player's home base).
Intent: a cozy red barn-garage glowing at sunset. Front = +Y (faces the lake). Silhouette: wide gable barn, roof
heavy with snow and a chimney off-centre, a big garage door. 3 detail levels: (1) walls, gable roof, garage door,
(2) board-and-batten siding, white corner/trim boards, stone footing, panelled garage door with a row of glowing
windows, side windows with mullions, roof overhang with a thick drooping snow layer, chimney, (3) icicles along both
eaves, a string of warm bulbs under the front eave, sign board, lantern post, a stack of puck crates.
Asymmetry: chimney and the side door on the left, lantern and crates on the right.
ANCHOR (eye.json): centre of the sign board's front face, for the game's text sign.
"""
import math, os, random, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, save_eye, revolve, bez  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "depot_zamboni", "category": "buildings", "style": "cozy-winter-sunset", "budget_tris": 15000, "tier": "hero",
        "size_studs": (13, 18), "intent": "Red barn depot: snowy roof, icicles, glowing garage door, string lights",
        "max_materials": 8, "closeup_at": (2.5, 5.0, 4.0)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
RED, TRIM, WOOD, ROOF, SNOW, GLOW, ICE, STONE = range(8)
M = [kit.material("BarnRed", P["barn_red"], rough=0.7), kit.material("Trim", "#F3EEE4", rough=0.6), kit.material("WoodDark", P["wood_dark"], rough=0.8),
     kit.material("Roof", "#4A2E2A", rough=0.8), kit.material("Snow", P["snow"], rough=0.6), kit.material("Glow", P["glow_warm"], rough=0.3, emit=3.0),
     kit.material("Ice", P["ice"], rough=0.1), kit.material("Stone", "#7A7F8C", rough=0.9)]
rng = random.Random(5)
bm = bmesh.new()
def add(mat, fn, *a, **k):
    s = len(bm.faces)
    r = fn(bm, *a, **k)
    tag(bm, s, mat)
    return r
HW, HD, WH, RIDGE, OV = 6.5, 4.2, 4.4, 7.4, 0.7          # half width, half depth, wall height, ridge height, overhang
# --- footing, walls (with gable ends), board-and-batten, trims
add(STONE, kit.box, Vector((0, 0, 0.2)), (2 * HW + 0.3, 2 * HD + 0.3, 0.4))
add(RED, kit.box, Vector((0, 0, 0.4 + (WH - 0.4) / 2)), (2 * HW, 2 * HD, WH - 0.4))
for sy in (-1, 1):                                          # gable triangles front/back
    add(RED, kit.prism, [(-HW, WH - 0.02), (HW, WH - 0.02), (0, RIDGE - 0.1)], sy * HD - 0.15, sy * HD + 0.15)
    for x in [i * 0.7 - HW + 0.35 for i in range(19)]:       # battens on the front/back faces
        h = WH if abs(x) > 2.9 or sy < 0 else 0.0
        if h:
            add(RED, kit.box, Vector((x, sy * (HD + 0.03), 0.4 + (WH - 0.4) / 2)), (0.09, 0.08, WH - 0.45))
for sx in (-1, 1):
    for y in [i * 0.7 - HD + 0.35 for i in range(12)]:       # battens on the side walls
        add(RED, kit.box, Vector((sx * (HW + 0.03), y, 0.4 + (WH - 0.4) / 2)), (0.08, 0.09, WH - 0.45))
    for sy in (-1, 1):                                       # white corner boards
        add(TRIM, kit.box, Vector((sx * (HW + 0.02), sy * (HD + 0.02), 0.4 + WH / 2 - 0.2)), (0.24, 0.24, WH - 0.4))
add(TRIM, kit.strip, [Vector((-HW - 0.05, -HD - 0.05, WH - 0.1)), Vector((HW + 0.05, -HD - 0.05, WH - 0.1)), Vector((HW + 0.05, HD + 0.05, WH - 0.1)),
                      Vector((-HW - 0.05, HD + 0.05, WH - 0.1))], [Vector((0, 0, 1))] * 4, 0.2, 0.1, closed=True)   # eave trim band
# --- garage door: white frame, raised panels, a row of glowing windows; side door + windows
GX, GW, GH = 0.6, 5.4, 3.7
add(TRIM, kit.box, Vector((GX, HD + 0.06, 0.4 + GH / 2)), (GW + 0.4, 0.14, GH + 0.2))
add(TRIM, kit.box, Vector((GX, HD + 0.1, 0.4 + GH / 2)), (GW, 0.14, GH))
for r in range(4):
    for c in range(4):
        z = 0.4 + 0.25 + r * 0.9
        x = GX - GW / 2 + 0.35 + c * (GW - 0.7) / 3
        add(GLOW if r == 3 else RED, kit.box, Vector((x, HD + 0.2, z + 0.3)), ((GW - 1.0) / 4, 0.1, 0.55))
add(TRIM, kit.box, Vector((-4.6, HD + 0.06, 1.55)), (1.3, 0.14, 2.3))         # side door frame (left)
add(WOOD, kit.box, Vector((-4.6, HD + 0.1, 1.5)), (1.0, 0.14, 2.1))
add(GLOW, kit.box, Vector((-4.6, HD + 0.2, 2.1)), (0.5, 0.1, 0.5))
for sx in (-1, 1):
    for y in (-1.8, 1.4):
        add(TRIM, kit.box, Vector((sx * (HW + 0.06), y, 2.6)), (0.14, 1.4, 1.3))
        add(GLOW, kit.box, Vector((sx * (HW + 0.1), y, 2.6)), (0.1, 1.1, 1.0))
        add(TRIM, kit.box, Vector((sx * (HW + 0.15), y, 2.6)), (0.1, 0.1, 1.0))    # mullion
        add(TRIM, kit.box, Vector((sx * (HW + 0.15), y, 2.6)), (0.1, 1.1, 0.1))
# --- sign board above the garage door
add(TRIM, kit.box, Vector((GX, HD + 0.12, 4.85)), (4.6, 0.12, 1.1))
add(WOOD, kit.box, Vector((GX, HD + 0.18, 4.85)), (4.3, 0.1, 0.85))
# --- roof: two slopes with overhang, thick snow layer drooping over the eaves, icicles, chimney
pitch = math.atan2(RIDGE - WH, HW)
slope_len = math.hypot(HW + OV, (RIDGE - WH) * (HW + OV) / HW)
for sx in (-1, 1):
    rot = Matrix.Rotation(sx * pitch, 3, "Y")   # each slope descends outward (gable, not butterfly)
    mid = Vector((sx * (HW + OV) / 2, 0, RIDGE - (RIDGE - WH) * ((HW + OV) / 2) / HW))
    up = rot @ Vector((0, 0, 1))
    add(ROOF, kit.box, mid - up * 0.08, (slope_len, 2 * HD + 2 * OV, 0.34), rot=rot)   # thick slab, sunk into the walls
    add(SNOW, kit.box, mid + up * 0.28, (slope_len - 0.1, 2 * HD + 2 * OV - 0.1, 0.44), rot=rot)   # overlaps the roof slab
    eave = Vector((sx * (HW + OV - 0.15), 0, WH - (OV - 0.15) * (RIDGE - WH) / HW)) + up * 0.3   # lip axis inside the snow slab
    add(SNOW, tube, [eave + Vector((0, -HD - OV + 0.15, 0)), eave + Vector((0, HD + OV - 0.15, 0))], 0.2, sides=8,
        rfn=None)                                            # rounded snow lip rolling over the eave
    for k in range(18):                                       # icicles hanging from the lip
        y = -HD - OV + 0.4 + k * (2 * HD + 2 * OV - 0.8) / 17
        L = 0.25 + rng.random() * 0.5
        kit_s = len(bm.faces)
        kit.crystal(bm, eave + Vector((sx * 0.02, y, -0.05)), (0, 0, -1), 0.06, L, tip=2.2, sides=5, sink=0.1)
        tag(bm, kit_s, ICE)
add(SNOW, tube, [Vector((0, -HD - OV + 0.3, RIDGE + 0.15)), Vector((0, HD + OV - 0.3, RIDGE + 0.15))], 0.28, sides=8)   # ridge snow roll
add(RED, kit.box, Vector((-3.2, -1.5, RIDGE - 0.6)), (0.9, 0.9, 2.4))       # chimney (brick red), cap and snow
add(STONE, kit.box, Vector((-3.2, -1.5, RIDGE + 0.65)), (1.1, 1.1, 0.18))
add(SNOW, kit.rock, Vector((-3.2, -1.5, RIDGE + 0.8)), 0.45, scale=(1.2, 1.2, 0.4), seed=2, subdiv=2, amp=0.12)
# --- string lights draped along the front gable: hooks set into the gable, wire sagging between them, warm bulbs
wire_y = HD + 0.2
gz = lambda x: RIDGE - (RIDGE - WH) * abs(x) / HW - 0.4          # just under the roof edge
hooks = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0]
for x in hooks:
    add(WOOD, kit.box, Vector((x, HD + 0.17, gz(x) + 0.02)), (0.1, 0.3, 0.14))
for a, b in zip(hooks, hooks[1:]):
    A, B = Vector((a + 0.02, wire_y, gz(a))), Vector((b - 0.02, wire_y, gz(b)))
    pts = bez(A, (A + B) / 2 + Vector((0, 0, -0.45)), B, 9)
    add(WOOD, tube, pts, 0.03, sides=5)
    for p in pts[1:-1:2]:
        add(GLOW, kit.rock, p + Vector((0, 0, -0.08)), 0.1, scale=(0.8, 0.8, 1.15), seed=int(abs(p.x) * 10) % 7, subdiv=1, amp=0.0)
# --- lantern post (right) + puck crates
add(WOOD, tube, [Vector((5.4, HD + 2.0, 0)), Vector((5.4, HD + 2.0, 2.68))], 0.09, sides=8)
add(WOOD, kit.box, Vector((5.4, HD + 2.0, 2.65)), (0.5, 0.5, 0.1))
add(GLOW, kit.box, Vector((5.4, HD + 2.0, 2.92)), (0.34, 0.34, 0.5))
add(ROOF, revolve, [(0.36, 0, 0), (0.3, 0.06, 0), (0.05, 0.3, 0)], 4, center=Vector((5.4, HD + 2.0, 3.13)), bottom_mat=0, top_mat=0)
add(SNOW, kit.rock, Vector((5.4, HD + 2.0, 3.36)), 0.17, scale=(1.3, 1.3, 0.5), seed=6, subdiv=1, amp=0.1)
for (x, y, z, yaw) in ((7.05, 1.4, 0.4, 0.1), (7.1, 2.3, 0.4, -0.12), (7.08, 1.85, 1.2, 0.25)):   # stacked against the wall
    r = Matrix.Rotation(yaw, 3, "Z")
    add(WOOD, kit.box, Vector((x, y, z)), (0.85, 0.85, 0.8), rot=r)
    for dz in (-0.25, 0.25):
        add(TRIM, kit.box, Vector((x, y, z + dz)), (0.88, 0.88, 0.09), rot=r)
add(SNOW, kit.rock, Vector((7.08, 1.85, 1.62)), 0.4, scale=(1.1, 1.1, 0.35), seed=8, subdiv=2, amp=0.15)
# snow apron around the base (everything outside stands on it) + drifts against the walls
add(SNOW, kit.box, Vector((0.5, 1.0, 0.07)), (2 * HW + 4.0, 2 * HD + 6.0, 0.14))
for k in range(14):
    a = k / 14 * 2 * math.pi
    p = Vector((math.cos(a) * (HW + 0.3), math.sin(a) * (HD + 0.3), 0.12))
    p.x = max(-HW - 0.3, min(HW + 0.3, p.x * 1.4)); p.y = max(-HD - 0.3, min(HD + 0.3, p.y * 1.4))
    if not (p.y > HD and -2.5 < p.x < 3.7):              # keep the garage door clear
        add(SNOW, kit.rock, p, 0.7 + rng.random() * 0.4, scale=(1.3, 1.3, 0.45), seed=k, subdiv=2, amp=0.18)  # lower half buried in the apron
E = {"bevel": 0.02, "bevel_angle": 50}
kit.split_by_material(bm, [("BarnRed", M[0], E), ("Trim", M[1], E), ("WoodDark", M[2], {**E, "smooth": 40}), ("Roof", M[3], E),
                           ("Snow", M[4], {**E, "smooth": 45}), ("Glow", M[5], {"bevel": 0.015, "bevel_angle": 50}), ("Ice", M[6], {"bevel": 0.008, "bevel_angle": 50, "smooth": 30}),
                           ("Stone", M[7], E)], col)
save_eye(col, Vector((GX, HD + 0.24, 4.85)), HERE, SPEC["id"])
rep = kit.publish(col, SPEC, HERE)
