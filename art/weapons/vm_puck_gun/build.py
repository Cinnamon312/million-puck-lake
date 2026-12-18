"""Slapshot puck gun, first person in two mittens. Heavy single-shot that sends people flying (slot 3).
Intent: a red boxy blaster with a flat puck slot for a barrel and a puck peeking out of it, fed from a roll of
pucks on the left, fired by a cocked mini hockey stick on the right. 3 detail levels: (1) housing, flat barrel,
grips, (2) puck in the muzzle with its printed band, side magazine roll of five pucks in a rail cradle, stick
hammer on a hub, steel muzzle frame, (3) racing stripe, taped grip and stick, bolts, trigger guard.
Asymmetry: magazine left, hammer right.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from wkit import Build, spec, kit, tube, G, ALONG_Y, Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = spec("vm_puck_gun", "First-person slapshot puck gun with a puck magazine and stick hammer, in knit mittens", mats=9)
b = Build([("Body", "#C8372D", {"rough": 0.45}), ("Dark", "#2C2E35", {"rough": 0.6}), ("Steel", "#9AA4B4", {"rough": 0.35, "metal": 0.9}),
           ("Rubber", "#24262D", {"rough": 0.4}), ("Cream", "#EFE3C8", {"rough": 0.7}), ("Wood", "#C8995A", {"rough": 0.6})])
at = lambda x, y, z: G + Vector((x, y, z))
AX = 0.11
b.add("Body", kit.box, at(0, 0.2, AX), (0.13, 0.46, 0.1))                                       # housing
b.add("Dark", kit.box, at(0, 0.5, AX), (0.19, 0.26, 0.07))                                      # flat puck barrel
for x, z, sx, sz in ((0, 0.042, 0.21, 0.016), (0, -0.042, 0.21, 0.016), (-0.1, 0, 0.016, 0.1), (0.1, 0, 0.016, 0.1)):
    b.add("Steel", kit.box, at(x, 0.62, AX + z), (sx, 0.024, sz))                                # muzzle frame
def puck(c, rot, r=0.08, h=0.065):
    b.rev([(r - 0.005, 0, "Rubber"), (r, 0.008, "Rubber"), (r, h - 0.008, "Rubber"), (r - 0.005, h, "Rubber")], 16, c, rot=rot, bottom="Rubber", top="Rubber")
    d = (rot @ Vector((0, 0, 1))) if rot else Vector((0, 0, 1))
    b.rev([(r - 0.002, 0, "Cream"), (r + 0.002, 0.003, "Cream"), (r + 0.002, h * 0.25, "Cream"), (r - 0.002, h * 0.25 + 0.003, "Cream")], 16,
          c + d * h * 0.37, rot=rot, bottom="Cream", top="Cream")                                # printed band
puck(at(0, 0.63, AX - 0.0325), None)                                                           # loaded puck peeking out
for k in range(5):                                                                             # magazine roll (left)
    puck(at(-0.12, -0.02 + k * 0.064, AX), ALONG_Y, r=0.06, h=0.066)
for z in (0.065, -0.065):
    b.add("Steel", tube, [at(-0.12, -0.04, AX + z), at(-0.12, 0.31, AX + z)], 0.009, sides=6)
for y in (-0.045, 0.315):
    b.add("Steel", kit.box, at(-0.11, y, AX), (0.13, 0.014, 0.15))
# stick hammer (right): hub, angled shaft, curved blade, tape
hub = at(0.07, -0.02, 0.13)
b.rev([(0.03, 0, "Steel"), (0.032, 0.01, "Steel"), (0.03, 0.03, "Steel")], 14, hub - Vector((0.01, 0, 0)), rot=Matrix.Rotation(math.pi / 2, 3, "Y"), bottom="Steel", top="Steel")
lean = Matrix.Rotation(0.9, 3, "X")
d = lean @ Vector((0, 0, 1))
b.add("Wood", kit.box, hub + Vector((0.03, 0, 0)) + d * 0.12, (0.022, 0.02, 0.26), rot=lean)
b.add("Dark", kit.box, hub + Vector((0.03, 0, 0)) + d * 0.25 + (lean @ Vector((0, -1, 0))) * 0.03, (0.018, 0.09, 0.035), rot=lean)
for k in (0.05, 0.08):
    b.add("Cream", kit.box, hub + Vector((0.03, 0, 0)) + d * k, (0.026, 0.024, 0.014), rot=lean)
b.add("Cream", kit.box, at(0, 0.2, AX + 0.052), (0.03, 0.44, 0.014))                              # racing stripe
for y in (0.02, 0.36):
    for z in (-0.03, 0.03):
        b.add("Steel", kit.rock, at(0.065, y, AX + z), 0.009, seed=int(y * 100), subdiv=1, amp=0.0)  # bolts
# grips
rake = Matrix.Rotation(-0.3, 3, "X")
gax = rake @ Vector((0, 0, 1))
b.add("Dark", kit.box, at(0, -0.015, 0.0), (0.042, 0.065, 0.15), rot=rake)
for k in (-0.04, 0.0, 0.04):
    b.add("Cream", kit.box, at(0, -0.015, 0.0) + gax * k, (0.047, 0.07, 0.016), rot=rake)
b.add("Steel", tube, [at(0, 0.02, 0.07), at(0, 0.03, 0.01), at(0, 0.085, 0.005), at(0, 0.1, 0.07)], 0.007, sides=6)
b.add("Body", kit.box, at(0, 0.05, 0.045), (0.012, 0.014, 0.045), rot=Matrix.Rotation(0.25, 3, "X"))
b.add("Dark", kit.box, at(0, 0.27, 0.01), (0.035, 0.045, 0.12))                                 # foregrip
b.arms()
rep = b.publish(SPEC, HERE)
