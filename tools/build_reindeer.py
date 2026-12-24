# Builds the reindeer from anatomy: blender -b --factory-startup -P tools/build_reindeer.py -- <out dir> [preview.png]
# Tubes with measured cross-sections are fused, smoothed and thinned; skeleton, weights, fur direction, coat pattern and
# occlusion come from the same measurements. Forward is +Z, up is +Y, metres, a grown cow of about one metre at the withers.
import bpy, sys, json, math, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
out, *rest = sys.argv[sys.argv.index('--') + 1:]
A = np.array
BONES = [('hips', -1, (0, .80, -.40)), ('chest', 0, (0, .80, .05)), ('neck1', 1, (0, .84, .42)), ('neck2', 2, (0, .94, .63)), ('head', 3, (0, 1.075, .83)), ('earL', 4, (.062, 1.135, .835)), ('earR', 4, (-.062, 1.135, .835)), ('tail', 0, (0, .90, -.655))]
for s, n in ((1, 'L'), (-1, 'R')):
    k = len(BONES); BONES += [('scap' + n, 1, (s * .085, .93, .29)), ('hum' + n, k, (s * .115, .69, .395)), ('fore' + n, k + 1, (s * .12, .565, .285)), ('fcan' + n, k + 2, (s * .10, .345, .305)), ('fhoof' + n, k + 3, (s * .095, .105, .305))]
for s, n in ((1, 'L'), (-1, 'R')):
    k = len(BONES); BONES += [('thigh' + n, 0, (s * .105, .80, -.47)), ('shank' + n, k, (s * .135, .600, -.360)), ('hcan' + n, k + 1, (s * .112, .425, -.565)), ('hhoof' + n, k + 2, (s * .103, .11, -.548))]
ID = {b[0]: i for i, b in enumerate(BONES)}

def spline(P, n):
    P = A(P, float); T = np.linspace(0, len(P) - 1, (len(P) - 1) * n + 1); o = []
    for t in T:
        i = min(int(t), len(P) - 2); f = t - i; a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        o.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return A(o)
class Tube:
    """stations: x, y, z, half extent on the 'up' side, on the 'down' side, half width; bones: [(station, bone)] in order"""
    def __init__(self, name, st, bones, n=6, seg=28, sq=2.0, up=None, blend=.55):
        self.name, self.S, self.bones, self.blend, self.sq = name, spline(st, n), bones, blend, sq; S = self.S; self.k = n; C = S[:, :3]; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; self.C, self.T = C, T
        X = np.tile(A([1., 0, 0]), (len(C), 1)); X -= T * (X * T).sum(1)[:, None]; X /= np.linalg.norm(X, axis=1)[:, None]; U = np.cross(T, X); U *= np.sign((U * A(up or (0, 1, 0))).sum(1))[:, None]; self.X, self.U = X, U
        a = np.linspace(0, 2 * np.pi, seg, endpoint=False); c, s = np.cos(a), np.sin(a); e = 2 / sq; c, s = np.sign(c) * abs(c) ** e, np.sign(s) * abs(s) ** e
        ext = np.where(s[None] > 0, S[:, 3:4], S[:, 4:5]); self.V = C[:, None] + X[:, None] * (c[None, :, None] * S[:, 5][:, None, None]) + U[:, None] * (s[None, :, None] * ext[..., None]); self.seg = seg
    def mesh(self):
        n, m = self.V.shape[:2]; V = [tuple(v) for v in self.V.reshape(-1, 3)]; F = []
        for i in range(n - 1):
            for j in range(m): F.append((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))
        V += [tuple(self.C[0]), tuple(self.C[-1])]; F += [(n * m, (j + 1) % m, j) for j in range(m)] + [(n * m + 1, (n - 1) * m + j, (n - 1) * m + (j + 1) % m) for j in range(m)]; return V, F
    def near(self, P):
        """normalised distance (1 = on the surface), metric distance outside, and station parameter for points"""
        D = P[:, None] - self.C[None]; al = (D * self.T[None]).sum(2); i = np.argmin((D ** 2).sum(2) + 0 * al, axis=1); r = np.arange(len(P)); d = D[r, i]; u = (d * self.U[i]).sum(1); x = (d * self.X[i]).sum(1); t = (d * self.T[i]).sum(1)
        S = self.S[i]; e = np.where(u > 0, S[:, 3], S[:, 4]); q = np.sqrt((x / S[:, 5]) ** 2 + (u / e) ** 2 + 1e-9); over = np.maximum(abs(t) - .02, 0) * ((i == 0) | (i == len(self.C) - 1)); return np.hypot((np.maximum(q - 1, 0)) * np.minimum(S[:, 5], e), over), i / self.k, u / e, x / S[:, 5]
