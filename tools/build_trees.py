"""Builds one Lapland tree variant from the branch library:
     - <name>.json : LOD0 / LOD1 card meshes (positions, normals, tangents, uvs, colour)
     - imp_<name>_{col,nor}.png : 8-view impostor strip, ray traced from the full-detail branches
   blender -b -P build_trees.py -- <variant> <branchdir> <outdir> <twig texture dir>"""
import bpy, sys, math, random, json
from mathutils import Vector, Matrix, Euler
var, brd, out, texdir, *modes = sys.argv[sys.argv.index('--') + 1:]
random.seed(sum(map(ord, var)) * 7)

SPEC = {
    # kind, height, crown radius, snow types (weights over a,b,c,d), droop
    'spruce1': dict(k='spruce', H=14.5, R=1.12, mix='aabbbc', droop=34, dy=.30, n=6),
    'spruce2': dict(k='spruce', H=11.5, R=1.55, mix='abbbbd', droop=38, dy=.30, n=6),
    'spruce3': dict(k='spruce', H=8.6, R=1.22, mix='aaabbc', droop=30, dy=.27, n=6),
    'spruce4': dict(k='spruce', H=4.4, R=.95, mix='aabbbd', droop=30, dy=.21, n=6),
    'pine1': dict(k='pine', H=13.0, R=2.3, mix='aabbd'),
    'pine2': dict(k='pine', H=9.4, R=2.0, mix='abbbd'),
    'birch1': dict(k='birch', H=7.2, stems=2),
    'birch2': dict(k='birch', H=3.1, stems=7),
}[var]
H = SPEC['H']
branches = []   # (type, Matrix, ao)
trunks = []     # list of [(point, radius)]


def place(t, p, az, pitch, L, roll=0., ao=1.):
    m = (Matrix.Translation(p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'Y')
         @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Diagonal((L, L * random.uniform(.85, 1.15) * random.choice((-1, 1)), L, 1)))
    branches.append((t, m, ao))


if SPEC['k'] == 'spruce':
    lean = Vector((random.uniform(-.02, .02), random.uniform(-.02, .02), 0))
    hook = random.uniform(-1, 1) * .06
    ctr = lambda z: Vector((lean.x * z + hook * H * max(0, (z / H - .86) / .14) ** 2 * .5, lean.y * z, z))
    trunks.append([(ctr(H * i / 14), .012 + .0105 * H * (1 - i / 14) ** .9) for i in range(15)])
    z, k = .22, 0
    while z < H * .985:
        u = z / H
        prof = (min(1, .62 + u * 3.2)) * (1 - u) ** .62 * 1.12 + .06
        lump = 1 + .22 * math.sin(z * 2.1 + H) + random.uniform(-.12, .12)
        L = max(.16, SPEC['R'] * prof * lump)
        n = SPEC['n'] if u < .82 else 4
        for i in range(n):
            if random.random() < .07: continue
            az = k * 1.13 + i * 2 * math.pi / n + random.uniform(-.28, .28)
            pitch = math.radians(SPEC['droop'] * (1 - u * .85) + random.uniform(-9, 9)) if u < .93 else math.radians(-18 + random.uniform(-15, 15))
            place(random.choice(SPEC['mix']), ctr(z + random.uniform(-.09, .09)), az, pitch, L * random.uniform(.78, 1.16), random.uniform(-.2, .2))
        z += SPEC['dy'] * (.62 + .62 * (1 - u)); k += 1
    for i in range(3): place('b', ctr(H * .965), i * 2.1, math.radians(-68), .34)
