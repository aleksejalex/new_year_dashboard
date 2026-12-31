"""Develops the raw renders into the pictures the page uses.   usage: python compose.py <renders folder> <static/scenes>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *

src, out = sys.argv[1], sys.argv[2]
EXP = 2.2
info = {"w": W, "h": H}
raw = lambda n: load(f"{src}/{n}.exr")
dev = lambda a: tone(bloom(a), EXP)


def size(p):
    return os.path.getsize(p)


# ---- midnight: the clearing, the year, firework light, and the trees cut out from the sky
empty = raw("clear/empty")
night, soft = dev(empty), bloom(empty)
save(f"{out}/clearing.webp", night, 90)
save(f"{out}/year.webp", np.maximum(tone(soft + bloom(raw("clear/year")), EXP) - night, 0), 90)
save(f"{out}/flash.webp", np.maximum(tone(soft + raw("clear/flash"), EXP) - night, 0), 85)


def cut(path, pic, mask):
    from PIL import Image
    rgba = np.concatenate([pic, mask[..., None]], -1)
    Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=88, method=6)


cut(f"{out}/trees.webp", night, np.clip(load(f"{src}/clear/mask.exr", True), 0, 1))

# ---- cabin
save(f"{out}/cabin.webp", dev(raw("cabin/cabin")), 90)
m = np.clip(load(f"{src}/cabin/mask.exr", True), 0, 1)
info["cabin"] = json.load(open(f"{src}/cabin/cabin.json"))
rng = np.random.default_rng(4)
for name, mask in (("clearing", load(f"{src}/clear/mask.exr", True)), ("cabin", m)):      # stars only where the sky is open
    pts = []
    while len(pts) < 110:
        x, y = rng.random() * W, rng.random() ** 1.3 * H * .5
        if mask[int(y), int(x)] < .01:
            pts.append([round(x), round(y), round(float(rng.random() ** 2.2), 2)])
    info["stars_" + name] = pts

# ---- tree: moonlight plus five groups of fairy lights and the star. Together they add up exactly to the full picture.
back = bloom(raw("tree/night"))
parts = {**{f"g{i}": bloom(raw(f"tree/g{i}")) for i in range(5)}, "star": bloom(raw("tree/star"))}
low, all_ = tone(back, EXP), sum(parts.values())
gain = np.maximum(tone(back + all_, EXP) - low, 0)
save(f"{out}/tree.webp", low, 90)
info["tree"] = {}
for n, p in parts.items():
    a = gain * p / np.maximum(all_, 1e-7)
    on = np.argwhere(a.max(-1) > .012)
    (y0, x0), (y1, x1) = on.min(0), on.max(0) + 1
    save(f"{out}/tree_{n}.webp", a[y0:y1, x0:x1], 88)
    info["tree"][n] = [int(v) for v in (x0, y0, x1 - x0, y1 - y0)]
info["spots"] = json.load(open(f"{src}/tree/spots.json"))
json.dump(info, open(f"{out}/scenes.json", "w"), separators=(",", ":"))
print("total", round(sum(size(f"{out}/{f}") for f in os.listdir(out)) / 1e6, 2), "MB")
save(f"{src}/check_tree.png", tone(back + all_, EXP))