def mir(st): return [(-s[0], *s[1:]) for s in st]

def catalogue(calf=False):
    P = []
    P.append(Tube('torso', [(0, .84, -.70, .045, .07, .055), (0, .835, -.655, .115, .15, .125), (0, .81, -.54, .195, .205, .180), (0, .79, -.38, .212, .225, .198), (0, .765, -.18, .222, .255, .212), (0, .755, .02, .232, .282, .218), (0, .755, .20, .252, .292, .205), (0, .765, .34, .262, .275, .180), (0, .775, .45, .225, .235, .150), (0, .78, .545, .145, .175, .105), (0, .78, .585, .06, .08, .05)], [(0, 'hips'), (3.2, 'hips'), (5.2, 'chest')], seg=36, sq=2.15, blend=1.6))
    P.append(Tube('neck', [(0, .80, .33, .19, .22, .125), (0, .845, .45, .165, .225, .120), (0, .90, .57, .130, .225, .106), (0, .97, .69, .105, .185, .090), (0, 1.045, .79, .092, .125, .080), (0, 1.085, .86, .07, .08, .07)], [(0, 'chest'), (1.1, 'neck1'), (2.9, 'neck2'), (4.5, 'head')], blend=1.0))
    H, d, u = A((0, 1.105, .80)), A((0, -.42, .907)), A((0, .907, .42)); h = lambda t, o, up, dn, w: (0, *(H + d * t + u * o)[1:], up, dn, w)
    P.append(Tube('head', [h(-.02, 0, .045, .05, .045), h(.03, .004, .073, .085, .073), h(.095, .004, .072, .092, .079), h(.16, -.004, .060, .085, .066), h(.225, -.012, .050, .066, .054), h(.285, -.014, .050, .060, .058), h(.330, -.015, .048, .056, .058), h(.362, -.018, .034, .040, .044)], [(0, 'head')], seg=28, sq=2.25))
    f = [(.075, .90, .27, .10, .12, .055), (.100, .80, .335, .125, .135, .075), (.115, .69, .37, .105, .125, .076), (.120, .575, .315, .070, .085, .060), (.112, .455, .300, .044, .050, .043), (.102, .350, .306, .036, .036, .036), (.098, .280, .304, .026, .030, .028), (.096, .200, .303, .024, .028, .026), (.095, .115, .304, .032, .038, .034), (.095, .062, .318, .036, .042, .040), (.095, .030, .334, .050, .046, .049), (.095, .000, .345, .062, .050, .055)]
    fb = [(0, 'scap'), (2.0, 'hum'), (3.1, 'fore'), (5.0, 'fcan'), (8.2, 'fhoof')]
    r = [(.075, .91, -.52, .10, .13, .06), (.098, .82, -.50, .165, .150, .090), (.120, .71, -.450, .145, .150, .092), (.132, .605, -.395, .092, .118, .070), (.124, .510, -.480, .056, .066, .048), (.113, .430, -.557, .040, .046, .034), (.110, .350, -.566, .032, .032, .029), (.107, .230, -.560, .026, .029, .027), (.104, .120, -.550, .033, .038, .034), (.103, .062, -.537, .036, .042, .040), (.103, .030, -.520, .050, .046, .049), (.103, .000, -.509, .062, .050, .055)]
    rb = [(0, 'hips'), (1.3, 'thigh'), (3.1, 'shank'), (5.0, 'hcan'), (8.2, 'hhoof')]
    for s, n in ((0, 'L'), (1, 'R')):
        P.append(Tube('front' + n, mir(f) if s else f, [(a, b + n) for a, b in fb], up=(0, 0, 1), seg=22, blend=.9)); P.append(Tube('rear' + n, mir(r) if s else r, [(a, b if b == 'hips' else b + n) for a, b in rb], up=(0, 0, 1), seg=22, blend=.9))
        e = [(.050, 1.125, .838, .020, .018, .018), (.085, 1.150, .826, .030, .010, .026), (.125, 1.168, .806, .030, .009, .028), (.160, 1.176, .786, .018, .007, .018), (.178, 1.178, .776, .006, .004, .006)]; P.append(Tube('ear' + n, mir(e) if s else e, [(0, 'ear' + n)], up=(0, .3, 1), seg=16, n=5))
    P.append(Tube('tail', [(0, .915, -.655, .04, .035, .045), (0, .875, -.71, .032, .028, .046), (0, .825, -.735, .022, .02, .034), (0, .79, -.74, .008, .008, .012)], [(0, 'tail')], up=(0, 0, 1), seg=16)); return P