elif SPEC['k'] == 'pine':
    bend = random.uniform(.1, .3)
    ctr = lambda z: Vector((bend * math.sin(z * .42), bend * .6 * math.sin(z * .31 + 1), z))
    trunks.append([(ctr(H * i / 14), .015 + .0095 * H * (1 - i / 14) ** .7) for i in range(15)])
    base = H * .46
    z = base
    while z < H * .97:
        u = (z - base) / (H - base)
        for i in range(random.choice((2, 3, 3))):
            az = random.uniform(0, 6.283); limb = SPEC['R'] * (math.sin(math.pi * min(1, .22 + u * .72)) ** .8) * random.uniform(.6, 1.05)
            rise = math.radians(12 + 26 * u + random.uniform(-10, 10)); p0 = ctr(z)
            d = Vector((math.cos(az) * math.cos(rise), math.sin(az) * math.cos(rise), math.sin(rise)))
            pts = [(p0 + d * limb * f + Vector((0, 0, -.18 * limb * f * f)), .045 * (1 - f * .75)) for f in (0, .33, .66, 1)]
            trunks.append(pts)
            for f in (.45, .62, .8, .96):
                q = p0 + d * limb * f + Vector((0, 0, -.18 * limb * f * f))
                for j in range(3 if f > .6 else 2):
                    place(random.choice(SPEC['mix']), q, az + random.uniform(-1.5, 1.5), math.radians(random.uniform(-22, 16)), random.uniform(.58, .92), random.uniform(-.4, .4))
        z += .30 + .16 * (1 - u)
    for i in range(7): place('b', ctr(H * .97), i * .9, math.radians(-random.uniform(5, 50)), random.uniform(.5, .8))
    for i in range(6):                                  # dead lower snags
        zz = H * random.uniform(.2, .45); az = random.uniform(0, 6.28); L = random.uniform(.3, .8)
        trunks.append([(ctr(zz), .018), (ctr(zz) + Vector((math.cos(az) * L, math.sin(az) * L, -.05)), .006)])
else:
    def limb(p, d, L, r, lv):
        n = 5; pts = [(p.copy(), r)]; q = p.copy(); dd = d.copy()
        for i in range(n):
            dd = (dd + Vector((random.gauss(0, .10), random.gauss(0, .10), .05))).normalized(); q = q + dd * L / n
            pts.append((q.copy(), r * (1 - .78 * (i + 1) / n)))
            f = (i + 1) / n
            if lv < 1 and f > .25:
                for _ in range(2 if H > 5 else 1):
                    a = random.uniform(0, 6.28); e = (dd + Vector((math.cos(a), math.sin(a), .1)) * .75).normalized()
                    limb(q, e, L * random.uniform(.25, .42) * (1.2 - f * .5), r * .4, lv + 1)
            if f > .3 or lv > 0:
                for _ in range(3 if lv else 2):
                    a = random.uniform(0, 6.28); e = (dd * .8 + Vector((math.cos(a), math.sin(a), random.uniform(-.15, .45)))).normalized()
                    az = math.atan2(e.y, e.x); pit = -math.asin(max(-1, min(1, e.z)))
                    place('e', q, az, pit, random.uniform(.65, 1.15) * (1.15 if H > 5 else .85), random.uniform(-1.5, 1.5))
        trunks.append(pts)
    for s in range(SPEC['stems']):
        a = s * 6.283 / SPEC['stems'] + random.uniform(-.4, .4); sp = .10 if H > 5 else .5
        limb(Vector((math.cos(a) * .12, math.sin(a) * .12, 0)), Vector((math.cos(a) * sp, math.sin(a) * sp, 1)).normalized(), H * random.uniform(.72, .95), .0095 * H, 0)

# ---------------------------------------------------------------- real-time meshes
UV = {  # sprite cell in the 4x3 atlas (col,row from the top) ; image spans [-.06,1.06] x [c-.56,c+.56]
    'a': 0, 'b': 1, 'c': 2, 'd': 3}


def cell(c, r, u, v):  # u,v in 0..1 image space (v up)
    e = .004
    return ((c + e + u * (1 - 2 * e)) / 4, 1 - (r + 1 - (e + v * (1 - 2 * e))) / 3)


