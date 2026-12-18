"""Winter player character: every player, bot and the depot attendant. Shipped as a jointed rig (one mesh per body
part, origin at its joint) so three.js can animate it and Stage 2 ragdolls can turn each part into a physics body.
Intent: a chunky, friendly rink kid at sunset. Front = +Y. ~1.9 m with the pom-pom.
Silhouette: big beanie with a pom-pom and goggles, puffy quilted jacket, scarf tail flying, hockey skates.
3 detail levels: (1) head, jacket torso, puffer arms, snow pants, skates; (2) quilted jacket baffles, ribbed beanie +
cream fold, stand-up collar, knit scarf, ribbed cuffs, knee patches, blade holders; (3) goggles with an amber lens,
face (eyes with highlights, rosy cheeks + cold nose, smile), zipper, chest puck emblem, scarf stripes + fringe,
reflective sleeve bands, skate laces and toe caps.
Asymmetry: puck emblem on the left chest, scarf tail over the left shoulder, pom-pom leaning back-right.
Jacket is its own material ("Jacket") so the game can recolour it per player/team.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh, bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, revolve, bez, knit_mitten, export_rig  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "player_winter", "category": "characters", "style": "cozy-winter-sunset", "budget_tris": 12000, "tier": "hero",
        "size_studs": (1.6, 2.1), "intent": "Rink kid: puffer jacket, beanie + goggles, scarf, hockey skates; jointed rig",
        "max_materials": 9, "closeup_at": (0, 0, 1.65)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
JACKET, PANTS, SKIN, KNIT, CREAM, SCARF, DARK, STEEL, BLUSH = range(9)
M = [kit.material("Jacket", P["zamboni_blue"], rough=0.7), kit.material("Pants", "#2B3150", rough=0.8), kit.material("Skin", "#F2C29E", rough=0.7),
     kit.material("Knit", P["mitten_red"], rough=0.95), kit.material("Cream", P["mitten_cuff"], rough=0.9), kit.material("Scarf", P["truck_yellow"], rough=0.9),
     kit.material("Dark", "#1E1F24", rough=0.6), kit.material("Steel", P["metal"], rough=0.25, metal=0.9), kit.material("Blush", "#E9877F", rough=0.8)]
parts = []                      # (name, bm, joint, parent)
bm = None


def part(name, joint, parent):
    global bm
    bm = bmesh.new()
    parts.append((name, bm, Vector(joint), parent))


def add(mat, fn, *a, **k):
    s = len(bm.faces)
    r = fn(bm, *a, **k)
    tag(bm, s, mat)
    return r


def oval(w, d, steps=16):
    """rfn for revolve: elliptical cross-section, w along local x, d along local y (w=1 is the profile radius)."""
    return lambda j, i: 1.0 / math.sqrt((math.cos(2 * math.pi * i / steps) / w) ** 2 + (math.sin(2 * math.pi * i / steps) / d) ** 2)


def along(d):
    """Rotation whose local +z points along d (for revolves/tubes aimed down a limb)."""
    s0, s1, _ = kit.frame(Vector(d).normalized())
    return Matrix((s0, s1, Vector(d).normalized())).transposed()


# ---------------------------------------------------------------- hips (root): snow-pant seat + belt
part("hips", (0, 0, 0.95), None)
add(PANTS, revolve, [(0.13, 0.82, 0), (0.17, 0.86, 0), (0.18, 0.94, 0), (0.17, 1.02, 0), (0.12, 1.05, 0)], 16, center=Vector((0, 0, 0)), bottom_mat=0, top_mat=0, rfn=oval(1.0, 0.75))
# ---------------------------------------------------------------- torso: quilted puffer jacket
part("torso", (0, 0, 1.0), "hips")
prof = [(0.19, 0.9, 0)]
for k in range(9):                                       # 8 baffles from hem to chest, swelling between seams
    z = 0.93 + k * 0.058
    prof.append(((0.205 + 0.03 * k / 8) * (1.0 if k % 2 == 0 else 1.09), z, 0))
prof += [(0.225, 1.43, 0), (0.17, 1.47, 0), (0.09, 1.49, 0)]
add(JACKET, revolve, prof, 16, center=Vector((0, 0, 0)), bottom_mat=0, top_mat=0, rfn=oval(1.0, 0.7))
add(DARK, revolve, [(0.185, 0.88, 0), (0.2, 0.9, 0), (0.2, 0.94, 0), (0.18, 0.955, 0)], 16, center=Vector((0, 0, 0)), bottom_mat=0, top_mat=0, rfn=oval(1.0, 0.7))  # hem band
add(DARK, kit.box, Vector((0, 0.145, 1.17)), (0.02, 0.05, 0.5))                       # zipper
add(DARK, kit.box, Vector((0, 0.165, 1.4)), (0.035, 0.02, 0.05))                      # zip pull
add(JACKET, revolve, [(0.075, 1.4, 0), (0.105, 1.42, 0), (0.105, 1.53, 0), (0.09, 1.56, 0)], 16, center=Vector((0, 0, 0)), bottom_mat=0, top_mat=0)  # collar
em = Vector((-0.1, 0.128, 1.3))                                                        # chest puck emblem (left)
add(DARK, revolve, [(0.045, -0.02, 0), (0.047, 0.01, 0), (0.04, 0.025, 0)], 16, center=em, rot=along((0, 1, 0)), bottom_mat=0, top_mat=0)
add(KNIT, revolve, [(0.052, -0.015, 0), (0.054, 0.012, 0), (0.046, 0.016, 0)], 16, center=em, rot=along((0, 1, 0)), bottom_mat=0, top_mat=0)
# scarf: knit loop round the collar, tail over the left shoulder, cream stripes + fringe
add(SCARF, revolve, [(0.1, 1.45, 0), (0.13, 1.43, 0), (0.15, 1.46, 0), (0.15, 1.51, 0), (0.125, 1.54, 0), (0.1, 1.52, 0)], 16, center=Vector((0, 0, 0)),
    closed=True, rfn=lambda j, i: 1.0 + 0.03 * (i % 2) * (j in (2, 3)))
tail = bez(Vector((-0.07, 0.12, 1.47)), Vector((-0.1, 0.2, 1.38)), Vector((-0.06, 0.2, 1.16)), 8)
for k in range(len(tail) - 1):
    a, b = tail[k], tail[k + 1]
    mid, d = (a + b) / 2, (b - a)
    add(SCARF if k % 3 else CREAM, kit.box, mid, (0.1, 0.028, d.length + 0.012), rot=along(d) @ Matrix.Rotation(0.0, 3, "Z"))
RT = along(tail[-1] - tail[-2])                                                        # fringe hangs off the tail end, in its frame
for k in range(5):
    add(CREAM, kit.box, tail[-1] + RT @ Vector((-0.04 + k * 0.02, 0, 0.025)), (0.012, 0.016, 0.06), rot=RT)
# ---------------------------------------------------------------- head: face, beanie, goggles, pom-pom
part("head", (0, 0, 1.5), "torso")
add(SKIN, tube, [Vector((0, 0, 1.44)), Vector((0, 0, 1.58))], 0.055, sides=10)        # neck
HC = Vector((0, 0.005, 1.66))
add(SKIN, kit.rock, HC, 0.15, scale=(1.0, 0.95, 1.05), seed=1, subdiv=3, amp=0.0)
for sx in (-1, 1):
    add(SKIN, kit.rock, HC + Vector((sx * 0.145, -0.01, -0.015)), 0.035, scale=(0.6, 1.0, 1.2), seed=2, subdiv=2, amp=0.0)   # ears
    e = HC + Vector((sx * 0.052, 0.128, 0.02))
    add(DARK, kit.rock, e, 0.026, scale=(0.9, 0.5, 1.25), seed=3, subdiv=2, amp=0.0)                                         # eyes
    add(CREAM, kit.rock, e + Vector((0.009, 0.011, 0.012)), 0.009, seed=4, subdiv=1, amp=0.0)                                # highlights
    add(BLUSH, kit.rock, HC + Vector((sx * 0.088, 0.105, -0.035)), 0.032, scale=(1.0, 0.4, 0.7), seed=5, subdiv=2, amp=0.0)  # cheeks
add(BLUSH, kit.rock, HC + Vector((0, 0.142, -0.015)), 0.026, scale=(1.0, 0.85, 0.85), seed=6, subdiv=2, amp=0.0)            # cold nose
add(DARK, kit.rock, HC + Vector((0, 0.128, -0.07)), 0.03, scale=(1.0, 0.4, 0.55), seed=9, subdiv=2, amp=0.0)   # little open-mouthed grin
tilt = Matrix.Rotation(-0.12, 3, "X")                                                  # beanie sits pushed back a little
B0 = HC + Vector((0, -0.005, 0.06))                                                   # brim above the eyes
add(KNIT, revolve, [(0.142, 0.0, 0), (0.156, 0.03, 0), (0.15, 0.1, 0), (0.13, 0.15, 0), (0.095, 0.19, 0), (0.05, 0.212, 0), (0.0, 0.218, 0)], 16,
    center=B0, rot=tilt, bottom_mat=0, top_mat=0, rfn=lambda j, i: 1.0 + 0.025 * (i % 2) * (1 <= j <= 4))
add(CREAM, revolve, [(0.142, -0.012, 0), (0.163, -0.008, 0), (0.168, 0.02, 0), (0.165, 0.055, 0), (0.15, 0.06, 0)], 16, center=B0, rot=tilt, bottom_mat=0, top_mat=0,
    rfn=lambda j, i: 1.0 + 0.03 * (i % 2) * (j in (1, 2, 3)))                           # ribbed fold
add(CREAM, kit.rock, B0 + tilt @ Vector((0.025, -0.02, 0.235)), 0.06, seed=7, subdiv=2, amp=0.18)                             # pom-pom
add(DARK, revolve, [(0.156, 0.085, 0), (0.162, 0.09, 0), (0.162, 0.115, 0), (0.154, 0.12, 0)], 16, center=B0, rot=tilt, bottom_mat=0, top_mat=0)  # goggle strap
G = B0 + tilt @ Vector((0, 0.145, 0.1))
add(DARK, kit.box, G, (0.21, 0.05, 0.075), rot=tilt)                                   # goggle frame
add(SCARF, kit.box, G + tilt @ Vector((0, 0.02, 0)), (0.18, 0.03, 0.055), rot=tilt)   # amber lens
add(DARK, kit.box, G + tilt @ Vector((0, 0.033, -0.012)), (0.03, 0.012, 0.035), rot=tilt)   # nose bridge
# ---------------------------------------------------------------- arms (A-pose): puffer sleeves, mittens
for side, sx in (("R", 1), ("L", -1)):
    S = Vector((sx * 0.25, 0, 1.38))
    d = Vector((sx * math.sin(math.radians(18)), 0.03, -math.cos(math.radians(18)))).normalized()
    E = S + d * 0.3
    part("upperArm_" + side, S, "torso")
    add(JACKET, kit.rock, S, 0.1, scale=(1.0, 1.0, 0.9), seed=8, subdiv=2, amp=0.0)     # shoulder
    up = [((0.088 if k % 2 == 0 else 0.1) - 0.006 * k / 4, 0.34 * k / 4, 0) for k in range(5)]
    add(JACKET, revolve, up, 14, center=S, rot=along(d), bottom_mat=0, top_mat=0)
    add(CREAM, revolve, [(0.09, 0.2, 0), (0.104, 0.21, 0), (0.104, 0.235, 0), (0.09, 0.245, 0)], 14, center=S, rot=along(d), bottom_mat=0, top_mat=0)  # reflective band
    part("foreArm_" + side, E, "upperArm_" + side)
    H = E + d * 0.33
    knit_mitten(bm, H, -d, KNIT, CREAM, JACKET, size=1.0, seed=10 + sx, sleeve_len=0.24)
# ---------------------------------------------------------------- legs: snow pants, knee patches, hockey skates
for side, sx in (("R", 1), ("L", -1)):
    Hp, K = Vector((sx * 0.1, 0, 0.93)), Vector((sx * 0.105, 0.01, 0.5))
    part("thigh_" + side, Hp, "hips")
    add(PANTS, revolve, [(0.1, -0.02, 0), (0.112, 0.08, 0), (0.105, 0.25, 0), (0.092, 0.42, 0), (0.088, 0.47, 0)], 14, center=Hp, rot=along(K - Hp), bottom_mat=0, top_mat=0)
    add(DARK, kit.rock, K + Vector((0, 0.075, 0.01)), 0.06, scale=(1.1, 0.45, 1.2), seed=12, subdiv=2, amp=0.05)   # knee patch
    part("shin_" + side, K, "thigh_" + side)
    A = Vector((sx * 0.105, 0.0, 0.2))
    add(PANTS, revolve, [(0.088, -0.03, 0), (0.086, 0.1, 0), (0.08, 0.26, 0), (0.078, 0.33, 0)], 14, center=K, rot=along(A - K), bottom_mat=0, top_mat=0)
    add(DARK, revolve, [(0.07, 0.16, 0), (0.085, 0.17, 0), (0.088, 0.3, 0), (0.08, 0.31, 0)], 14, center=Vector((sx * 0.105, 0, 0)), bottom_mat=0, top_mat=0)  # ankle cuff
    add(DARK, kit.box, Vector((sx * 0.105, 0.02, 0.15)), (0.115, 0.25, 0.13))                    # boot body
    add(DARK, kit.rock, Vector((sx * 0.105, 0.13, 0.125)), 0.07, scale=(0.85, 1.1, 0.75), seed=13, subdiv=2, amp=0.0)  # toe cap
    add(CREAM, kit.box, Vector((sx * 0.105, 0.075, 0.27)), (0.07, 0.04, 0.12), rot=Matrix.Rotation(0.25, 3, "X"))       # tongue
    for k in range(3):                                                                           # laces
        add(CREAM, kit.box, Vector((sx * 0.105, 0.09 + k * 0.025, 0.215 - k * 0.025)), (0.085, 0.022, 0.012), rot=Matrix.Rotation(0.6, 3, "X"))
    add(DARK, kit.box, Vector((sx * 0.105, 0.02, 0.06)), (0.035, 0.26, 0.05))                    # blade holder
    add(STEEL, kit.box, Vector((sx * 0.105, 0.02, 0.022)), (0.014, 0.3, 0.044))                  # blade
    add(STEEL, kit.rock, Vector((sx * 0.105, 0.17, 0.035)), 0.022, scale=(0.32, 1.0, 1.0), seed=14, subdiv=1, amp=0.0)   # curled toe of the blade

# ---------------------------------------------------------------- gate the assembled character, then ship the rig
all_bm = bmesh.new()
for name, b, _, _ in parts:
    me = bpy.data.meshes.new("tmp_" + name)
    b.to_mesh(me)
    all_bm.from_mesh(me)
    bpy.data.meshes.remove(me)
E = {"bevel": 0.006, "bevel_angle": 50, "smooth": 40}
kit.split_by_material(all_bm, [(m.name, m, E) for m in M], col)
rep = kit.publish(col, SPEC, HERE)
export_rig(parts, M, os.path.join(HERE, "export", SPEC["id"] + ".rig.glb"))
print("RIG", [(n, tuple(round(c, 3) for c in j), p) for n, _, j, p in parts])