EYE = (.071, *(A((1.105, .80)) + A((-.42, .907)) * .112 + A((.907, .42)) * .030))
PARTS = catalogue()

def obj(name, V, F):
    m = bpy.data.meshes.new(name); m.from_pydata(V, [], F); m.validate(); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def apply(o):
    bpy.context.view_layer.objects.active = o; dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
V, F = [], []
for p in PARTS: v, f = p.mesh(); F += [tuple(i + len(V) for i in q) for q in f]; V += v
body = obj('body', V, F); m = body.modifiers.new('n', 'WEIGHTED_NORMAL'); body.modifiers.clear()
r = body.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0085; r.adaptivity = 0; apply(body)
s = body.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 7; apply(body)
def arrays(o): m = o.data; m.calc_loop_triangles(); return A([v.co[:] for v in m.vertices]), A([t.vertices[:] for t in m.loop_triangles])
# loose fold of hair under the neck and along the belly: broad, soft, uneven
P, T = arrays(body); hsh = lambda x: np.modf(np.sin(x * 127.1) * 43758.5453)[0]
wob = lambda P, f, k: np.sin(P[:, 2] * f + 1.3 * np.sin(P[:, 1] * f * .7 + k)) * np.cos(P[:, 0] * f * 1.2 + k)
neck = np.clip(1 - np.abs(P[:, 2] - .60) / .26, 0, 1) * np.clip((.93 - P[:, 1] + (P[:, 2] - .60) * .62) / .2, 0, 1); P[:, 1] -= neck * (.020 + .014 * wob(P, 34, 1)); P[:, 0] *= 1 + neck * .10 * wob(P, 40, 2)
for i, v in enumerate(body.data.vertices): v.co = P[i]
def level(ratio):
    o = body.copy(); o.data = body.data.copy(); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_symmetry = False; apply(o); return o
full_P, full_T = arrays(body); tree = BVHTree.FromPolygons([tuple(p) for p in full_P], [tuple(t) for t in full_T]); print('full', len(full_P), len(full_T))

