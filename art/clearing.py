"""Snowy forest clearing at night, for the minutes after midnight. The year stands in the snow in glowing glass.

usage: python clearing.py <work folder> <empty|year|flash|mask>
"""
import math, os, random, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *

work, job = sys.argv[1], sys.argv[2]
os.makedirs(work, exist_ok=True)
s = reset()
mats = foliage_materials()
full = [frond(20 + i, mats, 1.1) for i in range(3)] + [frond(30, mats, .5)]
hills = waves(11, .30, 6)
land = lambda x, y: hills(x, y) * np.clip((y - 1.5) / 7, 0, 1) + np.maximum(0, y - 14) * .05 + .035 * np.sin(x * 1.3 + y * .8) * np.clip(1 - y / 9, 0, 1)
ground(land, (9, 62))
wild = [fir(f"wild{i}", 50 + i, 7.5, 1.7 + .25 * i, full, mats, size=.62, link=False) for i in range(2)]
rng = random.Random(21)
for i in range(120):
    y = rng.uniform(11, 46)
    x = rng.uniform(-1, 1) * (4 + y * .8)
    if y < 20 and abs(x) < 7.5 - (y - 11) * .55:                 # leaves an opening in the middle
        continue
    instance(rng.choice(wild), (x, y, float(land(np.array(x), np.array(y))) - .1), rng.uniform(.6, 1.2), rng.uniform(0, 6.28))
bg, mn = sky(1.0), moon(.26, (.45, .5, -.6), angle=6)
cam = camera((0, -9.2, 1.25), (0, 0, 1.25), 34, focus=9.2, fstop=1.4, shift=(0, .06))

glass = bpy.data.materials.new("glass")
glass.use_nodes = True
gb = next(n for n in glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
for k, v in (("Base Color", (.93, .97, 1, 1)), ("Roughness", .04), ("IOR", 1.22), ("Transmission Weight", 1.0)):
    gb.inputs[k].default_value = v
metal = material("metal", None, Base_Color=(.35, .3, .24), Metallic=1.0, Roughness=.35)[0]


def capsule(a, b, r, mat, name="tube"):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.cross(Vector((0, 1, 0))).normalized()
    w = d.cross(u)
    rings, n = [], 20
    for i in range(7):
        t = i / 6 * math.pi / 2
        rings.append((a - d * r * math.cos(t), r * math.sin(t)))
    for i in range(7):
        t = i / 6 * math.pi / 2
        rings.append((b + d * r * math.sin(t), r * math.cos(t)))
    vs = [c + (u * math.cos(k / n * 6.2832) + w * math.sin(k / n * 6.2832)) * max(q, 1e-4) for c, q in rings for k in range(n)]
    fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rings) - 1) for k in range(n)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.polygons.foreach_set("use_smooth", [True] * len(fs))
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    return o


SEG = {"a": ((0, 1), (1, 1)), "g": ((0, .5), (1, .5)), "d": ((0, 0), (1, 0)), "f": ((0, .5), (0, 1)), "b": ((1, .5), (1, 1)), "e": ((0, 0), (0, .5)), "c": ((1, 0), (1, .5))}
COLOR = (1, .33, .05)


def tube(p, q, r, y=0, gap=.115):
    """Glass tube with a glowing wire. Returns the switch for its light."""
    p, q = Vector((p[0], y, p[1])), Vector((q[0], y, q[1]))
    d = (q - p)
    d = d.normalized() if d.length > .001 else Vector((0, 0, 0))
    k = r / .05
    if d.length:
        a, b = p + d * gap * k * .62, q - d * gap * k * .62
    else:
        a, b = p - Vector((0, 0, .001)), p + Vector((0, 0, .001))
    shell = capsule(a, b, r, glass)
    m, _, bs = material("wire", None, Base_Color=(.16, .17, .19), Metallic=.6, Roughness=.35)
    bs.inputs["Emission Color"].default_value = (*COLOR, 1)
    wire = capsule(a, b, r * .42, m, "wire")
    shell.visible_shadow = False
    return bs, (shell, wire)


def digit(x, z, h, y=0, segs="abcdefg", r=.056):
    w = h * .5
    return {k: tube((x - w / 2 + SEG[k][0][0] * w, z + SEG[k][0][1] * h), (x - w / 2 + SEG[k][1][0] * w, z + SEG[k][1][1] * h), r * h / 1.35, y) for k in segs}


def power(sw, on, strength=11):
    sw[0].inputs["Emission Strength"].default_value = strength if on else 0


def night(on):
    bg.inputs["Strength"].default_value, mn.hide_render = (1 if on else 0), not on


t0 = time.time()
FONT = {0: "abcdef", 2: "abged", 7: "abc"}
if job == "year":
    night(False)
    fog_off()
    for x, ch in zip((-1.95, -.65, .65, 1.95), "2027"):
        for t in digit(x, .16, 1.5, 0, FONT[int(ch)]).values():
            power(t, True)
    render(f"{work}/year.exr", 72)
elif job == "empty":
    render(f"{work}/empty.exr", 96)
elif job == "mask":                                                  # which pixels are open sky
    s.render.film_transparent = True
    s.cycles.use_denoising = False
    render(f"{work}/mask.exr", 24)
elif job == "flash":                                                 # what fireworks light up: white light from the sky
    fog_off()
    night(False)
    for x, y, z in ((-7, 9, 13), (6, 7, 14)):
        l = bpy.data.lights.new("burst", "POINT")
        l.energy, l.shadow_soft_size = 2600, 1.6
        o = bpy.data.objects.new("burst", l)
        o.location = (x, y, z)
        s.collection.objects.link(o)
    render(f"{work}/flash.exr", 48)
print(job, "done in", round(time.time() - t0), "s")