def mesh(lod):
    P, N, T, U, C, I = [], [], [], [], [], []
    maxr = max((Vector((m.translation.x, m.translation.y)).length + m.to_scale().x for _, m, _ in branches), default=1)

    def quadgrid(m, pts, uvs, tris, nrm, tan, layer):
        b = len(P)
        nm = (m.to_3x3() @ nrm).normalized(); tm = (m.to_3x3() @ tan).normalized()
        w = 1. if (m.to_3x3().determinant() > 0) else -1.
        for p, uv in zip(pts, uvs):
            q = m @ Vector(p); r = Vector((q.x, q.y)).length
            P.append(q); N.append(nm); T.append((*tm, w)); U.append(uv)
            ao = .34 + .66 * min(1, max(0, r / maxr) ** .8 * 1.25)
            C.append((ao, layer, min(1, q.z / H)))
        for t in tris: I.extend(b + i for i in t)

    bs = branches
    if lod == 1:
        rnd = random.Random(5); keep = .42 if SPEC['k'] != 'birch' else .40
        bs = [(t, m @ Matrix.Diagonal((1.22, 1.45, 1.35, 1)), a) for t, m, a in branches if rnd.random() < keep]
    for t, m, _ in bs:
        if t == 'e':
            iv = lambda x, y: cell(0, 2, (x + .06) / 1.12, (y + .56) / 1.12)
            xs = (-.02, 1.03); ys = (-.50, .50)
            pt = [(x, y, 0) for x in xs for y in ys]
            quadgrid(m, pt, [iv(p[0], p[1]) for p in pt], [(0, 2, 1), (1, 2, 3)], Vector((0, 0, 1)), Vector((1, 0, 0)), .0)
            continue
        c = UV[t]
        # top spray, bent over its spine
        iv = lambda x, y: cell(c, 0, (x + .06) / 1.12, (y + .56) / 1.12)
        xs = (-.03, .5, 1.03) if lod else (-.03, .34, .68, 1.03); ys = (-.40, 0, .40)
        pt = [(x, y, -.26 * max(x, 0) ** 2 - .42 * abs(y) ** 1.5 + .035) for x in xs for y in ys]
        tr = []
        for i in range(len(xs) - 1):
            for j in range(2):
                a = i * 3 + j; tr += [(a, a + 3, a + 1), (a + 1, a + 3, a + 4)]
        quadgrid(m, pt, [iv(p[0], p[1]) for p in pt], tr, Vector((0, 0, 1)), Vector((1, 0, 0)), .0)
        # side profile
        iv = lambda x, z: cell(c, 1, (x + .06) / 1.12, (z + .10 + .56) / 1.12)
        pt = [(x, 0, z) for x in (-.03, 1.03) for z in (-.46, .14)]
        quadgrid(m, pt, [iv(p[0], p[2]) for p in pt], [(0, 2, 1), (1, 2, 3)], Vector((0, -1, 0)), Vector((1, 0, 0)), .0)
        # front profile (branch pointing at the viewer) : camera looked along -X, image right = +Y
        iv = lambda y, z: cell(c if c < 3 else 3, 2 if c else 1, 0, 0)
        cc = {0: 1, 1: 2, 2: 1, 3: 3}[c]
        iv = lambda y, z: cell(cc, 2, (y + .56) / 1.12, (z + .10 + .56) / 1.12)
        pt = [(.60, y, z) for y in (-.42, .42) for z in (-.46, .14)]
        quadgrid(m, pt, [iv(p[1], p[2]) for p in pt], [(0, 2, 1), (1, 2, 3)], Vector((1, 0, 0)), Vector((0, 1, 0)), .0)
    # wood: uv.x<0 flags bark, sampled from the bark texture instead of the atlas
    sides = 7 if lod == 0 else 5
    for pts in (trunks if lod == 0 else [t for t in trunks if t[0][1] > .03]):
        base = len(P); run = 0
        for i, (p, r) in enumerate(pts):
            d = ((pts[min(i + 1, len(pts) - 1)][0]) - (pts[max(i - 1, 0)][0])).normalized()
            a = d.orthogonal().normalized(); b = d.cross(a)
            if i: run += (p - pts[i - 1][0]).length
            for s in range(sides + 1):
                th = s / sides * 2 * math.pi; n = a * math.cos(th) + b * math.sin(th)
                P.append(p + n * r); N.append(n); T.append((*(b * math.cos(th) - a * math.sin(th)), 1)); U.append((s / sides * max(1, round(r * 14)), run * .5))
                C.append((.55 + .45 * min(1, p.z / 2.5) if SPEC['k'] != 'spruce' else .5, 1., min(1, p.z / H)))
            if i:
                for s in range(sides):
                    q = base + (i - 1) * (sides + 1) + s; I.extend((q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1))
    f = lambda A: [round(x, 4) for v in A for x in v]
    # z-up -> y-up
    Y = lambda v: (v[0], v[2], -v[1])
    return dict(p=f([Y(v) for v in P]), n=f([Y(v) for v in N]), t=f([(*Y(v), v[3]) for v in T]), u=f(U), c=f(C), i=I)