def describe(P, N):
    n = len(P); W = np.zeros((n, len(BONES))); flow = np.zeros((n, 3)); col = np.zeros((n, 4)); infl = np.zeros((n, len(PARTS))); info = []
    for k, p in enumerate(PARTS): d, t, u, x = p.near(P); info.append((d, t, u, x)); infl[:, k] = np.exp(-(d / .016) ** 1.5)
    for k, p in enumerate(PARTS):   # legs own what hangs below the belly; the trunk keeps its flanks
        if p.name[:5] in ('front', 'rearL', 'rearR'): infl[:, k] *= np.clip((np.where(P[:, 0] * (1 if p.name[-1] == 'L' else -1) > 0, 1, 0)) + np.clip(.03 - abs(P[:, 0]), 0, .03) * 10, 0, 1) * (1 + 3 * np.clip((.60 - P[:, 1]) / .1, 0, 1))
        if p.name == 'torso': infl[:, k] *= np.clip((P[:, 1] - .43) / .09, 0, 1)
    infl += 1e-9; infl /= infl.sum(1)[:, None]
    for k, p in enumerate(PARTS):
        d, t, u, x = info[k]; B = p.bones; w = np.zeros((n, len(B)))
        for j, (a, b) in enumerate(B):
            lo = np.ones(n) if j == 0 else np.clip((t - a) / p.blend + .5, 0, 1); hi = np.ones(n) if j == len(B) - 1 else 1 - np.clip((t - B[j + 1][0]) / p.blend + .5, 0, 1); lo, hi = lo * lo * (3 - 2 * lo), hi * hi * (3 - 2 * hi); w[:, j] = lo * hi
        w /= w.sum(1)[:, None] + 1e-9
        for j, (a, b) in enumerate(B): W[:, ID[b]] += infl[:, k] * w[:, j]
        i = np.clip((t * p.k).round().astype(int), 0, len(p.C) - 1); f = p.T[i] * (-1 if p.name in ('torso', 'neck', 'head') else 1); f = f + (A((0, -.45, 0)) if p.name == 'torso' else A((0, -1.1, 0)) if p.name == 'neck' else A((0, 0, 0)))[None] * (np.clip(-u, -.2, 1)[:, None] * .6 + .5); flow += infl[:, k:k + 1] * f
    flow -= N * (flow * N).sum(1)[:, None]; flow /= np.linalg.norm(flow, axis=1)[:, None] + 1e-6
    I = {p.name: k for k, p in enumerate(PARTS)}; g = lambda *a: sum(infl[:, I[x]] for x in a); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); y, z, x = P[:, 1], P[:, 2], abs(P[:, 0])
    legs = g('frontL', 'frontR', 'rearL', 'rearR'); tH = info[I['head']][1]
    pale = g('neck') * (.55 + .45 * st(1.0, .80, y)) + g('torso') * (st(.60, .50, y) * .75 + st(.36, .50, z) * .8 + st(-.50, -.70, z) * st(1.02, .90, y) * 1.05 + .30 * np.exp(-((y - .655 - .03 * np.sin(z * 7 + 1)) / .055) ** 2) * st(-.42, -.1, z)) + g('tail') * 1.0 + g('earL', 'earR') * .45
    pale += g('head') * (st(5.4, 6.4, tH) * .62 + st(.3, 1.6, 2.4 - tH) * .25) + legs * (st(.155, .10, y) * st(.045, .07, y) * .95 + st(.62, .52, y) * 0)
    eye = np.exp(-((np.c_[x, y, z] - A(EYE)) ** 2).sum(1) / .021 ** 2); dark = eye * 1.2 + legs * st(.62, .40, y) * (1 - st(.16, .10, y)) * .75 + g('head') * st(1.2, 3.0, tH) * (1 - st(5.0, 6.0, tH)) * .75 + g('torso') * st(.93, 1.0, y) * .35; hoof = legs * st(.052, .040, y); nose = g('head') * st(6.6, 7.0, tH)
    ln = .016 + g('neck') * (.020 + .030 * st(.98, .78, y)) + g('torso') * (.008 + .010 * st(.62, .50, y)) + g('tail') * .012; ln = ln * (1 - g('head') * .72) * (1 - legs * st(.66, .45, y) * .62) * (1 - g('earL', 'earR') * .6) * (1 - hoof) * (1 - nose); ln += legs * st(.13, .09, y) * st(.045, .07, y) * .008
    # occlusion from the full model
    R = np.random.default_rng(3); q = R.normal(size=(56, 3)); q /= np.linalg.norm(q, axis=1)[:, None]; ao = np.zeros(n)
    for i in range(n):
        d = q * np.sign(q @ N[i])[:, None]; w = d @ N[i]; o = Vector(P[i] + N[i] * .012); hit = 0.
        for k in range(len(d)):
            h = tree.ray_cast(o, Vector(d[k]), .9)[3]; hit += w[k] * (0 if h is None else 1 - h / 1.1)
        ao[i] = 1 - hit / w.sum()
    ao *= .72 + .28 * np.clip(N[:, 1] * .5 + .75, 0, 1); idx = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, idx, 1); w /= w.sum(1)[:, None]
    return dict(joint=idx.astype(np.uint8), weight=np.round(w * 255).astype(np.uint8), flow=np.round(np.c_[flow, np.zeros(n)] * 127).astype(np.int8), coat=np.round(np.clip(np.c_[pale, dark + hoof * 2 + nose * 2 * 0, ao, ln / .07], 0, 1) * 255).astype(np.uint8), hard=np.round(np.clip(np.c_[hoof, nose, np.zeros(n), np.zeros(n)], 0, 1) * 255).astype(np.uint8))
def normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], n)
    return N / (np.linalg.norm(N, axis=1)[:, None] + 1e-12)
