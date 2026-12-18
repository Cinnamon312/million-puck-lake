"""Snowy pine (instanced 70-240 times around the shore, so <= 1.2k tris).
Intent: a cozy storybook spruce at sunset. Silhouette: 4 stacked, slightly drooping skirts that step in (a clear
Christmas-tree outline), a leaning top tuft. 3 detail levels: (1) tiers + trunk, (2) scalloped, drooping skirt edges
(each tier rotated so scallops never line up), (3) snow caps that sit on each tier and drip over the scallops, with
a thicker cap on the windward (+X) side. Asymmetry: the top tuft leans and the snow is heavier on one side.
Materials: Bark, Needles, NeedlesDark (alternating tiers for depth), Snow.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402
from mplkit import kit, revolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "pine_snowy", "category": "nature", "style": "cozy-winter-sunset", "budget_tris": 1200, "tier": "prop",
        "size_studs": (7, 11), "intent": "Instanced snowy pine: 4 scalloped drooping tiers, dripping snow caps",
        "variations": "random yaw + scale 0.8-1.7 per instance", "closeup_at": (0.6, 0.6, 6.5)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
M = [kit.material("Bark", P["wood_dark"], rough=0.9), kit.material("Needles", "#2D5A4E", rough=0.8),
     kit.material("NeedlesDark", "#244A41", rough=0.8), kit.material("Snow", P["snow"], rough=0.6)]
BARK, NEED, NEED2, SNOW = 0, 1, 2, 3
STEPS, LOBES = 14, 7
bm = bmesh.new()
revolve(bm, [(0.42, 0, BARK), (0.36, 0.8, BARK), (0.22, 2.2, BARK)], 8, bottom_mat=BARK, top_mat=BARK,
        rfn=lambda j, i: 1 + 0.08 * math.sin(i * 2.1 + j))  # gnarly trunk, top hidden inside the first tier

TIERS = [(1.3, 2.4, 2.6), (2.9, 1.95, 2.3), (4.3, 1.5, 2.0), (5.6, 1.05, 1.9)]  # base z, radius, height
for k, (z, r, h) in enumerate(TIERS):
    spin = k * 0.9
    mat = NEED if k % 2 == 0 else NEED2
    scal = lambda i, amp: 1 + amp * math.cos(LOBES * (2 * math.pi * i / STEPS) + spin)
    # skirt: underside ring -> scalloped rim -> tip (narrow top cap hidden under the next tier / snow)
    rings = revolve(bm, [(r * 0.45, z + 0.35, mat), (r, z, mat), (r * 0.12, z + h, mat)], STEPS, bottom_mat=mat, top_mat=mat,
                    rfn=lambda j, i: scal(i, 0.13) if j == 1 else 1.0)
    for i, v in enumerate(rings[1]):  # rim droops at the scallop tips
        v.co.z -= 0.22 * max(0.0, math.cos(LOBES * (2 * math.pi * i / STEPS) + spin))
    # snow cap: a shell on the upper 60% of the tier, sunk into it; its rim drips between the scallops
    zc, rc = z + h * 0.38, r * 0.66
    snow = revolve(bm, [(rc * 0.55, zc + 0.12, SNOW), (rc * 1.04, zc - 0.05, SNOW), (r * 0.1, z + h + 0.07, SNOW)], STEPS,
                   bottom_mat=SNOW, top_mat=SNOW, rfn=lambda j, i: (scal(i, 0.1) * (1.06 if math.cos(2 * math.pi * i / STEPS) > 0.3 else 1.0)) if j == 1 else 1.0)
    for i, v in enumerate(snow[1]):
        v.co.z -= 0.16 * max(0.0, -math.cos(LOBES * (2 * math.pi * i / STEPS) + spin))  # drips sit between scallop tips
# leaning top tuft with a snow dollop
tip = revolve(bm, [(0.32, 6.9, NEED), (0.05, 8.3, NEED)], 7, bottom_mat=NEED, top_mat=NEED)
for v in tip[1]:
    v.co.x += 0.25
kit.rock(bm, Vector((0.18, 0, 7.75)), 0.16, scale=(1.2, 1, 0.8), seed=3, subdiv=1, amp=0.1)
for f in bm.faces[-20:]:
    f.material_index = SNOW
E = {"bevel": 0.05, "bevel_angle": 70}
kit.split_by_material(bm, [("Bark", M[0], E), ("Needles", M[1], E), ("NeedlesDark", M[2], E), ("Snow", M[3], {**E, "smooth": 40})], col)
rep = kit.publish(col, SPEC, HERE)
