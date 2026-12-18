"""Puck-vacuum truck (tool 5, the endgame machine): drivable, first-person from the cab.
Intent: a big friendly yellow vacuum truck with a giant corrugated hose that slurps pucks off the ice. Front = +Y.
Silhouette: cab-over front, long silver tank with a domed rear, a fat hose arching over the right fender down to a
nozzle in front of the bumper. 3 detail levels: (1) cab + chassis + tank + hose + 6 wheels, (2) window pillars and
roof (open windscreen for the cockpit view), grille bars, tank rib bands, rear dome, corrugated hose with a flared
nozzle, dual rear wheels, (3) headlights, mirrors, roof beacons, top hatch, rear ladder, hazard stripes.
Asymmetry: hose on the right, ladder on the left of the rear.
EYE: the driver (left seat), looking out through the open windscreen.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, save_eye, revolve, bez  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "truck_puck_vacuum", "category": "vehicles", "style": "cozy-winter-sunset", "budget_tris": 15000, "tier": "hero",
        "size_studs": (5.5, 8.2), "intent": "Yellow puck-vacuum truck: cab-over, silver tank, giant corrugated hose",
        "max_materials": 7, "allow_see_through": True, "max_complexity": 8.0,  # corrugated hose + ladder outline
        "closeup_at": (0.9, 3.2, 1.0)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
YEL, DARK, STEEL, TANK, LAMP, SIGNAL, TIRE = range(7)
M = [kit.material("Yellow", P["truck_yellow"], rough=0.35), kit.material("Dark", "#2A2C33", rough=0.6), kit.material("Steel", P["metal"], rough=0.3, metal=0.9),
     kit.material("Tank", "#D7DEE8", rough=0.25, metal=0.6), kit.material("Lamp", "#FFF2C8", rough=0.2, emit=3.0),
     kit.material("Signal", P["signal"], rough=0.2, emit=2.5), kit.material("Tire", P["tire"], rough=0.9)]
bm = bmesh.new()
def add(mat, fn, *a, **k):
    s = len(bm.faces)
    r = fn(bm, *a, **k)
    tag(bm, s, mat)
    return r
WR = 0.52
# --- chassis rails + rear bumper with hazard stripes
for sx in (-1, 1):
    add(DARK, kit.box, Vector((sx * 0.55, -0.3, 0.72)), (0.22, 5.6, 0.26))
add(DARK, kit.box, Vector((0, -3.05, 0.62)), (2.3, 0.2, 0.3))
for k in range(-3, 4):
    add(YEL, kit.box, Vector((k * 0.32, -3.16, 0.62)), (0.14, 0.04, 0.26), rot=Matrix.Rotation(0.6, 3, "Y"))
# --- cab: lower body, pillars, roof (windscreen and side windows left open), dash, seat, wheel
add(YEL, kit.box, Vector((0, 2.35, 1.3)), (2.3, 1.5, 1.05))                   # lower cab
for sx in (-1, 1):
    for y in (3.0, 1.72):
        add(YEL, kit.box, Vector((sx * 1.08, y, 2.25)), (0.14, 0.14, 0.9))     # pillars
    add(YEL, kit.box, Vector((sx * 1.08, 2.36, 1.9)), (0.14, 1.4, 0.12))       # window sill
add(YEL, kit.box, Vector((0, 2.36, 2.75)), (2.36, 1.5, 0.14))                  # roof
add(DARK, kit.box, Vector((0, 1.68, 2.2)), (2.1, 0.1, 1.0))                    # cab back wall
add(DARK, kit.box, Vector((0, 2.86, 1.92)), (2.0, 0.3, 0.16))                  # dashboard
add(DARK, kit.box, Vector((-0.5, 2.0, 1.9)), (0.6, 0.5, 0.2))                  # seat (sits on the cab floor)
add(DARK, kit.box, Vector((-0.5, 1.78, 2.25)), (0.6, 0.14, 0.6))               # backrest (against the back wall)
col_d = Vector((0, -0.55, 0.5)).normalized()
hub = Vector((-0.5, 2.82, 1.78)) + col_d * 0.25   # low wheel: the road stays clear
wrot = Matrix(kit.frame(col_d)).transposed()
add(STEEL, tube, [Vector((-0.5, 2.82, 1.78)), hub], 0.035, sides=8)
add(DARK, revolve, [(0.2, 0, 0), (0.215, -0.024, 0), (0.235, -0.015, 0), (0.24, 0, 0), (0.235, 0.015, 0), (0.215, 0.024, 0)], 18, center=hub, rot=wrot, closed=True)
add(DARK, kit.box, hub, (0.46, 0.04, 0.05), rot=wrot)
# grille, bumper, headlights, mirrors, roof beacons
add(DARK, kit.box, Vector((0, 3.12, 1.25)), (1.4, 0.06, 0.6))
for z in (1.05, 1.18, 1.31, 1.44):
    add(STEEL, kit.box, Vector((0, 3.16, z)), (1.36, 0.05, 0.05))
add(STEEL, kit.box, Vector((0, 3.25, 0.72)), (2.4, 0.3, 0.26))
for sx in (-1, 1):
    add(LAMP, revolve, [(0.13, 0, 0), (0.125, 0.03, 0), (0.09, 0.06, 0), (0.04, 0.075, 0)], 12, center=Vector((sx * 0.88, 3.1, 1.25)), rot=Matrix.Rotation(-math.pi / 2, 3, "X"), bottom_mat=0, top_mat=0)
    add(DARK, tube, [Vector((sx * 1.12, 2.95, 2.1)), Vector((sx * 1.38, 3.0, 2.15))], 0.025, sides=6)
    add(DARK, kit.box, Vector((sx * 1.42, 3.0, 2.05)), (0.08, 0.22, 0.36))   # mirror head
    add(SIGNAL, revolve, [(0.12, 0, 0), (0.12, 0.1, 0), (0.07, 0.18, 0), (0.03, 0.2, 0)], 12, center=Vector((sx * 0.7, 2.5, 2.8)), bottom_mat=0, top_mat=0)
# --- tank: rib bands, rear dome, top hatch, walkway rail, ladder
TC, TR = Vector((0, -0.75, 2.0)), 1.05
rot = Matrix.Rotation(-math.pi / 2, 3, "X")   # revolve axis along -Y (front cap at the cab, dome at the rear)
prof = [(0.5, -2.4, 0), (TR - 0.05, -2.2, 0), (TR, -1.9, 0), (TR, 2.3, 0), (TR - 0.06, 2.35, 0)]
add(TANK, revolve, [(r, -h, m) for r, h, m in prof], 20, center=TC, rot=rot, bottom_mat=0, top_mat=0)
for y in (-2.6, -1.6, -0.6, 0.4, 1.3):
    add(YEL, revolve, [(TR - 0.02, -0.07, 0), (TR + 0.04, -0.05, 0), (TR + 0.04, 0.05, 0), (TR - 0.02, 0.07, 0)], 20, center=Vector((0, y, 2.0)), rot=rot, bottom_mat=0, top_mat=0)
for y in (-2.0, 0.6):  # cradles down to the chassis
    add(DARK, kit.box, Vector((0, y, 1.05)), (1.5, 0.25, 0.5))
add(STEEL, revolve, [(0.3, -0.05, 0), (0.32, 0.12, 0), (0.24, 0.16, 0)], 14, center=Vector((0, -1.2, 2.98)), bottom_mat=0, top_mat=0)   # hatch
add(DARK, tube, bez(Vector((-0.12, -1.2, 3.1)), Vector((0, -1.2, 3.34)), Vector((0.12, -1.2, 3.1)), 7), 0.022, sides=6)  # hatch handle
for sx in (-1, 1):
    rail = [(0.42, -2.35, 2.92), (0.47, -2.33, 3.1), (0.5, -2.27, 3.2), (0.5, -2.15, 3.25), (0.5, 0.75, 3.25), (0.5, 0.86, 3.21), (0.48, 0.94, 3.12), (0.45, 0.98, 3.0), (0.42, 1.0, 2.92)]
    add(STEEL, tube, [Vector((sx * x, y, z)) for x, y, z in rail], 0.025, sides=6)  # walkway rail, smooth bends
for x in (-0.75, -0.45):   # rear ladder (left)
    add(STEEL, tube, [Vector((x, -3.05, 0.75)), Vector((x, -3.05, 2.3)), Vector((x, -3.02, 2.5)), Vector((x, -2.95, 2.65)), Vector((x, -2.85, 2.75))], 0.025, sides=6)
for z in (1.0, 1.35, 1.7, 2.05, 2.35):
    add(STEEL, tube, [Vector((-0.76, -3.05, z)), Vector((-0.44, -3.05, z))], 0.02, sides=6)
# --- the hose: corrugated, from the tank front-top, over the right fender, down to a flared nozzle on the ice
path = bez(Vector((0.65, 1.0, 2.55)), Vector((1.35, 3.4, 3.6)), Vector((1.1, 4.0, 0.62)), 26)
add(DARK, tube, path, 0.22, sides=12, rfn=lambda t: 1.0 + 0.07 * (int(t * 25) % 2))  # corrugations
end = path[-1]
add(STEEL, revolve, [(0.17, 0.05, 0), (0.25, 0.05, 0), (0.28, -0.12, 0), (0.4, -0.3, 0), (0.44, -0.36, 0), (0.4, -0.38, 0), (0.33, -0.3, 0), (0.2, -0.12, 0)], 14,
    center=end, closed=True)  # flared nozzle: a thick-walled bell, closed loop profile
add(STEEL, kit.box, Vector((1.05, 3.1, 1.85)), (0.3, 0.3, 0.4))                # hose clamp on the cab corner
# --- axles (they carry the wheels), then wheels: singles at the front, duals at the rear, all treaded
for y in (2.35, -1.15, -2.25):
    add(DARK, tube, [Vector((-1.45, y, WR)), Vector((1.45, y, WR))], 0.09, sides=8)
    add(DARK, kit.box, Vector((0, y, (WR + 0.72) / 2)), (1.3, 0.16, 0.72 - WR + 0.1))   # spring hanger up to the rails
for sx in (-1, 1):
    for y, dual in ((2.35, False), (-1.15, True), (-2.25, True)):
        for k in ((0, 1) if dual else (0,)):
            c = Vector((sx * (1.0 + k * 0.35), y, WR))   # duals 3 cm apart (no shared sidewall)
            add(TIRE, revolve, [(0.3, -0.15, 0), (0.46, -0.16, 0), (WR, -0.1, 0), (WR, 0.1, 0), (0.46, 0.16, 0), (0.3, 0.15, 0)], 20, center=c,
                rot=Matrix.Rotation(math.pi / 2, 3, "Y"), bottom_mat=0, top_mat=0, rfn=lambda j, i: 1.05 if (j in (2, 3) and i % 2) else 1.0)
        add(STEEL, revolve, [(0.33, 0.13, 0), (0.24, 0.18, 0), (0.12, 0.2, 0), (0.05, 0.21, 0)], 10, center=Vector((sx * (1.0 + (0.35 if dual else 0)), y, WR)),
            rot=Matrix.Rotation(sx * math.pi / 2, 3, "Y"), bottom_mat=0, top_mat=0)
    add(YEL, kit.strip, [Vector((sx * 1.05, 2.35 + 0.66 * math.cos(a), WR + 0.66 * math.sin(a))) for a in [math.pi * k / 8 for k in range(9)]],
        [Vector((0, math.cos(math.pi * k / 8), math.sin(math.pi * k / 8))) for k in range(9)], 0.42, 0.06)   # front fender
E = {"bevel": 0.025, "bevel_angle": 50, "smooth": 35}
kit.split_by_material(bm, [("Yellow", M[0], {"bevel": 0.04, "bevel_angle": 50, "segments": 2, "smooth": 35}), ("Dark", M[1], E), ("Steel", M[2], E),
                           ("Tank", M[3], {"bevel": 0.03, "bevel_angle": 50, "smooth": 40}), ("Lamp", M[4], {"bevel": 0.01, "bevel_angle": 50}),
                           ("Signal", M[5], {"bevel": 0.01, "bevel_angle": 50, "smooth": 40}), ("Tire", M[6], {"bevel": 0.01, "bevel_angle": 50, "smooth": 40})], col)
save_eye(col, Vector((-0.5, 2.0, 2.33)), HERE, SPEC["id"])
rep = kit.publish(col, SPEC, HERE)
