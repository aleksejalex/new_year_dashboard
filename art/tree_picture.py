"""Christmas tree in a forest clearing: one moonlit picture plus separate light layers that the page can fade.

usage: python tree.py <work folder> <output folder> [preview]
"""
import json, math, os, random, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *

work, out, preview = sys.argv[1], sys.argv[2], "preview" in sys.argv
scale, spp = (.5, 24) if preview else (1, 64)
os.makedirs(work, exist_ok=True)
s = reset()
mats = foliage_materials()
bare = [frond(i, mats, 0) for i in range(3)]
some = bare + [frond(10 + i, mats, .55) for i in range(2)]
full = [frond(20 + i, mats, 1.1) for i in range(3)] + [frond(30, mats, .5)]

HGT, RAD = 2.3, .84
tree = fir("xmas", 4, HGT, RAD, some, mats, size=.235, density=1.2)
hills = waves(3, .22, 5)
flat = lambda x, y: hills(x, y) * np.clip((np.hypot(x, y) - 1.2) / 6, 0, 1) + np.maximum(0, y - 9) * .06
ground(flat, (7, 48))
wild = [fir(f"wild{i}", 50 + i, 7.5, 1.7 + .25 * i, full, mats, size=.62, link=False) for i in range(2)]
rng = random.Random(8)
for i in range(95):
    y = rng.uniform(5.5, 34)
    x = rng.uniform(-1, 1) * (5 + y * .72) + 3
    if y < 9 and -3.4 < x < 9.5:
        continue
    instance(rng.choice(wild), (x, y, float(flat(np.array(x), np.array(y))) - .1), rng.uniform(.55, 1.15), rng.uniform(0, 6.28))

# baubles: ten numbered ones for the stories, many small ones
glassy = {k: material("ball_" + k, None, Base_Color=c, Metallic=1.0, Roughness=r, Coat_Weight=1.0, Coat_Roughness=.03)[0]
          for k, c, r in (("red", (.52, .012, .018), .16), ("gold", (.95, .56, .16), .14), ("silver", (.8, .84, .9), .1), ("matte", (.5, .02, .02), .5))}


def surface(t, az, k=1.0):
    r = ((RAD * (1 - t) ** .88 + .08) * .93) * k
    return Vector((math.cos(az) * r, math.sin(az) * r, HGT * (.075 + .915 * t) - .16 * r * r / RAD - .04))


def ball(pos, r, mat):
    import bmesh
    me = bpy.data.meshes.new("ball")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(glassy[mat])
    o = bpy.data.objects.new("ball", me)
    o.location = pos
    s.collection.objects.link(o)
    b = Builder()
    b.cone(pos + Vector((0, 0, r * .9)), pos + Vector((0, 0, r * 1.28)), r * .24, 0, r * .2)
    s.collection.objects.link(bpy.data.objects.new("cap", b.mesh("cap", [glassy["gold"]])))


F = -math.pi / 2                                           # the side facing the camera
STORY = [(.80, .1), (.665, -.55), (.62, .5), (.49, -.12), (.44, .78), (.39, -.86), (.275, .28), (.245, -.42), (.115, .66), (.10, -.72)]
spots = []
for i, (t, a) in enumerate(STORY):
    p = surface(t, F + a, 1.02)
    ball(p, .066, ("red", "gold", "red", "gold", "red", "gold", "red", "gold", "red", "gold")[i])
    spots.append(p)
placed = list(spots)
for _ in range(900):
    t, a = rng.uniform(.03, .93), rng.uniform(-1.6, 1.6)
    p, r = surface(t, F + a, rng.uniform(.9, 1.0)), rng.uniform(.024, .042)
    if len(placed) < 58 and all((p - q).length > .15 for q in placed):
        ball(p, r, rng.choice(("red", "gold", "gold", "silver", "matte")))
        placed.append(p)

