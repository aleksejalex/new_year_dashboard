"""Christmas tree in a forest clearing. The camera circles it once; every degree is one picture with depth.
orbit.py turns these pictures into the smooth video that the page plays.

usage: python tree.py <work folder> look <degree> [scale] [samples]     one quick picture
       python tree.py <work folder> frames <first> <last> <step>        full quality; skips finished pictures
       python tree.py <work folder> tracks                              where the story baubles are, per degree
       python tree.py <work folder> export                              the scene as plain numbers, for the live 3D tree
"""
import json, math, os, random, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import *

work, job, args = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(work, exist_ok=True)
s = reset()
mats = foliage_materials()
bare = [frond(i, mats, 0) for i in range(3)]
some = bare + [frond(10 + i, mats, .55) for i in range(2)]
full = [frond(20 + i, mats, 1.1) for i in range(3)] + [frond(30, mats, .5)]

HGT, RAD = 2.3, .84
tree = fir("xmas", 4, HGT, RAD, some, mats, size=.235, density=1.2)
hills = waves(3, .22, 5)
flat = lambda x, y: hills(x, y) * np.clip((np.hypot(x, y) - 1.2) / 6, 0, 1) + np.maximum(0, np.hypot(x, y) - 9) * .06
ground(flat, (7, 48))
wild = [fir(f"wild{i}", 50 + i, 7.5, 1.7 + .25 * i, full, mats, size=.62, link=False) for i in range(2)]
rng = random.Random(8)
for i in range(250):                                        # forest all around, with room for the camera's circle
    r, a = 8.2 + 27 * rng.random() ** 1.25, rng.uniform(0, 2 * math.pi)
    x, y = r * math.cos(a), r * math.sin(a)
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


F = -math.pi / 2 + math.atan2(1.05, 5.6)                   # the side of the tree that faces the camera at degree 0
STORY = (.64, .47, .70, .36, .57, .43, .66, .33, .53, .40)  # heights; each bauble faces the camera 36 degrees after the last
spots = []
for i, t in enumerate(STORY):
    p = surface(t, F + math.radians(36 * i), 1.03)
    ball(p, .068, "red" if i % 2 == 0 else "gold")
    spots.append(p)
placed = list(spots)
for _ in range(2600):
    t, a = rng.uniform(.03, .93), rng.uniform(-math.pi, math.pi)
    p, r = surface(t, F + a, rng.uniform(.9, 1.0)), rng.uniform(.024, .042)
    if len(placed) < 115 and all((p - q).length > .15 for q in placed):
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
    if True:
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

bg, mn = sky(1.0), moon(.34, (-.62, .42, -.6), angle=4)
cam = camera((1.05, -5.6, 1.2), (1.05, 0, 1.2), 40)          # everything sharp: no lens blur


def view(deg):
    """Moves the camera around the trunk and sets the lamps, which breathe slowly and end where they began."""
    q = math.radians(deg)
    turn = Matrix.Rotation(q, 4, "Z")
    cam.matrix_world = turn @ Matrix.Translation((1.05, -5.6, 1.2)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    for g in range(GROUPS):
        k = .80 + .20 * math.sin(q * (7 + 3 * g) + g * 1.9)
        bulb_mats[g][0].inputs["Emission Strength"].default_value = 34 * k
        for o in lamps[g]:
            o.data.energy = .17 * k
    sb.inputs["Emission Strength"].default_value, sl.energy = 5, 5
    bpy.context.view_layer.update()


s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transmission_bounces = 3, 2, 2, 1
s.cycles.use_light_tree = True
s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold = True, .02
s.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
s.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
s.render.image_settings.color_depth, s.render.image_settings.exr_codec = "16", "DWAA"
bpy.context.view_layer.use_pass_z = True


def shoot(deg, path, samples, scale=100):
    view(deg)
    s.cycles.samples = samples
    s.cycles.seed = deg
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = W, H, scale
    s.render.filepath = path + ".part"
    s.render.use_file_extension = False
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    os.replace(path + ".part", path)
    print("frame", deg, round(time.time() - t0, 1), "s", flush=True)


if job == "look":
    d, sc, sp = int(args[0]), int(args[1]) if len(args) > 1 else 50, int(args[2]) if len(args) > 2 else 24
    shoot(d, f"{work}/look{d}.exr", sp, sc)
    if "again" in args:
        shoot(d + 1, f"{work}/look{d + 1}.exr", sp, sc)
elif job == "frames":
    for d in range(int(args[0]), int(args[1]), int(args[2])):
        if not os.path.exists(f"{work}/f{d:03d}.exr"):
            shoot(d, f"{work}/f{d:03d}.exr", 72)
elif job == "export":                                       # everything the browser needs to rebuild the scene
    bpy.context.view_layer.update()
    names = [m.name for m in some]
    twigs = [o for o in tree.objects if o.data.name in names]
    M = np.array([np.array(o.matrix_world)[:3].T.reshape(-1) for o in twigs], np.float32)   # x, y, z axes and position
    np.savez(f"{work}/scene.npz", twigs=M, kind=np.array([names.index(o.data.name) for o in twigs]),
             lamps=np.array([[*o.location, g] for g in range(GROUPS) for o in lamps[g]], np.float32),
             balls=np.array([[*o.location, max(o.dimensions) / 2, ("ball_red", "ball_gold", "ball_silver", "ball_matte").index(o.data.materials[0].name)]
                             for o in s.collection.objects if o.name.startswith("ball")], np.float32),
             spots=np.array([list(p) for p in spots], np.float32),
             forest=np.array([[*o.location, o.scale.x, int(o.instance_collection.name[-1]), o.rotation_euler.z] for o in s.collection.objects if o.instance_type == "COLLECTION"], np.float32),
             size=np.array([HGT, RAD]))
    print("twigs", len(twigs), "kinds", names)
    s.render.image_settings.media_type = "IMAGE"
    s.render.image_settings.file_format = "OPEN_EXR"
    view(0)
    cam.data.type, cam.data.panorama_type = "PANO", "EQUIRECTANGULAR"
    cam.matrix_world = Matrix.Translation((0, -1.05, .95)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    s.cycles.samples, s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 48, 512, 256, 100
    s.render.filepath = f"{work}/pano.exr"
    bpy.ops.render.render(write_still=True)
elif job == "tracks":
    tracks = [[] for _ in spots]
    for d in range(360):
        view(d)
        for i, p in enumerate(spots):
            tracks[i].append([round(v, 1) for v in project(p)[:2]])
    json.dump(tracks, open(f"{work}/tracks.json", "w"), separators=(",", ":"))
