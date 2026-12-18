"""Ice-patch grenade held in one mitten (slot 5). Lands and freezes a super-slippery patch of ice.
Intent: a frosty crystal-studded orb in a steel band with a fuse cap, pull ring and lever, so it reads as a
cartoon grenade made of ice. 3 detail levels: (1) orb + band, (2) seven radiating ice crystals, fuse cap, lever,
(3) pull ring, red safety tab, glowing inner core. Asymmetry: ring and tab on one side, lever on the other.
The game reuses this model (arms hidden) as the thrown grenade; its centre is C below.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from wkit import Build, spec, kit, tube, T, Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = spec("vm_ice_grenade", "First-person ice-crystal grenade in a knit mitten", budget=4500, size=(0.5, 1.6))
b = Build([("Ice", "#9FD3F5", {"rough": 0.15, "emit": 0.3}), ("Glow", "#D8F4FF", {"rough": 0.1, "emit": 1.2}), ("Steel", "#9AA4B4", {"rough": 0.35, "metal": 0.9}),
           ("Accent", "#C8372D", {"rough": 0.5})])
C = T + Vector((-0.01, 0.03, 0.085))
b.add("Ice", kit.rock, C, 0.072, seed=4, subdiv=3, amp=0.05)
b.add("Glow", kit.rock, C + Vector((0.0, 0.03, 0.0)), 0.05, seed=9, subdiv=2, amp=0.1)
gold = math.pi * (3 - math.sqrt(5))
for k in range(7):                                              # crystals around the upper/front hemisphere
    y = 0.85 - k * 0.24
    r = math.sqrt(max(0.0, 1 - y * y))
    d = Vector((math.cos(k * gold) * r, math.sin(k * gold) * r, y)).normalized()
    b.add("Glow" if k % 3 == 0 else "Ice", kit.crystal, C + d * 0.05, d, 0.022, 0.05, tip=1.3, sides=6, spin=k)
b.torus("Steel", C, 0.074, 0.009, rot=None, steps=24)           # equator band
b.rev([(0.02, 0, "Steel"), (0.026, 0.02, "Steel"), (0.024, 0.035, "Steel"), (0.016, 0.04, "Steel")], 12, C + Vector((0, 0, 0.055)), rot=None, bottom="Steel", top="Steel")
b.torus("Steel", C + Vector((0.032, 0, 0.098)), 0.02, 0.004, rot=Matrix.Rotation(math.pi / 2, 3, "X"), steps=16, sides=6)  # pull ring
b.add("Accent", kit.box, C + Vector((0.018, 0, 0.09)), (0.022, 0.01, 0.014))
b.add("Steel", tube, [C + Vector((-0.018, 0, 0.088)), C + Vector((-0.06, 0, 0.055)), C + Vector((-0.068, 0, 0.0))], 0.006, sides=6)  # lever
b.arms(two=False, grip=T, arm_r=(0.1, -1, -0.6))
rep = b.publish(SPEC, HERE)