blob, head = bytearray(), {'bones': [[b[0], b[1], list(b[2])] for b in BONES], 'lod': [], 'antlers': []}
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return [o, int(a.size)]
prev = None
for tris in (9000, 2600, 900):
    o = level(tris / len(full_T)); P, T = arrays(o); N = normals(P, T); d = describe(P, N); d['weight'][:, 0] += (255 - d['weight'].astype(int).sum(1)).astype(np.uint8)
    head['lod'].append({'n': len(P), 'pos': put(P.astype(np.float32)), 'nor': put(np.round(np.c_[N, np.zeros(len(N))] * 127).astype(np.int8)), **{k: put(v) for k, v in d.items()}, 'idx': put(T.astype(np.uint16))}); print('level', len(P), len(T)); prev = prev or (o, P, T, N, d); bpy.context.scene.collection.objects.unlink(o)

# --- antlers: kept through midwinter by cows and young animals. Beam sweeps back and up, then forward; shovel-like brow tine
def tube(path, r0, r1, seg=7, n=5, flat=None):
    S = spline(path, n); t = np.linspace(0, 1, len(S)); T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; ref = A([.3, .2, 1.]); X = np.cross(T, ref); X /= np.linalg.norm(X, axis=1)[:, None]; Y = np.cross(T, X); a = np.linspace(0, 2 * np.pi, seg, endpoint=False); r = r0 + (r1 - r0) * t ** .9
    V = S[:, None] + (X[:, None] * np.cos(a)[None, :, None] + Y[:, None] * np.sin(a)[None, :, None] * (1 if flat is None else flat)) * r[:, None, None]; F = []
    for i in range(len(S) - 1):
        for j in range(seg): b, c = i * seg + j, i * seg + (j + 1) % seg; F += [(b, c, b + seg), (c, c + seg, b + seg)]
    V = np.r_[V.reshape(-1, 3), S[-1:]]; e = (len(S) - 1) * seg; F += [(e + j, e + (j + 1) % seg, len(V) - 1) for j in range(seg)]; return V, F
def antler(size, seed, brow=1., tines=4, both=(1, 1)):
    V, F = np.zeros((0, 3)), []; R = np.random.default_rng(seed)
    for side in (1, -1):
        if not both[0 if side > 0 else 1]: continue
        j = lambda k=.05: 1 + (R.random() - .5) * 2 * k * 2; b = A((.040, 1.168, .812)); L = [A(p) * A((j(), j(), j())) * size for p in ((0, 0, 0), (.035, .10, -.10), (.105, .28, -.24), (.190, .50, -.27), (.235, .72, -.17), (.215, .90, -.01))]; path = [b + p for p in L]; c = spline(path, 8); at = lambda t: c[int(t * (len(c) - 1))]; th = .0165 * size ** .35; items = [(path, th * 1.25, .0045, None)]
        if brow: w = R.random() * .03; items.append(([at(.04), at(.04) + A((-.012, .035, .085)) * size * brow, at(.04) + A((-.03 + w, .075, .175)) * size * brow, at(.04) + A((-.03 + w, .125, .235)) * size * brow], th * .85, .003, 1.9)); items.append(([at(.12), at(.12) + A((.02, .07, .10)) * size * brow, at(.12) + A((.03, .16, .17)) * size * brow, at(.12) + A((.02, .23, .20)) * size * brow], th * .8, .003, None))
        for k in range(tines): t = .62 + .33 * k / max(tines - 1, 1); q = at(t); l = (.20 - .03 * k) * size * j(.2); items.append(([q, q + A((-.02, .45, -.55)) * l, q + A((-.05, 1.0, -.62)) * l], th * .62, .0025, None))
        for p, r0, r1, fl in items: v, f = tube([tuple(q) for q in p], r0, r1, flat=fl); v = v * A((side, 1, 1)); f = f if side > 0 else [(a, d, e) for a, e, d in f]; F += [tuple(i + len(V) for i in q) for q in f]; V = np.r_[V, v]
    return V, A(F)
