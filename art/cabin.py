"""Log cabin with warm windows at the edge of the forest.   usage: python cabin.py <work folder> [preview]"""
import json, math, os, random, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *

work, preview = sys.argv[1], "preview" in sys.argv
os.makedirs(work, exist_ok=True)
s = reset()
mats = foliage_materials()
full = [frond(20 + i, mats, 1.1) for i in range(3)] + [frond(30, mats, .5)]
hills = waves(5, .5, 7)
CX, CY = 4.3, 5.5
def land(x, y):
    far = np.clip(np.hypot(x - CX, y - CY) / 5 - .7, 0, 1)
    return hills(x, y) * far * np.clip((y + 6) / 9, 0, 1) + np.maximum(0, y - 11) * .09
ground(land, (12, 70))
wild = [fir(f"wild{i}", 50 + i, 7.5, 1.7 + .25 * i, full, mats, size=.62, link=False) for i in range(2)]
rng = random.Random(5)
for i in range(130):
    y = rng.uniform(7, 48)
    x = rng.uniform(-1, 1) * (5 + y * .85)
    if (abs(x - CX) < 4.6 and y < 12) or (y < 13 and -6.5 < x < 9):
        continue
    instance(rng.choice(wild), (x, y, float(land(np.array(x), np.array(y))) - .1), rng.uniform(.6, 1.3), rng.uniform(0, 6.28))

log = material("log", None, Base_Color=(.16, .085, .042), Roughness=.8)[0]
dark = material("dark", None, Base_Color=(.05, .028, .016), Roughness=.7)[0]
snow = material("roofsnow", None, Base_Color=(.84, .88, .94), Roughness=.6)[0]
stone = material("stone", None, Base_Color=(.12, .115, .11), Roughness=.9)[0]
pane, _, pb = material("pane", None, Base_Color=(.1, .06, .02))
pb.inputs["Emission Color"].default_value, pb.inputs["Emission Strength"].default_value = (1, .42, .10, 1), 3.6
turn = Matrix.Translation((CX, CY, -.05)) @ Matrix.Rotation(math.radians(-24), 4, "Z")


def put(me):
    o = bpy.data.objects.new(me.name, me)
    o.matrix_world = turn
    s.collection.objects.link(o)
    return o


def cyl(a, b, r, mat):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    n = 14
    vs = [p + (u * math.cos(k / n * 6.2832) + w * math.sin(k / n * 6.2832)) * r for p in (a, b) for k in range(n)]
    fs = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    me = bpy.data.meshes.new("log")
    me.from_pydata(vs, [], fs)
    me.polygons.foreach_set("use_smooth", [True] * n + [False] * 2)
    me.materials.append(mat)
    return put(me)


def slab(x0, x1, y0, y1, z0, z1, mat):
    me = bpy.data.meshes.new("slab")
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    me.from_pydata(v, [], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(mat)
    return put(me)


LX, LY, R = 2.3, 1.7, .115                                  # half length, half depth, log radius
for i in range(11):
    z = .15 + i * R * 1.86
    for y in (-LY, LY):
        cyl((-LX - .22, y, z), (LX + .22, y, z), R, log)
    for x in (-LX, LX):
        cyl((x, -LY - .22, z + R * .9), (x, LY + .22, z + R * .9), R, log)
top = .15 + 11 * R * 1.86
ridge = top + 1.35
for i in range(7):                                          # gable ends
    z = top + i * R * 1.86
    half = LY * (1 - (z - top) / (ridge - top))
    for x in (-LX, LX):
        cyl((x, -half, z), (x, half, z), R, log)
for side in (-1, 1):                                        # roof boards and a thick, soft layer of snow
    n, m = 60, 26
    for thick, mat, over in ((.06, dark, .42), (.30, snow, .46)):
        up = []
        for j in range(m + 1):
            for i in range(n + 1):
                x = (i / n * 2 - 1) * (LX + over)
                q = j / m * 1.24
                y, z = side * LY * q, ridge + .1 - (ridge - top) * q
                edge = min(1, min(i, n - i) / 4, (m - j) / 3.5) if mat is snow else 1
                bump = .05 * math.sin(x * 2.3 + side) + .04 * math.sin(x * 5.1 + q * 4) if mat is snow else 0
                up.append((x, y, z + thick * math.sqrt(max(edge, 0)) + bump * edge))
        low = [((i / n * 2 - 1) * (LX + over), side * LY * j / m * 1.24, ridge + .06 - (ridge - top) * j / m * 1.24) for j in range(m + 1) for i in range(n + 1)]
        N = len(up)
        fs = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)]
        fs += [tuple(N + k for k in f)[::-1] for f in fs]
        fs += [(m * (n + 1) + i, m * (n + 1) + i + 1, N + m * (n + 1) + i + 1, N + m * (n + 1) + i) for i in range(n)]
        fs += [(j * (n + 1) + i, (j + 1) * (n + 1) + i, N + (j + 1) * (n + 1) + i, N + j * (n + 1) + i) for j in range(m) for i in (0, n)]
        me = bpy.data.meshes.new("roof")
        me.from_pydata(up + low, [], fs)
        me.polygons.foreach_set("use_smooth", [mat is snow] * len(fs))
        me.materials.append(mat)
        put(me)