# fairy lights: a spiral string in five groups that can twinkle separately
GROUPS = 5
lamps = [[] for _ in range(GROUPS)]
bulbs = []
turns, n = 12, 250
bulb_mats = []
for g in range(GROUPS):
    m, nt, b = material(f"bulb{g}", None, Base_Color=(.1, .1, .1))
    b.inputs["Emission Color"].default_value = (1, .56, .2, 1)
    bulb_mats.append((b, m))
ico = []
for g in range(GROUPS):
    import bmesh
    me = bpy.data.meshes.new("bulb")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.0085)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(bulb_mats[g][1])
    ico.append(me)
for i in range(n):
    q = i / (n - 1)
    t = .03 + .94 * (1 - (1 - q * .995) ** .62)
    a = turns * 2 * math.pi * q + rng.uniform(-.05, .05)
    p = surface(t, a, rng.uniform(.95, 1.03)) + Vector((0, 0, rng.uniform(-.025, .025)))
    g = rng.randrange(GROUPS)
    o = bpy.data.objects.new("bulb", ico[g])
    o.location = p
    o.visible_shadow = False
    s.collection.objects.link(o)
    if math.cos(a - F) > -.45:                                   # lamps on the far side would only cost time
        l = bpy.data.lights.new("lamp", "POINT")
        l.color, l.shadow_soft_size = (1, .55, .2), .012
        lo = bpy.data.objects.new("lamp", l)
        lo.location = p
        s.collection.objects.link(lo)
        lamps[g].append(lo)

# star
star = Builder()
c = Vector((0, 0, HGT + .10))
pts = []
for i in range(10):
    a = math.pi / 2 + i * math.pi / 5
    r = .135 if i % 2 == 0 else .054
    pts.append((math.cos(a) * r, 0, math.sin(a) * r + c.z))
star.add([*pts, (0, -.036, c.z), (0, .036, c.z)], [f for i in range(10) for f in ((i, (i + 1) % 10, 10), ((i + 1) % 10, i, 11))], 0)
sm, _, sb = material("star", None, Base_Color=(1, .66, .25), Metallic=.4, Roughness=.25)
sb.inputs["Emission Color"].default_value = (1, .62, .25, 1)
s.collection.objects.link(bpy.data.objects.new("star", star.mesh("star", [sm])))
sl = bpy.data.lights.new("starlight", "POINT")
sl.color, sl.shadow_soft_size = (1, .6, .26), .06
so = bpy.data.objects.new("starlight", sl)
so.location = c + Vector((0, -.22, 0))
s.collection.objects.link(so)

bg, mn = sky(1.0), moon(.30, (-.62, .42, -.6), angle=8)
cam = camera((1.05, -5.6, 1.2), (1.05, 0, 1.2), 41, focus=5.0, fstop=1.6)


def lit(groups, star_on, night):
    for g in range(GROUPS):
        on = g in groups
        bulb_mats[g][0].inputs["Emission Strength"].default_value = 34 if on else 0
        for o in lamps[g]:
            o.data.energy = .17 if on else 0
            o.hide_render = not on
    sb.inputs["Emission Strength"].default_value = 5 if star_on else 0
    so.hide_render, sl.energy = not star_on, 5 if star_on else 0
    bg.inputs["Strength"].default_value, mn.hide_render = (1, False) if night else (0, True)


print("objects", len(bpy.data.objects))
json.dump([[round(v, 1) for v in project(p)[:2]] for p in spots], open(f"{work}/spots.json", "w"))
print("spots", open(f"{work}/spots.json").read(), "star", project(c)[:2], "foot", project((0, 0, 0))[:2])
t0 = time.time()
if preview:
    lit(range(GROUPS), True, True)
    a = render(f"{work}/all.exr", spp, scale)
    save(f"{work}/preview.png", tone(bloom(a), 2.2))
else:
    lit([], False, True)
    render(f"{work}/night.exr", spp)
    fog_off()
    for g in range(GROUPS):
        lit([g], False, False)
        render(f"{work}/g{g}.exr", spp * 3 // 4)
    lit([], True, False)
    render(f"{work}/star.exr", spp * 3 // 4)
print("rendered in", round(time.time() - t0), "s")
