"""Snowball launcher ("Flurry Pump"), first person in two mittens. Rapid-fire knockback weapon (slot 2).
Intent: a chunky teal pump-action tube launcher with a caged hopper of snowballs on top. 3 detail levels:
(1) barrel, flared frosty muzzle, hopper, pistol grip, stock, (2) ribbed pump forend, wire cage around four
snowballs, domed hopper cap, trigger guard, butt pad, (3) red stripe band, snow ring on the muzzle, taped grip,
pressure gauge (left), CO2 canister (right), snowflake decal on the stock. Asymmetry: gauge left, canister right.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from wkit import Build, spec, kit, tube, G, ALONG_NX, Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = spec("vm_snowball_launcher", "First-person teal snowball launcher with snowball hopper, in knit mittens")
b = Build([("Body", "#38A3B4", {"rough": 0.45}), ("Dark", "#2C2E35", {"rough": 0.6}), ("Steel", "#9AA4B4", {"rough": 0.35, "metal": 0.9}),
           ("Snow", "#F2F6FF", {"rough": 0.8}), ("Accent", "#C8372D", {"rough": 0.5})])
at = lambda x, y, z: G + Vector((x, y, z))
AX = 0.10  # barrel axis height above the grip
b.add("Body", tube, [at(0, -0.14, AX), at(0, 0.5, AX)], 0.042, sides=14)                       # barrel
b.rev([(0.03, 0, "Body"), (0.055, 0, "Body"), (0.062, 0.05, "Body"), (0.075, 0.11, "Body"), (0.07, 0.13, "Body"), (0.05, 0.13, "Dark")],
      18, at(0, 0.48, AX), bottom="Body", top="Dark")                                              # flared muzzle, dark bore
b.torus("Snow", at(0, 0.58, AX), 0.07, 0.012, steps=18)                                            # frosty ring on the flare
b.rev([(0.04, 0, "Accent"), (0.046, 0.004, "Accent"), (0.046, 0.026, "Accent"), (0.04, 0.03, "Accent")], 14, at(0, 0.4, AX), bottom="Accent", top="Accent")
b.rev([(0.04, 0, "Dark")] + [(0.058 if k % 2 else 0.052, 0.01 + k * 0.016, "Dark") for k in range(10)] + [(0.04, 0.17, "Dark")],
      16, at(0, 0.18, AX), bottom="Dark", top="Dark")                                              # ribbed pump forend
# hopper: base disc on the barrel, four snowballs, wire cage, domed cap
H = at(0, 0.08, 0.135)
b.rev([(0.075, 0, "Steel"), (0.078, 0.01, "Steel"), (0.075, 0.02, "Steel")], 16, H, rot=None, bottom="Steel", top="Steel")
for k, (x, y, z) in enumerate(((-0.03, -0.02, 0.055), (0.035, -0.01, 0.06), (0, 0.035, 0.055), (0.0, 0.0, 0.11))):
    b.add("Snow", kit.rock, H + Vector((x, y, z)), 0.04, seed=k + 3, subdiv=2, amp=0.05)
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    c, s = math.cos(a), math.sin(a)
    b.add("Steel", tube, [H + Vector((0.066 * c, 0.066 * s, 0.015)), H + Vector((0.085 * c, 0.085 * s, 0.075)), H + Vector((0.045 * c, 0.045 * s, 0.15))], 0.006, sides=6)
b.rev([(0.055, 0, "Body"), (0.05, 0.02, "Body"), (0.032, 0.035, "Body"), (0.012, 0.04, "Body")], 16, H + Vector((0, 0, 0.14)), rot=None, bottom="Body", top="Body")
# pistol grip (raked back), tape wraps, trigger guard, trigger
rake = Matrix.Rotation(-0.3, 3, "X")
gax = rake @ Vector((0, 0, 1))
b.add("Dark", kit.box, at(0, -0.015, 0.0), (0.042, 0.065, 0.15), rot=rake)
for k in (-0.04, 0.0, 0.04):
    b.add("Snow", kit.box, at(0, -0.015, 0.0) + gax * k, (0.047, 0.07, 0.016), rot=rake)
b.add("Steel", tube, [at(0, 0.02, 0.07), at(0, 0.03, 0.01), at(0, 0.085, 0.005), at(0, 0.1, 0.07)], 0.007, sides=6)
b.add("Accent", kit.box, at(0, 0.05, 0.045), (0.012, 0.014, 0.045), rot=Matrix.Rotation(0.25, 3, "X"))
# stock + butt pad + snowflake decal (right side)
b.add("Body", kit.box, at(0, -0.21, 0.085), (0.05, 0.16, 0.075))
b.add("Snow", kit.box, at(0, -0.29, 0.085), (0.056, 0.03, 0.088))
for k in range(3):
    b.add("Snow", kit.box, at(0.026, -0.205, 0.085), (0.004, 0.05, 0.007), rot=Matrix.Rotation(k * math.pi / 3, 3, "X"))
# pressure gauge (left) and CO2 canister (right)
b.rev([(0.026, 0, "Steel"), (0.03, 0.008, "Steel"), (0.03, 0.016, "Steel"), (0.025, 0.02, "Snow")], 14, at(-0.03, 0.1, AX), rot=ALONG_NX, bottom="Steel", top="Snow")
b.add("Accent", kit.box, at(-0.051, 0.1, AX + 0.006), (0.006, 0.006, 0.024), rot=Matrix.Rotation(0.6, 3, "X"))
b.rev([(0.012, 0, "Steel"), (0.022, 0.006, "Steel"), (0.025, 0.02, "Steel"), (0.025, 0.14, "Steel"), (0.022, 0.155, "Steel"), (0.012, 0.16, "Steel")],
      12, at(0.055, 0.0, 0.07), bottom="Steel", top="Steel")
b.arms()
rep = b.publish(SPEC, HERE)
