"""Hockey puck, LOD1 (drawn from ~10 m out to the fog; up to ~60k on screen at once).
Intent: the same puck at a distance, 16 tris: hexagonal prism, top cap, no bottom (pucks lie flat; the
renderer only tilts them ~9 degrees). Colour: rubber sides, a slightly lighter top so pile surfaces read in the
low sunset light. Budget <= 20 tris.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import bmesh  # noqa: E402
from mplkit import kit, revolve  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = {"id": "puck_hockey_lod1", "category": "pucks", "style": "cozy-winter-sunset", "budget_tris": 20, "tier": "collectible",
        "size_studs": (0.3, 0.4), "intent": "Hockey puck LOD1: 16-tri hex prism for distant piles",
        "allow_open": True, "allow_hard_edges": True,  # 16 tris: a bevel would quadruple the far-field cost
        "fill_range": (0.2, 0.97)}
P = kit.style("cozy-winter-sunset")["palette"]
col = kit.reset()
M = [kit.material("Rubber", P["rubber"], rough=0.35), kit.material("RubberTop", "#30333C", rough=0.35)]
bm = bmesh.new()
revolve(bm, [(0.17, 0, 0), (0.17, 0.065, 0)], 6, top_mat=1)
kit.split_by_material(bm, [("Rubber", M[0], {}), ("RubberTop", M[1], {})], col)
rep = kit.publish(col, SPEC, HERE)
