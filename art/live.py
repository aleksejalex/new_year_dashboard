"""Pictures and numbers for the live 3D tree: real needle twigs as cut-outs, forest trees as cut-outs, the scene as one small file.

usage: python live.py <work folder with scene.npz and pano.exr> <output folder>
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *
from PIL import Image

work, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
s = reset()
mats = foliage_materials()
for m in bpy.data.materials:                                       # no night haze in the cut-outs
    if "fog" in m:
        nt = m.node_tree
        o = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        nt.links.new(next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED").outputs[0], o.inputs["Surface"])
s.render.film_transparent = True
w = bpy.data.worlds.new("dome")
s.world = w
w.use_nodes = True
dome = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
dome.inputs["Color"].default_value = (1, 1, 1, 1)


def ortho(loc, look, width, up="Y"):
    c = bpy.data.cameras.new("o")
    c.type, c.ortho_scale = "ORTHO", width
    o = bpy.data.objects.new("o", c)
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", up).to_euler()
    s.collection.objects.link(o)
    s.camera = o


def shot(px, py, samples):
    s.cycles.samples = samples
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = px, py, 100
    s.render.filepath = f"{work}/tmp.exr"
    bpy.ops.render.render(write_still=True)
    rgb, a = load(s.render.filepath), load(s.render.filepath, True)
    rgb = rgb / np.maximum(a, 1e-3)[..., None] * (a > .02)[..., None]
    k = (a > .02).astype(np.float32)                                # spread colours outwards, so edges get no dark rim
    r2, k2 = rgb.copy(), k.copy()
    for r in (2, 5, 14):
        b, c = blur(rgb * k[..., None], r), blur(k[..., None], r)
        fill = (k2 == 0) & (c[..., 0] > 1e-4)
        r2[fill] = (b / np.maximum(c, 1e-6))[fill]
        k2[fill] = 1
    return np.concatenate([np.sqrt(np.clip(r2, 0, 1)), np.clip(a, 0, 1)[..., None]], -1)


def store(name, a, q=90):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f"{out}/{name}.webp", quality=q, method=6, exact=True)


# ---- five twigs, from above and from the side. Each cell shows 1.2 units, twig pointing right.
cells = [[], []]
for seed, snow in ((0, 0), (1, 0), (2, 0), (10, .55), (11, .55)):
    ob = bpy.data.objects.new("f", frond(seed, mats, snow))
    s.collection.objects.link(ob)
    ortho((.54, 0, 3), (.54, 0, 0), 1.2)
    cells[0].append(shot(512, 512, 64))
    ortho((.54, -3, 0), (.54, 0, 0), 1.2)
    cells[1].append(shot(512, 512, 64))
    bpy.data.objects.remove(ob)
store("twigs", np.concatenate([np.concatenate(r, 1) for r in cells], 0))

# ---- forest: two trees from two sides, soft light from above and one side
full = [frond(20 + i, mats, 1.1) for i in range(3)] + [frond(30, mats, .5)]
moon(1.7, (.55, .6, -.75), (1, 1, 1), 10)
dome.inputs["Strength"].default_value = .28
wild = []
for i in range(2):
    col = fir(f"wild{i}", 50 + i, 7.5, 1.7 + .25 * i, full, mats, size=.62)
    for side in (0, 1):
        a = side * 2.1
        ortho((9 * math.sin(a), -9 * math.cos(a), 3.95), (0, 0, 3.95), 8.1)
        wild.append(shot(576, 1024, 40))
    s.collection.children.unlink(col)
store("forest", np.concatenate(wild, 1))

# ---- what a bauble mirrors: the night on one side, the lit tree on the other. Bright values are kept by a square root / 4.
p = load(f"{work}/pano.exr")
store("mirror", np.sqrt(np.clip(p, 0, 4) / 4), 92)

d = np.load(f"{work}/scene.npz")
parts = {"twigs": d["twigs"], "kind": d["kind"][:, None], "lamps": d["lamps"], "balls": d["balls"], "spots": d["spots"], "forest": d["forest"]}
head, blob = {"size": d["size"].tolist()}, b""
for k, a in parts.items():
    a = np.asarray(a, "<f4")
    head[k] = [len(blob) // 4, *a.shape]
    blob += a.tobytes()
open(f"{out}/scene.bin", "wb").write(blob)
json.dump(head, open(f"{out}/scene.json", "w"))
print("live files", {f: os.path.getsize(f"{out}/{f}") for f in os.listdir(out)})
