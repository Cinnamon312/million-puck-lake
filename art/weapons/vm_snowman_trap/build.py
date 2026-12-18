"""Snowman trap held in one mitten (slot 6). Tossed on the ice it pops up; whoever steps on it gets frozen inside
a giant snowman for a few seconds.
Intent: a cheeky little snowman standing on a spring-loaded pressure plate with a glowing snowflake ring.
3 detail levels: (1) three snowballs on a plate, (2) top hat, scarf with a hanging tail, carrot nose, stick arms
thrown up, (3) coal eyes, smile and buttons, twig fingers, plate teeth, glowing ring, hat band.
Asymmetry: scarf tail on the left, one arm higher than the other. Built at S of full size; the game scales it.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from wkit import Build, spec, kit, tube, T, Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = spec("vm_snowman_trap", "First-person snowman trap on a pressure plate in a knit mitten", budget=6000, size=(0.5, 1.6), mats=9)
b = Build([("Snow", "#F2F6FF", {"rough": 0.8}), ("Dark", "#2A2B30", {"rough": 0.6}), ("Carrot", "#F08A24", {"rough": 0.6}),
           ("Wood", "#5E3A24", {"rough": 0.8}), ("Red", "#C8372D", {"rough": 0.7}), ("Glow", "#8FE3FF", {"rough": 0.2, "emit": 1.5})])
S = 0.4
B = T + Vector((0, 0.04, 0.035))                          # plate centre, bottom
v = lambda x, y, z: B + Vector((x, y, z)) * S
b.rev([(0.3 * S, 0, "Dark"), (0.31 * S, 0.02 * S, "Dark"), (0.3 * S, 0.04 * S, "Glow")], 24, B, rot=None, bottom="Dark", top="Glow")
for k in range(10):                                        # plate teeth
    a = k * 2 * math.pi / 10
    b.add("Dark", kit.box, v(0.3 * math.cos(a), 0.3 * math.sin(a), 0.045), (0.05 * S, 0.05 * S, 0.06 * S), rot=Matrix.Rotation(a, 3, "Z"))
b.add("Snow", kit.rock, v(0, 0, 0.24), 0.24 * S, scale=(1, 1, 0.92), seed=1, subdiv=3, amp=0.05, flat_bottom=B.z + 0.02 * S)
b.add("Snow", kit.rock, v(0, 0, 0.52), 0.17 * S, seed=2, subdiv=3, amp=0.05)
b.add("Snow", kit.rock, v(0, 0, 0.74), 0.12 * S, seed=3, subdiv=3, amp=0.04)
for x in (-0.04, 0.04):
    b.add("Dark", kit.rock, v(x, 0.105, 0.77), 0.02 * S, seed=4, subdiv=1, amp=0.1)
for k in range(5):
    a = -0.6 + k * 0.3
    b.add("Dark", kit.rock, v(0.065 * math.sin(a), 0.11 - 0.01 * abs(a), 0.715 - 0.025 * math.cos(a) + 0.025), 0.014 * S, seed=5 + k, subdiv=1, amp=0.1)
for z in (0.46, 0.53, 0.6):
    b.add("Dark", kit.rock, v(0, 0.16 - abs(z - 0.53) * 0.3, z), 0.02 * S, seed=int(z * 100), subdiv=1, amp=0.1)
b.rev([(0.022 * S, 0, "Carrot"), (0.018 * S, 0.05 * S, "Carrot"), (0.01 * S, 0.1 * S, "Carrot"), (0.004 * S, 0.13 * S, "Carrot")], 8,
      v(0, 0.09, 0.745), bottom="Carrot", top="Carrot")                                  # carrot nose (along +Y)
for sx, up in ((-1, 0.82), (1, 0.7)):                                                    # stick arms, left one higher
    hand = v(sx * 0.34, 0.02, up)
    b.add("Wood", tube, [v(sx * 0.1, 0, 0.55), v(sx * 0.24, 0.01, 0.62), hand], 0.022 * S, sides=6)
    for k in (-1, 1):
        b.add("Wood", tube, [hand + Vector((sx * 0.01, 0.006 * k, 0.012 * k)) * S, hand + Vector((sx * 0.05, 0, 0.04 + 0.03 * k)) * S], 0.016 * S, sides=6)
b.rev([(0.118 * S, 0, "Red"), (0.135 * S, 0.01 * S, "Red"), (0.135 * S, 0.05 * S, "Red"), (0.118 * S, 0.06 * S, "Red")], 18, v(0, 0, 0.6), rot=None, bottom="Red", top="Red")
b.add("Red", kit.box, v(-0.09, 0.08, 0.53), (0.05 * S, 0.02 * S, 0.14 * S), rot=Matrix.Rotation(0.25, 3, "Y"))  # scarf tail
b.rev([(0.11 * S, 0, "Dark"), (0.115 * S, 0.012 * S, "Dark"), (0.07 * S, 0.016 * S, "Dark"), (0.068 * S, 0.11 * S, "Dark"), (0.06 * S, 0.12 * S, "Dark")],
      18, v(0, 0, 0.83), rot=None, bottom="Dark", top="Dark")                                 # top hat
b.rev([(0.068 * S, 0, "Red"), (0.073 * S, 0.004 * S, "Red"), (0.073 * S, 0.026 * S, "Red"), (0.068 * S, 0.03 * S, "Red")], 18, v(0, 0, 0.855), rot=None, bottom="Red", top="Red")
b.arms(two=False, grip=T, arm_r=(0.1, -1, -0.6))
rep = b.publish(SPEC, HERE)
