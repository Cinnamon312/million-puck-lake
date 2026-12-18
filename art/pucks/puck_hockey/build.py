"""Hockey puck, LOD0 (drawn within ~10-25 m; up to ~3k on screen at once).
Intent: the game's hero object, a million of them. Glossy black vulcanised rubber disc, 0.34 x 0.065 m (cartoon-large).
Silhouette: flat disc with soft chamfered rims. 3 detail levels: (1) disc form + chamfers, (2) knurled grip band
around the side (18 ridges, how real pucks are gripped), (3) printed league logo on top: a thin red ring around a small cream
stripe (print kept under 20% of the top so a pile still reads black). Front/asymmetry: the stripe across the logo, so the yaw of each puck reads on the pile.
Budget: <= 300 tris (instanced up to thousands). One mesh per material: Rubber, PrintRed, PrintCream.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mplkit import kit, revolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "puck_hockey", "category": "pucks", "style": "cozy-winter-sunset", "budget_tris": 300, "tier": "collectible",
        "size_studs": (0.3, 0.4), "intent": "Hockey puck LOD0: chamfered rubber disc, knurled band, printed logo",
        "variations": "rare finds re-tint it in the shader (gold, silver ring, fish orange)",
        "allow_open": True,  # one closed solid split into per-material pieces
        "fill_range": (0.2, 0.97), "closeup_at": (0.0, 0.0, 0.06)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
M = [kit.material("Rubber", P["rubber"], rough=0.35), kit.material("PrintRed", P["print_red"], rough=0.5),
     kit.material("PrintCream", P["print_cream"], rough=0.5)]
R, T = 0.17, 0.065
RUB, RED, CREAM = 0, 1, 2
PROFILE = [(R - 0.016, 0, RUB), (R, 0.012, RUB), (R, T / 2, RUB), (R, T - 0.012, RUB), (R - 0.016, T, RUB),
           (0.074, T, RED), (0.062, T, RUB)]  # thin red logo ring, rubber centre (a pile must still read as black)
STEPS = 18
bm = bmesh.new()
# knurling: the mid-side ring alternates in/out -> 9 grip ridges catching the light
revolve(bm, PROFILE, STEPS, bottom_mat=RUB, top_mat=RUB, rfn=lambda j, i: (0.94 if i % 2 else 1.0) if j == 2 else 1.0)
# league stripe inside the ring: a thin raised cream bar (embedded 1 mm into the top face)
kit.box(bm, (0, 0, T + 0.0005), (0.09, 0.016, 0.003))
for f in bm.faces[-6:]:
    f.material_index = CREAM
kit.split_by_material(bm, [("Rubber", M[0], {"smooth": 35}), ("PrintRed", M[1], {}), ("PrintCream", M[2], {"bevel": 0.0008, "bevel_angle": 60})], col)
rep = kit.publish(col, SPEC, HERE)
