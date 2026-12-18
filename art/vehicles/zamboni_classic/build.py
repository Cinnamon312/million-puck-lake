"""Ice resurfacer ("Zamboni", tool 4): drivable, first-person from the seat, and parked at the depot.
Intent: a chunky toy-like resurfacer. Front = +Y. Silhouette: low wide body, a tall snow tank behind an open driver
deck, big wheels, a beacon mast at the back. 3 detail levels: (1) body + tank + deck + 4 wheels, (2) wheel arches,
white stripe band, tank lip and lid seams, seat, dash with steering wheel, rounded rubber bumper, rear conditioner
box with its towel, (3) headlights, three dash gauges, grab rails, step plate, amber beacon. Asymmetry: beacon on
the rear-left corner, step plate on the right side.
EYE: the driver's eye on the seat (the game's first-person camera when driving).
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, save_eye, revolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "zamboni_classic", "category": "vehicles", "style": "cozy-winter-sunset", "budget_tris": 15000, "tier": "hero",
        "size_studs": (3.2, 4.6), "intent": "Toy-like ice resurfacer: tank, open deck, beacon; drivable + depot prop",
        "max_materials": 7, "closeup_at": (0, 1.0, 1.5), "allow_see_through": True}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
BLUE, WHITE, DARK, STEEL, LAMP, SIGNAL, TOWEL = range(7)
M = [kit.material("Blue", P["zamboni_blue"], rough=0.35), kit.material("White", "#F3F5F8", rough=0.4), kit.material("Dark", "#2A2C33", rough=0.7),
     kit.material("Steel", P["metal"], rough=0.35, metal=0.9), kit.material("Lamp", "#FFF2C8", rough=0.2, emit=3.0),
     kit.material("Signal", P["signal"], rough=0.2, emit=2.5), kit.material("Towel", "#9FD3F5", rough=0.9)]
bm = bmesh.new()
def add(mat, fn, *a, **k):
    s = len(bm.faces)
    r = fn(bm, *a, **k)
    tag(bm, s, mat)
    return r
WR, WX, WY = 0.4, 0.98, 1.15                      # wheel radius, half track, half wheelbase
# --- body: lower hull, stripe band, nose sloping to the bumper
add(BLUE, kit.box, Vector((0, -0.05, 0.62)), (1.84, 3.3, 0.56))
add(WHITE, kit.box, Vector((0, -0.05, 0.78)), (1.88, 3.34, 0.12))            # stripe band (proud of the hull)
add(BLUE, kit.prism, [(-0.9, 0.9), (0.9, 0.9), (0.9, 0.34), (-0.9, 0.34)], 1.6, 1.86)   # nose block
add(DARK, tube, [Vector((-0.92, 1.93, 0.5)), Vector((0.92, 1.93, 0.5))], 0.11, sides=10)  # rubber bumper
for sx in (-1, 1):
    add(LAMP, revolve, [(0.1, 0, 0), (0.096, 0.03, 0), (0.07, 0.06, 0), (0.03, 0.072, 0)], 12, center=Vector((sx * 0.62, 1.85, 0.68)), rot=Matrix.Rotation(-math.pi / 2, 3, "X"), bottom_mat=0, top_mat=0)
    add(STEEL, revolve, [(0.125, -0.04, 0), (0.13, 0.0, 0), (0.12, 0.03, 0), (0.104, 0.035, 0)], 12, center=Vector((sx * 0.62, 1.86, 0.68)), rot=Matrix.Rotation(-math.pi / 2, 3, "X"), bottom_mat=0, top_mat=0)
# --- snow tank: tall box behind the deck, tapered top, dark lip, lid seams
add(BLUE, kit.prism, [(-0.9, 0.9), (0.9, 0.9), (0.82, 2.0), (-0.82, 2.0)], -1.55, 0.35)
add(DARK, kit.strip, [Vector((-0.83, -1.5, 2.0)), Vector((0.83, -1.5, 2.0)), Vector((0.83, 0.3, 2.0)), Vector((-0.83, 0.3, 2.0))],
    [Vector((0, 0, 1))] * 4, 0.12, 0.05, closed=True)
for y in (-0.95, -0.35):
    add(DARK, kit.box, Vector((0, y, 2.0)), (1.5, 0.06, 0.06))                 # lid seams
for sx in (-1, 1):                                                              # grab rails along the tank
    rail = [(0.84, -1.3, 1.22), (0.93, -1.29, 1.36), (0.97, -1.25, 1.44), (0.98, -1.15, 1.48), (0.98, 0.05, 1.48), (0.97, 0.15, 1.44), (0.93, 0.19, 1.36), (0.84, 0.2, 1.22)]
    add(STEEL, tube, [Vector((sx * x, y, z)) for x, y, z in rail], 0.025, sides=8)  # smooth U rail, ends sunk into the tank
# --- driver deck: floor, seat, console, steering wheel, gauges
add(DARK, kit.box, Vector((0, 0.95, 0.93)), (1.7, 1.3, 0.06))                 # deck floor mat
add(DARK, kit.box, Vector((0, 0.45, 1.12)), (0.62, 0.5, 0.18))               # seat cushion
add(DARK, kit.box, Vector((0, 0.24, 1.48)), (0.62, 0.14, 0.62), rot=Matrix.Rotation(-0.15, 3, "X"))  # backrest
add(BLUE, kit.box, Vector((0, 0.39, 1.0)), (0.7, 0.6, 0.16))                 # seat box
add(BLUE, kit.prism, [(-0.75, 0.9), (0.75, 0.9), (0.75, 1.55), (-0.75, 1.55)], 1.3, 1.6)  # dash console
add(DARK, kit.box, Vector((0, 1.32, 1.56)), (1.4, 0.06, 0.1))                # dash top pad
for x in (-0.35, 0.0, 0.35):
    add(WHITE, revolve, [(0.07, 0, 0), (0.06, 0.03, 0)], 12, center=Vector((x, 1.315, 1.38)), rot=Matrix.Rotation(-math.pi / 2 - 0.3, 3, "X"), bottom_mat=0, top_mat=0)
col_d = Vector((0, -0.45, 0.6)).normalized()
add(STEEL, tube, [Vector((0, 1.3, 1.2)), Vector((0, 1.3, 1.2)) + col_d * 0.62], 0.035, sides=8)   # steering column
hub = Vector((0, 1.3, 1.2)) + col_d * 0.62
wheel_rot = Matrix(kit.frame(col_d)).transposed()
add(DARK, revolve, [(0.205, 0, 0), (0.22, -0.026, 0), (0.24, -0.016, 0), (0.245, 0.0, 0), (0.24, 0.016, 0), (0.22, 0.026, 0)], 20, center=hub, rot=wheel_rot, closed=True)  # round-section wheel rim
add(DARK, kit.box, hub, (0.47, 0.04, 0.05), rot=wheel_rot)                    # spoke (runs into the rim)
add(STEEL, revolve, [(0.05, -0.04, 0), (0.05, 0.04, 0)], 10, center=hub, rot=wheel_rot, bottom_mat=0, top_mat=0)
# --- wheels + arches
for sx in (-1, 1):
    for sy in (-1, 1):
        c = Vector((sx * WX, sy * WY, WR))
        rot = Matrix.Rotation(math.pi / 2, 3, "Y")
        add(DARK, revolve, [(0.24, -0.16, 0), (0.37, -0.17, 0), (WR, -0.1, 0), (WR, 0.1, 0), (0.37, 0.17, 0), (0.24, 0.16, 0)], 20, center=c, rot=rot,
            bottom_mat=0, top_mat=0, rfn=lambda j, i: 1.06 if (j in (2, 3) and i % 2) else 1.0)   # tread blocks
        add(STEEL, revolve, [(0.27, 0.12, 0), (0.2, 0.18, 0), (0.12, 0.2, 0), (0.05, 0.21, 0)], 10, center=c, rot=Matrix.Rotation(sx * math.pi / 2, 3, "Y"), bottom_mat=0, top_mat=0)
        arch = [Vector((sx * (WX + 0.02), sy * WY + (WR + 0.12) * math.cos(a), WR + (WR + 0.12) * math.sin(a))) for a in [math.pi * k / 8 for k in range(9)]]
        add(WHITE, kit.strip, arch, [Vector((0, math.cos(math.pi * k / 8), math.sin(math.pi * k / 8))) for k in range(9)], 0.3, 0.05)
# --- rear conditioner + towel, step plate, beacon
add(STEEL, kit.box, Vector((0, -1.82, 0.38)), (1.7, 0.34, 0.5))
add(DARK, kit.box, Vector((0, -1.97, 0.12)), (1.76, 0.08, 0.16))              # conditioner blade
add(TOWEL, kit.box, Vector((0, -2.22, 0.05)), (1.6, 0.6, 0.07))               # resurfacing towel, clamped under the blade
add(STEEL, kit.box, Vector((0.95, 0.7, 0.42)), (0.18, 0.5, 0.05))             # step plate (right side)
add(STEEL, tube, [Vector((-0.72, -1.35, 1.98)), Vector((-0.72, -1.35, 2.5))], 0.03, sides=8)  # beacon mast (rear-left)
add(SIGNAL, revolve, [(0.1, 0, 0), (0.1, 0.1, 0), (0.06, 0.17, 0), (0.02, 0.19, 0)], 12, center=Vector((-0.72, -1.35, 2.5)), bottom_mat=0, top_mat=0)
E = {"bevel": 0.02, "bevel_angle": 50, "smooth": 35}
kit.split_by_material(bm, [("Blue", M[0], {"bevel": 0.05, "bevel_angle": 50, "segments": 2, "smooth": 35}), ("White", M[1], E), ("Dark", M[2], E),
                           ("Steel", M[3], E), ("Lamp", M[4], {"bevel": 0.01, "bevel_angle": 50}), ("Signal", M[5], {"bevel": 0.01, "bevel_angle": 50, "smooth": 40}),
                           ("Towel", M[6], {"bevel": 0.02, "bevel_angle": 50})], col)
save_eye(col, Vector((0, 0.36, 2.15)), HERE, SPEC["id"])   # high enough that only the wheel's top rim shows
rep = kit.publish(col, SPEC, HERE)
