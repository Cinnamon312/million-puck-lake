"""Shared setup for Stage 2 weapon viewmodels (art/weapons/<id>/build.py).
Every weapon is built in camera space around EYE (looking +Y), held in knit mittens like the Stage 1 tools.
Two-handed guns: right mitten on the grip at G, left mitten under the forend at G + SUPPORT; barrel along +Y.
Throwables: one right mitten holding the item near T.
The game hides the Mitten/Cuff/Sleeve meshes to reuse the same model in bots' hands and as thrown objects."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from mplkit import kit, tube, tag, knit_mitten, save_eye, revolve, bez  # noqa: E402,F401

EYE = Vector((0, 0, 1.6))
G = EYE + Vector((0.28, 0.55, -0.32))   # grip; three.js camera space (0.28, -0.32, -0.55)
SUPPORT = Vector((0, 0.27, 0.03))        # left hand, relative to G
T = EYE + Vector((0.3, 0.5, -0.34))      # throwables: palm
ALONG_Y = Matrix.Rotation(-math.pi / 2, 3, "X")   # revolve axis +Z -> +Y
ALONG_NX = Matrix.Rotation(-math.pi / 2, 3, "Y")  # revolve axis +Z -> -X
P = kit.style("cozy-winter-sunset")["palette"]
ARMS = [("Mitten", P["mitten_red"], {"rough": 0.95}), ("Cuff", P["mitten_cuff"], {"rough": 0.95}), ("Sleeve", P["zamboni_blue"], {"rough": 0.7})]


class Build:
    def __init__(self, mats):
        """mats: [(name, hex, kit.material kwargs)]; the three arm materials are appended."""
        self.col = kit.reset()
        self.bm = bmesh.new()
        self.spec_mats = mats + ARMS
        self.M = [kit.material(n, h, **k) for n, h, k in self.spec_mats]
        self.i = {n: k for k, (n, _, _) in enumerate(self.spec_mats)}

    def add(self, mat, fn, *a, **k):
        s = len(self.bm.faces)
        r = fn(self.bm, *a, **k)
        tag(self.bm, s, self.i[mat])
        return r

    def rev(self, profile, steps, center, rot=ALONG_Y, bottom=None, top=None, **k):
        """revolve with material names: profile [(r, z, name)], caps by name."""
        pr = [(r, z, self.i[m]) for r, z, m in profile]
        return revolve(self.bm, pr, steps, center=center, rot=rot, bottom_mat=self.i[bottom] if bottom else None,
                       top_mat=self.i[top] if top else None, **k)

    def torus(self, mat, center, R, r, rot=ALONG_Y, steps=20, sides=8):
        prof = [(R + r * math.cos(2 * math.pi * k / sides), r * math.sin(2 * math.pi * k / sides), self.i[mat]) for k in range(sides)]
        return revolve(self.bm, prof, steps, center=center, rot=rot, closed=True)

    def arms(self, two=True, grip=None, arm_r=(0.05, -1, -0.4), arm_l=(-0.5, -1, -0.15)):
        a, b, c = self.i["Mitten"], self.i["Cuff"], self.i["Sleeve"]
        knit_mitten(self.bm, grip or G, Vector(arm_r), a, b, c, size=1.25, seed=2, sleeve_len=0.75)
        if two:
            knit_mitten(self.bm, G + SUPPORT, Vector(arm_l), a, b, c, size=1.25, seed=7, sleeve_len=0.9)

    def publish(self, spec, here, bevel=0.004):
        E = {"bevel": bevel, "bevel_angle": 60, "smooth": 35}
        arm = {"Mitten": {"smooth": 60}, "Cuff": {"bevel": 0.006, "bevel_angle": 60, "smooth": 50},
               "Sleeve": {"bevel": 0.01, "bevel_angle": 60, "smooth": 50}}
        parts = [(n, self.M[k], arm.get(n, E)) for k, (n, _, _) in enumerate(self.spec_mats)]
        kit.split_by_material(self.bm, parts, self.col)
        save_eye(self.col, EYE, here, spec["id"])
        return kit.publish(self.col, spec, here)


def spec(aid, intent, budget=6000, size=(0.7, 2.4), mats=8):
    return {"id": aid, "category": "weapons", "style": "cozy-winter-sunset", "budget_tris": budget, "tier": "prop",
            "size_studs": size, "intent": intent, "fill_range": (0.03, 0.9), "max_complexity": 14.0,
            "max_materials": mats, "allow_see_through": True}