L0, L1 = mesh(0), mesh(1)

# ---------------------------------------------------------------- impostor
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
lib = {}
for t in set(b[0] for b in branches):
    with bpy.data.libraries.load(f'{brd}/{t}.blend') as (a, b): b.objects = a.objects
    col = bpy.data.collections.new('L_' + t)
    for o in b.objects: col.objects.link(o)
    lib[t] = col
for im in bpy.data.images:
    if im.name.startswith('fir_sapling_medium_'): im.filepath = f"{texdir}/{im.name.split('.')[0]}_1k.png"; im.reload()
for t, m, _ in branches:
    e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = lib[t]; e.matrix_world = m; sc.collection.objects.link(e)
cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1
for pts in trunks:
    s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
    for k, (p, r) in enumerate(pts): s.points[k].co = (*p, 1); s.points[k].radius = r
wo = bpy.data.objects.new('w', cu); sc.collection.objects.link(wo)
wm = bpy.data.materials.new('wood'); wm.use_nodes = True; t = wm.node_tree; t.nodes.clear()
o = t.nodes.new('ShaderNodeOutputMaterial'); s = t.nodes.new('ShaderNodeBsdfDiffuse')
s.inputs[0].default_value = {'spruce': (.10, .085, .075, 1), 'pine': (.21, .115, .065, 1), 'birch': (.42, .40, .39, 1)}[SPEC['k']]
t.links.new(s.outputs[0], o.inputs[0]); cu.materials.append(wm)


def to_normals():
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        t = m.node_tree
        for n in list(t.nodes):
            if n.type == 'BSDF_DIFFUSE':
                g = t.nodes.new('ShaderNodeNewGeometry'); v = t.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'
                v.inputs[1].default_value = (.5,) * 3; v.inputs[2].default_value = (.5,) * 3; e = t.nodes.new('ShaderNodeEmission')
                # world normals; pack_trees.py rotates each view into its camera frame
                t.links.new(g.outputs['Normal'], v.inputs[0]); t.links.new(v.outputs[0], e.inputs[0])
                for l in list(n.outputs[0].links): t.links.new(e.outputs[0], l.to_socket)


w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.transparent_max_bounces = 24; sc.cycles.diffuse_bounces = 2
ext = max((Vector((m.translation.x, m.translation.y)).length + m.to_scale().x for _, m, _ in branches), default=1)
size = max(H * 1.03, ext * (4.0 if SPEC['k'] != 'birch' else 3.1))         # vertical extent; width = size/2
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.sensor_fit = 'VERTICAL'; c.ortho_scale = size; c.clip_end = 100; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x = 256; sc.render.resolution_y = 512
for mode in (modes or ('col', 'nor')):
    if mode == 'nor': to_normals()
    bg.inputs[0].default_value = (1, 1, 1, 1) if mode == 'col' else (0, 0, 0, 1)
    sc.view_settings.view_transform = 'Standard' if mode == 'col' else 'Raw'; sc.cycles.samples = 20 if mode == 'col' else 8; sc.cycles.use_denoising = False
    for v in range(8):
        a = v / 8 * 2 * math.pi
        co.location = (math.sin(a) * 40, -math.cos(a) * 40, size / 2 - .02 * size); co.rotation_euler = (math.pi / 2, 0, a)
        sc.render.filepath = f'{out}/v_{var}_{mode}_{v}.png'; bpy.ops.render.render(write_still=True)
json.dump(dict(name=var, kind=SPEC['k'], H=H, R=ext, size=size, lod=[L0, L1]), open(f'{out}/{var}.json', 'w'))
print('TREE', var, 'branches', len(branches), 'tris', len(L0['i']) // 3, len(L1['i']) // 3, 'size', round(size, 2), 'R', round(ext, 2))
