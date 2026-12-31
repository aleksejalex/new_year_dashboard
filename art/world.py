"""Shared 3D parts for the dashboard scenes: fir trees, snow ground, night light, render helpers.

Needs Python 3.13 and: pip install bpy==5.3.1 pillow numpy
"""
import math, os, random
import bpy
import numpy as np
from mathutils import Matrix, Vector

W, H = 1366, 768
FOG = (0.0075, 0.0145, 0.034)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.render.threads_mode, s.render.threads = "FIXED", max(2, (os.cpu_count() or 4) * 3 // 4)     # leaves room for other work
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.cycles.diffuse_bounces = 2
    s.cycles.transparent_max_bounces = 8
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 4
    s.render.use_persistent_data = True
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "32"
    s.render.film_transparent = False
    return s


# ---------------------------------------------------------------- materials
def material(name, fog=(6, 60), **p):
    """Principled material; `fog` = distances (m) where night haze starts and has swallowed almost everything."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    for k, v in p.items():
        k = k.replace("_", " ")
        if k in bsdf.inputs:
            bsdf.inputs[k].default_value = (*v, 1) if isinstance(v, tuple) else v
    if fog:
        cam, ramp, mix, em = (nt.nodes.new(t) for t in ("ShaderNodeCameraData", "ShaderNodeMapRange", "ShaderNodeMixShader", "ShaderNodeEmission"))
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = fog
        ramp.inputs["To Max"].default_value = .93
        ramp.interpolation_type = "SMOOTHSTEP"
        em.inputs["Color"].default_value = (*FOG, 1)
        nt.links.new(cam.outputs["View Distance"], ramp.inputs["Value"])
        nt.links.new(ramp.outputs["Result"], mix.inputs[0])
        nt.links.new(bsdf.outputs[0], mix.inputs[1])
        nt.links.new(em.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
        m["fog"] = em.name
    return m, nt, bsdf


def fog_off():
    """Haze glows a little by itself; light-only layers must not contain it."""
    for m in bpy.data.materials:
        if "fog" in m:
            m.node_tree.nodes[m["fog"]].inputs["Strength"].default_value = 0


def foliage_materials():
    needle, nt, b = material("needle", Base_Color=(.03, .085, .04), Roughness=.42)
    info, ramp = nt.nodes.new("ShaderNodeObjectInfo"), nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (.012, .045, .026, 1)
    ramp.color_ramp.elements[1].color = (.05, .115, .045, 1)
    nt.links.new(info.outputs["Random"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], b.inputs["Base Color"])
    bark, _, _ = material("bark", Base_Color=(.05, .028, .016), Roughness=.9)
    snow, _, _ = material("snow", Base_Color=(.82, .86, .92), Roughness=.65, Subsurface_Weight=.0)
    return needle, bark, snow


# ---------------------------------------------------------------- meshes
class Builder:
    def __init__(self):
        self.v, self.f, self.m, self.n = [], [], [], 0

    def add(self, verts, faces, mat):
        self.v.append(np.asarray(verts, float))
        self.f += [tuple(i + self.n for i in f) for f in faces]
        self.m += [mat] * len(faces)
        self.n += len(verts)

    def cone(self, a, b, r, mat, r2=0.0):
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        d /= np.linalg.norm(d) + 1e-9
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        ring = [a + r * (math.cos(t) * u + math.sin(t) * w) for t in (0, 2.094, 4.189)]
        if r2:
            top = [b + r2 * (math.cos(t) * u + math.sin(t) * w) for t in (0, 2.094, 4.189)]
            self.add(ring + top, [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], mat)
        else:
            self.add(ring + [b], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], mat)

    def blob(self, c, size, ang, rng, mat):
        """A soft lump of snow: a squashed, wobbly sphere."""
        nu, nv = 10, 6
        ph = [rng.uniform(0, 6.28) for _ in range(4)]
        vs, fs = [], []
        for j in range(nv + 1):
            th = math.pi * j / nv
            for i in range(nu):
                a = 2 * math.pi * i / nu
                k = 1 + .16 * math.sin(3 * a + ph[0]) * math.sin(th) + .12 * math.sin(2 * a + ph[1] + th * 3)
                x, y, z = math.sin(th) * math.cos(a) * k, math.sin(th) * math.sin(a) * k, math.cos(th)
                z = z if z > 0 else z * .35
                x, y, z = x * size[0], y * size[1], z * size[2]
                vs.append((c[0] + x * math.cos(ang) - y * math.sin(ang), c[1] + x * math.sin(ang) + y * math.cos(ang), c[2] + z))
        for j in range(nv):
            for i in range(nu):
                fs.append((j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu))
        self.add(vs, fs, mat)

    def mesh(self, name, mats, smooth=()):
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.concatenate(self.v).tolist(), [], self.f)
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", self.m)
        me.polygons.foreach_set("use_smooth", [m in smooth for m in self.m])
        me.update()
        return me


def frond(seed, mats, snow):
    """One flat fir twig, 1 unit long, along +X, with about 1300 single needles."""
    rng, b = random.Random(seed), Builder()
    droop = lambda x: -.10 * x * x
    stems = [((0, 0), 0.0, 1.0)]
    for i in range(9):
        s = .07 + i * .095
        for side in (-1, 1):
            stems.append(((s + rng.uniform(-.02, .02), 0), side * math.radians(rng.uniform(42, 54)), (.46 * (1 - s) ** .8 + .07) * rng.uniform(.85, 1.1)))
    for (x0, y0), ang, ln in stems:
        c, s = math.cos(ang), math.sin(ang)
        bend = rng.uniform(-.05, .05)
        at = lambda q: (x0 + c * ln * q, y0 + s * ln * q + bend * q * q * ln, droop(x0) - .16 * (ln * q) ** 2 * (1 if ang else 0) + (droop(c * ln * q) if not ang else 0))
        b.cone(at(0), at(1), .009 if not ang else .006, 1, .003)
        n = int(ln / .0125)
        for i in range(n):
            q = (i + rng.random()) / n
            p = np.array(at(q))
            for _ in range(3):
                roll = rng.choice((-1, 1)) * rng.uniform(.15, 1.75)      # sideways and up, few below
                fwd = rng.uniform(.75, 1.15)
                side, up = math.sin(roll) * math.sin(fwd), math.cos(roll) * math.sin(fwd) * .8
                d = np.array((c * math.cos(fwd) - s * side, s * math.cos(fwd) + c * side, up))
                b.cone(p, p + d * rng.uniform(.062, .088) * (1 - .25 * q), .0052, 0)
        if snow:
            for i in range(int(ln * (11 if not ang else 9) * snow)):
                q = rng.uniform(.1, 1)
                p = at(q)
                b.blob((p[0], p[1] + rng.uniform(-.01, .01), p[2] + .03), (rng.uniform(.06, .15), rng.uniform(.03, .055), rng.uniform(.016, .034)), ang, rng, 2)
    return b.mesh(f"frond{seed}", mats, smooth=(2,))


def fir(name, seed, height, radius, fronds, mats, size=.27, density=1.0, link=True):
    """A whole tree as a collection of a few thousand linked twigs."""
    rng = random.Random(seed)
    col = bpy.data.collections.new(name)
    trunk = Builder()
    trunk.cone((0, 0, -.1), (0, 0, height * .97), height * .02 + .01, 1, .006)
    col.objects.link(bpy.data.objects.new(name + "_trunk", trunk.mesh(name + "_trunk", mats)))
    levels, az = int(height / (.075 * (size / .27)) * density), 0.0
    for l in range(levels):
        t = (l + rng.random() * .6) / levels
        z = height * (.075 + .915 * t)
        n = max(6, round(10 - 4 * t))
        for _ in range(n):
            az += 2.39996 + rng.uniform(-.25, .25)
            L = (radius * (1 - t) ** .88 + size * .32) * rng.uniform(.8, 1.08)
            tilt = math.radians(-14 + 62 * t ** 1.8 + rng.uniform(-6, 6))
            out = Vector((math.cos(az), math.sin(az), 0))
            steps = max(1, int(L / (size * .30)))
            for k in range(steps + 1):
                q = k / steps
                r = L * q
                if q < .22 and steps > 3:
                    continue
                pos = out * r * math.cos(tilt) + Vector((0, 0, z + r * math.sin(tilt) - .16 * r * r / max(radius, .3)))
                sides = (0,) if k == steps else (-1, 1)
                for sd in sides:
                    yaw = sd * math.radians(rng.uniform(34, 56))
                    d = Matrix.Rotation(yaw, 3, "Z") @ out
                    pitch = tilt * .8 - .3 * r / max(radius, .3) * .5 + rng.uniform(-.14, .14)
                    x = (d * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))).normalized()
                    y = Vector((0, 0, 1)).cross(x).normalized()
                    zz = x.cross(y)
                    m = Matrix((x, y, zz)).transposed().to_4x4() @ Matrix.Rotation(rng.uniform(-.35, .35), 4, "X")
                    s = size * rng.uniform(.82, 1.12) * (1 if sd else 1.05) * (1 - .32 * t)
                    o = bpy.data.objects.new(name + "_t", rng.choice(fronds))
                    o.matrix_world = Matrix.Translation(pos) @ m @ Matrix.Scale(s, 4)
                    col.objects.link(o)
    if link:
        bpy.context.scene.collection.children.link(col)
    return col


def instance(col, loc, scale, rot):
    o = bpy.data.objects.new(col.name + "_i", None)
    o.instance_type, o.instance_collection = "COLLECTION", col
    o.location, o.scale, o.rotation_euler = loc, (scale,) * 3, (0, 0, rot)
    bpy.context.scene.collection.objects.link(o)
    return o


def ground(height, fog=(6, 60), size=130, n=420, near=(0, 0)):
    """Snow surface from a height function, finer near the camera, with grain and faint glitter."""
    u = np.linspace(-1, 1, n)
    g = np.sign(u) * (np.abs(u) ** 2.2) * size / 2
    xs, ys = np.meshgrid(g + near[0], g + near[1])
    zs = height(xs, ys)
    v = np.stack([xs, ys, zs], -1).reshape(-1, 3)
    i = np.arange(n * n).reshape(n, n)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("ground")
    me.from_pydata(v.tolist(), [], f.tolist())
    me.polygons.foreach_set("use_smooth", [True] * len(f))
    mat, nt, b = material("groundsnow", fog, Base_Color=(.80, .85, .92), Roughness=.55)
    co, n1, n2, add, bump = (nt.nodes.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeTexNoise", "ShaderNodeTexNoise", "ShaderNodeMath", "ShaderNodeBump"))
    n1.inputs["Scale"].default_value, n1.inputs["Detail"].default_value = 2.2, 6
    n2.inputs["Scale"].default_value, n2.inputs["Detail"].default_value = 55, 3
    add.operation = "MULTIPLY_ADD"
    add.inputs[1].default_value = .09
    for nn in (n1, n2):
        nt.links.new(co.outputs["Object"], nn.inputs["Vector"])
    nt.links.new(n2.outputs[0], add.inputs[0])
    nt.links.new(n1.outputs[0], add.inputs[2])
    nt.links.new(add.outputs[0], bump.inputs["Height"])
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = .55, .12
    nt.links.new(bump.outputs[0], b.inputs["Normal"])
    me.materials.append(mat)
    o = bpy.data.objects.new("ground", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def waves(seed, amp, scale):
    """Smooth random hills as a function of numpy arrays."""
    r = np.random.default_rng(seed)
    parts = [(r.uniform(.4, 1.7) / scale, r.uniform(0, 6.28), r.uniform(0, 6.28), r.uniform(.3, 1)) for _ in range(9)]
    return lambda x, y: amp * sum(a * np.sin(k * (x * math.cos(d) + y * math.sin(d)) + p) for k, d, p, a in parts) / 4


# ---------------------------------------------------------------- light and camera
def sky(strength=1.0):
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    co, sep, ramp = (nt.nodes.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeValToRGB"))
    nt.links.new(co.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (*FOG, 1)
    e[1].position, e[1].color = .55, (.0016, .0034, .0105, 1)
    mid = e.new(.16)
    mid.color = (.0052, .0112, .029, 1)
    nt.links.new(ramp.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength
    return bg


def moon(energy=.16, direction=(-.6, .55, -.6), color=(.62, .78, 1), angle=3):
    l = bpy.data.lights.new("moon", "SUN")
    l.energy, l.color, l.angle = energy, color, math.radians(angle)
    o = bpy.data.objects.new("moon", l)
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def camera(loc, look, lens, focus=None, fstop=2.8, shift=(0, 0)):
    c = bpy.data.cameras.new("cam")
    c.lens, c.shift_x, c.shift_y = lens, *shift
    c.clip_end = 500
    o = bpy.data.objects.new("cam", c)
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if focus:
        c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, focus, fstop
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def project(p):
    """World point to picture pixels (W x H)."""
    from bpy_extras.object_utils import world_to_camera_view
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = W, H
    bpy.context.view_layer.update()
    v = world_to_camera_view(s, s.camera, Vector(p))
    return v.x * W, (1 - v.y) * H, v.z


# ---------------------------------------------------------------- rendering
def render(path, samples, scale=1.0, box=None):
    """Renders to linear EXR and returns a float array (rows from the top). box = pixels x0, y0, x1, y1."""
    s = bpy.context.scene
    s.cycles.samples = samples
    s.render.resolution_x, s.render.resolution_y = W, H
    s.render.resolution_percentage = round(scale * 100)
    s.render.use_border = s.render.use_crop_to_border = box is not None
    if box:
        s.render.border_min_x, s.render.border_max_x = box[0] / W, box[2] / W
        s.render.border_min_y, s.render.border_max_y = 1 - box[3] / H, 1 - box[1] / H
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return load(path)


def load(path, alpha=False):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1, :, 3 if alpha else slice(0, 3)].copy()


def blur(a, r):
    """Three box blurs, which together look like a round lens blur."""
    r = max(1, int(r))
    for axis in (0, 1) * 3:
        p = np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(3)], mode="edge").cumsum(axis, dtype=np.float64)
        n = a.shape[axis]
        a = (np.take(p, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(p, range(n), axis)) / (2 * r + 1)
    return a


def bloom(a, amount=.16, cut=.0):
    """Light scattered in the lens around bright spots."""
    k = a.shape[1] / 1366
    b = np.minimum(np.maximum(a - cut, 0), 12)
    return a * (1 - amount * .4) + amount * (.45 * blur(b, 3 * k) + .3 * blur(b, 11 * k) + .25 * blur(b, 38 * k))


def tone(x, exposure=1.0):
    """Film-like curve: bright light rolls off to white instead of clipping. Returns sRGB 0..1."""
    x = np.maximum(x * exposure, 0)
    lum = x.max(-1, keepdims=True)
    x = x + np.maximum(lum - 2.5, 0) * .035          # very bright light loses its colour
    y = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)
    y = np.clip(y, 0, 1)
    return np.where(y <= .0031308, y * 12.92, 1.055 * np.power(np.maximum(y, 1e-9), 1 / 2.4) - .055)


def save(path, a, quality=90):
    from PIL import Image
    a = np.clip(a, 0, 1) * 255
    a = np.floor(a + np.random.default_rng(1).random(a.shape[:2] + (1,)))        # dither: no bands in dark skies
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6) if path.endswith("webp") else Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path)