slab(.75, 1.3, .2, .75, top + .3, ridge + .75, stone)
slab(.68, 1.37, .13, .82, ridge + .75, ridge + .9, snow)


def window(x, y, z, w, h, face):
    """face: 'front' looks to -Y, 'side' looks to -X."""
    f = -1
    P = (lambda a, b, c, d, e, g, m: slab(x + a, x + b, y + f * d, y + f * c, z + e, z + g, m)) if face == "front" else \
        (lambda a, b, c, d, e, g, m: slab(x + f * d, x + f * c, y + a, y + b, z + e, z + g, m))
    P(-w / 2, w / 2, .11, .13, 0, h, pane)
    for a, b, e, g in ((-w / 2 - .07, w / 2 + .07, h, h + .08), (-w / 2 - .1, w / 2 + .1, -.09, 0), (-w / 2 - .07, -w / 2, 0, h), (w / 2, w / 2 + .07, 0, h),
                       (-.018, .018, 0, h), (-w / 2, w / 2, h * .5 - .018, h * .5 + .018)):
        P(a, b, .10, .19, e, g, dark)
    P(-w / 2 - .1, w / 2 + .1, .12, .25, -.01, .06, snow)
    l = bpy.data.lights.new("win", "AREA")
    l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", w, h, 34 * w * h, (1, .46, .15)
    o = bpy.data.objects.new("win", l)
    loc = (x, y - .24, z + h / 2) if face == "front" else (x - .24, y, z + h / 2)
    o.matrix_world = turn @ Matrix.Translation(loc) @ (Matrix.Rotation(math.radians(68), 4, "X") if face == "front" else Matrix.Rotation(math.radians(90), 4, "Z").inverted() @ Matrix.Rotation(math.radians(68), 4, "X"))
    s.collection.objects.link(o)


window(-1.35, -LY, .85, .85, .85, "front")
window(1.4, -LY, .85, .85, .85, "front")
window(-LX, 0, .85, .85, .85, "side")
slab(-.35, .45, -LY - .17, -LY - .08, .05, 1.95, dark)
slab(-.06, .22, -LY - .19, -LY - .16, 1.25, 1.6, pane)
sky(1.0)
moon(.30, (.62, .42, -.6), angle=6)
camera((.4, -8.6, 1.75), (.4, 0, 1.75), 33, focus=13.5, fstop=2, shift=(0, .05))
t0 = time.time()
a = render(f"{work}/cabin.exr", 28 if preview else 110, .5 if preview else 1)
if preview:
    save(f"{work}/cabin.png", tone(bloom(a), 2.2))
if not preview:
    s.render.film_transparent, s.cycles.use_denoising = True, False
    render(f"{work}/mask.exr", 24)
    json.dump({"chimney": [round(v, 1) for v in project(turn @ Vector((1.02, .47, ridge + .95)))[:2]]}, open(f"{work}/cabin.json", "w"))
print("cabin done in", round(time.time() - t0), "s")
