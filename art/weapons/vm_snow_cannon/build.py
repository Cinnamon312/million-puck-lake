"""Snow-cannon blower, first person in two mittens. Hold to blast a cone of snow that shoves people (slot 4).
Intent: an orange finned drum with a big flared bell nozzle crusted with snow, fed by a hopper heaped with snow.
3 detail levels: (1) drum, bell nozzle, hopper, grips, (2) cooling fins, snow heap, feed hose, motor block under
the drum, (3) white band, snow lumps on the bell rim, hand crank with a red knob (left), motor fins.
Asymmetry: crank left, hose right.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from wkit import Build, spec, kit, tube, bez, G, Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = spec("vm_snow_cannon", "First-person orange snow-cannon blower with a snow hopper, in knit mittens")
b = Build([("Body", "#F08A24", {"rough": 0.4}), ("Dark", "#2C2E35", {"rough": 0.6}), ("Steel", "#9AA4B4", {"rough": 0.35, "metal": 0.9}),
           ("Snow", "#F2F6FF", {"rough": 0.8}), ("Accent", "#C8372D", {"rough": 0.5})])
at = lambda x, y, z: G + Vector((x, y, z))
AX = 0.1
fins = [(0.06, 0, "Dark"), (0.08, 0.01, "Body")] + [(0.092 if k % 2 else 0.084, 0.03 + k * 0.03, "Body") for k in range(16)] + [(0.07, 0.53, "Body")]
b.rev(fins, 18, at(0, -0.1, AX), bottom="Dark", top="Body")                                       # finned drum
b.rev([(0.088, 0, "Snow"), (0.097, 0.005, "Snow"), (0.097, 0.035, "Snow"), (0.088, 0.04, "Snow")], 18, at(0, 0.28, AX), bottom="Snow", top="Snow")
b.rev([(0.06, 0, "Steel"), (0.085, 0.02, "Steel"), (0.1, 0.1, "Steel"), (0.13, 0.2, "Steel"), (0.165, 0.28, "Steel"), (0.168, 0.3, "Steel"), (0.15, 0.305, "Dark")],
      24, at(0, 0.41, AX), bottom="Steel", top="Dark")                                             # bell nozzle, dark mouth
for k in range(7):
    a = k * 2 * math.pi / 7 + 0.3
    b.add("Snow", kit.rock, at(0.16 * math.cos(a), 0.705, AX + 0.16 * math.sin(a)), 0.024, seed=k + 11, subdiv=2, amp=0.2)
H = at(0, 0.12, AX + 0.06)
b.rev([(0.06, 0, "Steel"), (0.085, 0.08, "Steel"), (0.09, 0.13, "Steel"), (0.085, 0.135, "Steel")], 16, H, rot=None, bottom="Steel", top="Steel")
b.add("Snow", kit.rock, H + Vector((0, 0, 0.14)), 0.08, scale=(1, 1, 0.55), seed=5, subdiv=3, amp=0.15)  # heaped snow
b.add("Dark", tube, bez(at(0.07, 0.16, AX + 0.15), at(0.13, 0.3, AX + 0.12), at(0.05, 0.4, AX + 0.05), 8), 0.015, sides=8)  # feed hose
b.add("Steel", tube, [at(-0.07, 0.05, AX), at(-0.13, 0.05, AX), at(-0.13, 0.05, AX + 0.08)], 0.01, sides=6)       # crank
b.add("Accent", kit.rock, at(-0.13, 0.05, AX + 0.1), 0.022, seed=2, subdiv=2, amp=0.02)
b.add("Dark", kit.box, at(0, 0.08, AX - 0.1), (0.1, 0.16, 0.06))                                 # motor block
for k in range(4):
    b.add("Steel", kit.box, at(0, 0.03 + k * 0.035, AX - 0.135), (0.11, 0.012, 0.02))
rake = Matrix.Rotation(-0.3, 3, "X")
gax = rake @ Vector((0, 0, 1))
b.add("Dark", kit.box, at(0, -0.015, 0.0), (0.042, 0.065, 0.15), rot=rake)
for k in (-0.04, 0.0, 0.04):
    b.add("Snow", kit.box, at(0, -0.015, 0.0) + gax * k, (0.047, 0.07, 0.016), rot=rake)
b.add("Steel", tube, [at(0, 0.02, 0.07), at(0, 0.03, 0.01), at(0, 0.085, 0.005), at(0, 0.1, 0.07)], 0.007, sides=6)
b.add("Accent", kit.box, at(0, 0.05, 0.045), (0.012, 0.014, 0.045), rot=Matrix.Rotation(0.25, 3, "X"))
b.add("Dark", kit.box, at(0, 0.27, -0.01), (0.035, 0.045, 0.1))                                 # foregrip
b.arms()
rep = b.publish(SPEC, HERE)