ant = [antler(.52, 1, 1., 3), antler(.36, 5, .7, 2), antler(.78, 9, 1.05, 4), antler(.50, 12, .9, 3, (1, 0))]
for V, F in ant: head['antlers'].append({'n': len(V), 'pos': put(V.astype(np.float32)), 'nor': put(np.round(np.c_[normals(V, F), np.zeros(len(V))] * 127).astype(np.int8)), 'idx': put(F.astype(np.uint16))}); print('antler', len(F))
V = []; F = []
for s in (1, -1):
    c = A(EYE) * A((s, 1, 1)); k = len(V); n, m = 7, 12
    for i in range(n + 1):
        for j in range(m): a, b = math.pi * i / n, 2 * math.pi * j / m; V.append(c + A((math.cos(a) * s * .8, math.sin(a) * math.cos(b), math.sin(a) * math.sin(b) * 1.15)) * .0165)
    for i in range(n):
        for j in range(m): a, b = k + i * m + j, k + i * m + (j + 1) % m; F += [(a, b, a + m), (b, b + m, a + m)] if s > 0 else [(a, a + m, b), (b, a + m, b + m)]
V, F = A(V), A(F); nn = normals(V, F); nn *= np.sign((nn * (V - np.where(V[:, :1] > 0, 1, 0) * A(EYE) - np.where(V[:, :1] > 0, 0, 1) * A(EYE) * A((-1, 1, 1)))).sum(1))[:, None]; head['eyes'] = {'n': len(V), 'pos': put(V.astype(np.float32)), 'nor': put(np.round(np.c_[nn, np.zeros(len(V))] * 127).astype(np.int8)), 'idx': put(F.astype(np.uint16)), 'at': list(EYE)}
open(out + '/reindeer.bin', 'wb').write(blob); json.dump(head, open(out + '/reindeer.json', 'w')); print('bytes', len(blob))

if rest:
    o, P, T, N, d = prev; bpy.context.scene.collection.objects.unlink(body); bpy.context.scene.collection.objects.link(o); m = o.data; at = m.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c = d['coat'] / 255.; base = A((.17, .135, .11)); pal = A((.62, .60, .56)); drk = A((.06, .048, .04)); q = base + (pal - base) * c[:, :1]; q = q + (drk - q) * np.minimum(c[:, 1:2], 1); q *= c[:, 2:3]
    for i in range(len(P)): at.data[i].color = (*q[i], 1)
    for p in m.polygons: p.use_smooth = True
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'c'; nt.links.new(ca.outputs[0], b.inputs[0]); m.materials.append(mt)
    e_ = head['eyes']; EV = np.frombuffer(bytes(blob[e_['pos'][0]:e_['pos'][0] + e_['pos'][1] * 4]), np.float32).reshape(-1, 3); EF = np.frombuffer(bytes(blob[e_['idx'][0]:e_['idx'][0] + e_['idx'][1] * 2]), np.uint16).reshape(-1, 3); eo = obj('eyes', [tuple(map(float, v)) for v in EV], [tuple(map(int, f)) for f in EF]); em = bpy.data.materials.new('e'); em.use_nodes = True; em.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.01, .008, .006, 1); em.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .1; eo.data.materials.append(em)
    V, F = ant[0]; a = obj('ant', [tuple(v) for v in V], [tuple(int(i) for i in f) for f in F]); am = bpy.data.materials.new('a'); am.use_nodes = True; am.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.32, .25, .18, 1); a.data.materials.append(am)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 800, 560; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .8, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    L = bpy.data.lights.new('l', 'SUN'); L.energy = 2.5; lo = bpy.data.objects.new('l', L); sc.collection.objects.link(lo); lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = Vector((-.6, -.9, -.5)).to_track_quat('-Z', 'Y')
    cm = bpy.data.cameras.new('c'); cm.lens = 70; co = bpy.data.objects.new('c', cm); sc.collection.objects.link(co); sc.camera = co; co.rotation_mode = 'QUATERNION'
    for k, e in enumerate([(4.6, 1.2, .1), (3.0, 1.3, 3.6), (-2.6, 1.6, -3.4), (.0, 1.3, 4.4)]):
        e = Vector(e); f = (Vector((0, .72, .08)) - e).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f); from mathutils import Matrix; co.matrix_world = Matrix(((r.x, u.x, -f.x, e.x), (r.y, u.y, -f.y, e.y), (r.z, u.z, -f.z, e.z), (0, 0, 0, 1))); sc.render.filepath = rest[0] + f'{k}.png'; bpy.ops.render.render(write_still=True)
