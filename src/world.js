// World description: a closed loop of about 25 km through the landscapes of northern Finnish Lapland:
// lake shore, strait, pine heath, open mire, river valley, mountain birch, bare fell, snow-loaded treeline, spruce hills.
// Pure data + functions (no three.js) so it can be tested in node.

// ---------- noise -------------------------------------------------------
const P = new Uint8Array(512);
{
  let s = 1337;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
const G = [[1, 0], [.7071, .7071], [0, 1], [-.7071, .7071], [-1, 0], [-.7071, -.7071], [0, -1], [.7071, -.7071]];
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const X = xi & 255, Y = yi & 255;
  const g = (h, a, b) => { const q = G[h & 7]; return q[0] * a + q[1] * b; };
  const a = g(P[P[X] + Y], xf, yf), b = g(P[P[X + 1] + Y], xf - 1, yf);
  const c = g(P[P[X] + Y + 1], xf, yf - 1), d = g(P[P[X + 1] + Y + 1], xf - 1, yf - 1);
  return 1.5 * (a + u * (b - a) + v * (c - a + u * (a - b - c + d)));
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };


// ---------- route -------------------------------------------------------
// Control polygon of the road (metres, x east, z south), driven clockwise. Regions are given in control-point units.
const CP = [
  [2900, -900], [2760, -200], [2960, 480], [2660, 1120], [2880, 1780], [2600, 2420],              // village, lake shore
  [2330, 3000], [1700, 3440], [980, 3250], [320, 3560], [-420, 3400],                             // strait, pine heath
  [-1050, 3560], [-1900, 3330], [-2750, 3080], [-3330, 2520],                                     // café, mire
  [-3250, 1800], [-3480, 1080], [-3270, 380], [-3400, -330], [-3230, -980],                       // river valley, church village
  [-3130, -1560], [-2560, -1760], [-2620, -2330], [-2060, -2480],                                 // rapids, birch slopes
  [-1780, -3050], [-1030, -2950], [-420, -3370], [330, -3180], [900, -3420],                      // open fell
  [1420, -2960], [1930, -3040], [2230, -2560],                                                    // resort at the treeline
  [1850, -2080], [2350, -1760], [2480, -1330],                                                    // spruce hills
];
// Road height above the big lake (m) at each control point. The land around the road bends toward it.
const PROFILE = [7, 6, 6, 7, 6, 6.5, 10, 22, 34, 40, 38, 35, 34, 33, 24, 17.5, 18, 17.5, 17.5, 18.4, 32, 60, 87, 117, 146, 162, 157, 167, 160, 138, 117, 100, 75, 46, 21];
/** What grows, how the road is built and what the air does in each region. u = control point where it begins. */
export const REGIONS = [
  { id: 'village', u: -.55, name: 'Rantakylä', note: 'Fishing village', road: 'Rantatie', pine: .5, spruce: .15, birch: .35, dens: .5, size: .92, pack: -.25, wind: 0, mist: 1.15, bend: 8, rock: .5, tykky: 0, lim: 50 },
  { id: 'shore', u: .9, name: 'Muddusjärvi', note: 'Frozen lake shore', road: 'Inarintie', pine: .72, spruce: .05, birch: .23, dens: .62, size: .86, pack: 0, wind: .35, mist: 1.2, bend: 26, rock: 1, tykky: 0, lim: 80 },
  { id: 'heath', u: 6.35, name: 'Pine heath', note: 'Old forest on dry ground', road: 'Inarintie', pine: .9, spruce: .04, birch: .06, dens: 1, size: 1.12, pack: 0, wind: -.6, mist: .9, bend: 20, rock: .25, tykky: 0, lim: 80 },
  { id: 'cafe', u: 10.35, name: 'Outa crossroads', note: 'Café and charging', road: 'Inarintie', pine: .6, spruce: .3, birch: .1, dens: .8, size: 1, pack: -.2, wind: -.3, mist: 1, bend: 6, rock: .1, tykky: 0, lim: 60 },
  { id: 'mire', u: 11.3, name: 'Outa mire', note: 'Open bog', road: 'Inarintie', pine: .75, spruce: .1, birch: .15, dens: .12, size: .42, pack: .15, wind: .5, mist: 1.7, bend: 4, rock: 0, tykky: 0, lim: 80 },
  { id: 'river', u: 14.1, name: 'Outajoki', note: 'River valley', road: 'Jokivarrentie', pine: .06, spruce: .04, birch: .9, dens: .55, size: .95, pack: 0, wind: .1, mist: 1.5, bend: 14, rock: .3, tykky: 0, lim: 80 },
  { id: 'birch', u: 19.5, name: 'Birch slopes', note: 'Mountain birch', road: 'Tunturitie', pine: .02, spruce: .02, birch: .96, dens: .85, size: .62, pack: .25, wind: .3, mist: .9, bend: 10, rock: .4, tykky: 0, lim: 80 },
  { id: 'fell', u: 23.2, name: 'Susitunturi', note: 'Open fell', road: 'Tunturitie', pine: 0, spruce: .02, birch: .98, dens: .16, size: .4, pack: .6, wind: 1.6, mist: .7, bend: 16, rock: .9, tykky: 0, lim: 80 },
  { id: 'igloos', u: 28.9, name: 'Tunturilampi', note: 'Glass igloos', road: 'Tunturitie', pine: .05, spruce: .6, birch: .35, dens: .42, size: .8, pack: .3, wind: .1, mist: .9, bend: 8, rock: .3, tykky: 1, lim: 60 },
  { id: 'hills', u: 31.4, name: 'Spruce hills', note: 'Rolling forest', road: 'Rantatie', pine: .12, spruce: .78, birch: .1, dens: 1, size: 1.05, pack: .2, wind: -.5, mist: 1.1, bend: 18, rock: .15, tykky: .35, lim: 80 },
];
const M = 60000, nCP = CP.length, uAt = i => i / M * nCP;
const RAW = (() => { // uniform cubic B-spline: curvature is continuous everywhere
  const px = new Float64Array(M), pz = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const u = uAt(i), k = Math.floor(u), t = u - k, q = j => CP[((k + j) % nCP + nCP) % nCP], a = (1 - t) ** 3 / 6, b = (3 * t ** 3 - 6 * t * t + 4) / 6, c = (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, d = t ** 3 / 6, A = q(-1), B = q(0), C = q(1), D = q(2);
    px[i] = a * A[0] + b * B[0] + c * C[0] + d * D[0]; pz[i] = a * A[1] + b * B[1] + c * C[1] + d * D[1];
  }
  return { px, pz };
})();
const regionAtU = u => { let r = REGIONS.length - 1; for (let i = 0; i < REGIONS.length; i++) if (u >= REGIONS[i].u) r = i; if (u >= nCP + REGIONS[0].u) r = 0; return r; };
export const road = (() => {
  const { px, pz } = RAW, w0 = i => (i % M + M) % M;
  // small bends inside each region
  const amp = new Float64Array(M); { let s = 0; const R = 700, v = i => REGIONS[regionAtU(uAt(w0(i)))].bend; for (let i = -R; i <= R; i++) s += v(i); for (let i = 0; i < M; i++) { amp[i] = s / (2 * R + 1); s += v(i + R + 1) - v(i - R); } }
  let s = 0; const qx = new Float64Array(M + 1), qz = new Float64Array(M + 1), al = new Float64Array(M + 1), per = (x, y) => { const f = smooth(.965, 1, x / 25000); return noise(x / 235, y) * (1 - f) + noise((x - 25000) / 235, y) * f; };
  for (let i = 0; i < M; i++) { const a = w0(i - 1), b = w0(i + 1), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz), o = amp[i] * per(i / M * 25000, 4.4) * 1.5 * smooth(0, 400, Math.min(i, M - i) / M * 25000); qx[i] = px[i] - dz / l * o; qz[i] = pz[i] + dx / l * o; }
  qx[M] = qx[0]; qz[M] = qz[0]; for (let i = 1; i <= M; i++) al[i] = al[i - 1] + Math.hypot(qx[i] - qx[i - 1], qz[i] - qz[i - 1]);
  const L = al[M], N = Math.round(L), ds = L / N, x = new Float32Array(N), z = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N), k = new Float32Array(N), u = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) { s = i * ds; while (al[j + 1] < s) j++; const f = (s - al[j]) / (al[j + 1] - al[j]); x[i] = mix(qx[j], qx[j + 1], f); z[i] = mix(qz[j], qz[j + 1], f); u[i] = uAt(j + f); }
  const w = i => (i % N + N) % N;
  for (let i = 0; i < N; i++) { const a = w(i - 3), b = w(i + 3), dx = x[b] - x[a], dz = z[b] - z[a], l = Math.hypot(dx, dz); tx[i] = dx / l; tz[i] = dz / l; }
  for (let i = 0; i < N; i++) { const a = w(i - 5), b = w(i + 5); k[i] = Math.atan2(tx[a] * tz[b] - tz[a] * tx[b], tx[a] * tx[b] + tz[a] * tz[b]) / (10 * ds); }
  return { N, L, ds, x, z, tx, tz, k, u, w };
})();
const { N, w } = road;
const box = (A, r) => { const o = new Float32Array(N); let s = 0; for (let i = -r; i <= r; i++) s += A[w(i)]; for (let i = 0; i < N; i++) { o[i] = s / (2 * r + 1); s += A[w(i + r + 1)] - A[w(i - r)]; } return o; };
/** road index at control-point position u, plus an offset in metres */
export const iu = (u, m = 0) => { let a = 0, b = N - 1; while (b - a > 1) { const c = (a + b) >> 1; road.u[c] < u ? a = c : b = c; } return w(Math.round(b + m / road.ds)); };
export const regionOf = i => regionAtU(road.u[w(i)]);
const KEYS = ['pine', 'spruce', 'birch', 'dens', 'size', 'pack', 'wind', 'mist', 'rock', 'tykky'];
/** region character along the road, with several hundred metres of transition */
export const along = Object.fromEntries(KEYS.map(k => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = REGIONS[regionOf(i)][k]; return [k, box(box(a, 190), 130)]; }));

// nearest-road lookup: fine raster close to the road, coarse one everywhere else, then local refinement
const NG = 1024, NC = 10, HALF = NG * NC / 2, CN = 160, CC = 64;
const nearest = new Int32Array(NG * NG).fill(-1), coarse = new Int32Array(CN * CN);
{
  const best = new Float32Array(NG * NG).fill(1e9), R = 32; // 320 m reach
  for (let i = 0; i < N; i += 6) {
    const cx = Math.floor((road.x[i] + HALF) / NC), cz = Math.floor((road.z[i] + HALF) / NC);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X >= NG || Z >= NG) continue;
      const dx = (X + .5) * NC - HALF - road.x[i], dz = (Z + .5) * NC - HALF - road.z[i], d = dx * dx + dz * dz, q = Z * NG + X;
      if (d < best[q]) { best[q] = d; nearest[q] = i; }
    }
  }
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { const x = (i + .5) * CC - HALF, z = (j + .5) * CC - HALF; let b = 0, bd = 1e12; for (let k = 0; k < N; k += 40) { const d = (road.x[k] - x) ** 2 + (road.z[k] - z) ** 2; if (d < bd) { bd = d; b = k; } } coarse[j * CN + i] = b; }
}
const nr = { i: 0, f: 0, d: 1e4 };
/** nearest road sample. returns shared {i, f (fraction to i+1), d (signed, + = right of travel)} */
export function nearRoad(x, z, hint = -1, span = 14) {
  let i = hint;
  if (i < 0) {
    const X = Math.floor((x + HALF) / NC), Z = Math.floor((z + HALF) / NC); i = (X < 0 || Z < 0 || X >= NG || Z >= NG) ? -1 : nearest[Z * NG + X];
    if (i < 0) { // far away: the distance matters, the exact foot point does not
      i = coarse[Math.min(CN - 1, Math.max(0, Math.floor((z + HALF) / CC))) * CN + Math.min(CN - 1, Math.max(0, Math.floor((x + HALF) / CC)))];
      const dx = x - road.x[i], dz = z - road.z[i]; nr.i = i; nr.f = 0; nr.d = Math.hypot(dx, dz) * (-dx * road.tz[i] + dz * road.tx[i] < 0 ? -1 : 1); return nr;
    }
  }
  let b = i, bd = 1e12;
  for (let o = -span; o <= span; o++) { const j = w(i + o), dx = x - road.x[j], dz = z - road.z[j], d = dx * dx + dz * dz; if (d < bd) { bd = d; b = j; } }
  const dx = x - road.x[b], dz = z - road.z[b], al = (dx * road.tx[b] + dz * road.tz[b]) / road.ds;
  if (al < 0) { nr.i = w(b - 1); nr.f = clamp(1 + al); } else { nr.i = b; nr.f = clamp(al); }
  nr.d = -dx * road.tz[b] + dz * road.tx[b];
  return nr;
}
export const lerpR = (A, i, f) => A[i] + (A[w(i + 1)] - A[i]) * f;
export const atI = (i, d = 0) => { i = w(i); return { i, x: road.x[i] - road.tz[i] * d, z: road.z[i] + road.tx[i] * d, tx: road.tx[i], tz: road.tz[i] }; };
export const at = (frac, d = 0) => atI(Math.round(frac * N), d);

// ---------- bridges -----------------------------------------------------
export const BRIDGES = [
  { id: 'strait', name: 'Salmen silta', i: iu(5.62), half: 74, clear: 7.2, y: 0, deck: 5.7 },
  { id: 'rapids', name: 'Outakoski', i: iu(19.05), half: 21, clear: 4.6, y: 14, deck: 5.5 },
];
/** 0 = road on the ground, 1 = road on a bridge deck; the 16 m in between is the abutment slope */
export const bridge = (() => { const a = new Float32Array(N); for (const b of BRIDGES) for (let o = -b.half - 20; o <= b.half + 20; o++) a[w(b.i + o)] = 1 - smooth(b.half - 2, b.half + 14, Math.abs(o)); return a; })();

// ---------- water: signed distance to the shore (m, negative on the ice) and ice level --------------
const bump = (u, a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u));
const POLY = (() => { // strait and rapids are laid out from the bridges that cross them
  const [S, K] = BRIDGES, L = (b, m, o) => { const p = atI(b.i); return [p.x + p.tx * o - p.tz * m, p.z + p.tz * o + p.tx * m]; };   // m: + right of travel
  const riv = [[-4650, 5600, 60, 12], [-4300, 4600, 55, 12], [-4080, 3700, 52, 12], [-3850, 3050, 50, 12]]; // the river keeps to the left of the road through the valley
  for (let i = iu(14.35); i < iu(19.45); i += 24) { const off = 112 + 58 * noise(i / 520, 2.2) + 50 * bump(road.u[i], 15.9, 16.6, 17.8, 18.5), p = atI(i, -off); riv.push([p.x, p.z, 42 + 15 * noise(i / 330, 5.5), 12]); }
  riv.push([-3560, -2150, 48, 12], [-3720, -2900, 52, 12], [-3560, -3700, 50, 12], [-3800, -4600, 55, 12], [-3650, -5600, 60, 12]);
  return [
    { river: 1, p: riv },
    { y: () => 0, p: [[-1500, -260, 420], [-900, -120, 260], [-420, -30, 120], [-120, 0, 66], [0, 0, 62], [130, 6, 66], [380, 60, 130], [700, 40, 190], [980, 130, 120]].map(([m, o, h]) => [...L(S, m, o), h, 0]) },
    { rapids: 1, p: [[-210, -70, 26, 12], [-90, -14, 17, 12.6], [0, 0, 13.5, 14], [110, 12, 12, 15.6], [260, -36, 11, 18.4], [430, 30, 10, 22], [640, -10, 9, 27], [900, 60, 7, 35]].map(([m, o, h, y]) => [...L(K, m, o), h, y]) },
  ].map(P => { const g = (k, f, m) => f(...P.p.map(q => q[k])) + m; return { ...P, x0: g(0, Math.min, -800), x1: g(0, Math.max, 800), z0: g(1, Math.min, -800), z1: g(1, Math.max, 800) }; });
})();
export const LAKES = [ // names for the map
  { x: 4050, z: 900, rx: 1750, rz: 2750, y: 0, name: 'Muddusjärvi' }, { x: 700, z: 1500, rx: 420, rz: 270, y: 34, name: 'Kuivajärvi' }, { x: 2690, z: -2790, rx: 270, rz: 200, y: 101, name: 'Tunturilampi' },
];
const shoreOff = i => { const u = road.u[i] > nCP - 2 ? road.u[i] - nCP : road.u[i]; return 24 + 46 * clamp(.5 + .75 * noise(i / 290, 7.7)) + 900 * smooth(5.4, 6.6, u) + 700 * (1 - smooth(-1.5, -.7, u)) + 26 * bump(u, -.7, -.4, .8, 1.1); };
const wOut = { sd: 1e4, y: 0, k: 0, ry: 1e4, sa: 1e4, ya: 0, sb: 1e4, yb: 0, rd: 1e4 };
function waterAt(x, z) {
  let sd = 1e4, y = 0, kind = 0; const r = nearRoad(x, z), i = r.i, d = r.d, u = road.u[i];
  { const l = LAKES[0], q = Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz), ell = (q - 1) * l.rx + 170 * noise(x / 420 + 5, z / 420) + 45 * noise(x / 120, z / 120 + 3), land = shoreOff(i) + d + 9 * noise(x / 46, z / 46) + 4 * noise(x / 15, z / 15); let s = Math.max(ell, land);
    if (s < -34) s = Math.max(s, Math.min(60, (noise(x / 260 + 3 + .5 * noise(x / 150, z / 150 + 9), z / 230 - 6) + .42 * noise(x / 71, z / 71) - .47) * 105)); sd = s; }                    // rocky islands
  for (let q = 1; q < 3; q++) { const l = LAKES[q], dx = (x - l.x) / l.rx, dz = (z - l.z) / l.rz, t = dx * dx + dz * dz; if (t > 14) continue; const s = (Math.sqrt(t) - 1) * l.rz + 60 * noise(x / 160, z / 160 + q * 3); if (s < sd) { sd = s; y = l.y; } }
  let ry = 1e4, rd = 1e4;
  let sb = 1e4, yb = 0;
  for (const P of POLY) { if (x < P.x0 || x > P.x1 || z < P.z0 || z > P.z1) continue; const p = P.p; for (let q = 0; q < p.length - 1; q++) { const a = p[q], b = p[q + 1], vx = b[0] - a[0], vz = b[1] - a[1], t = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)), dd = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); if (P.river) ry = Math.min(ry, dd); if (dd > 700) continue; const s = dd - mix(a[2], b[2], t) + (P.rapids ? 1.6 * noise(x / 9, z / 9) : 12 * noise(x / 70, z / 70 + 2)); if (P.rapids) { if (s < sb) { sb = s; yb = mix(a[3], b[3], t); } } else if (s < sd) { sd = s; y = mix(a[3], b[3], t); } if (P.rapids) rd = Math.min(rd, dd); } }
  wOut.sa = sd; wOut.ya = y; wOut.sb = sb; wOut.yb = yb; if (sb < sd) { sd = sb; y = yb; kind = 1; }
  wOut.sd = sd; wOut.y = y; wOut.k = kind; wOut.ry = ry; wOut.rd = rd; return wOut;
}

// ---------- land --------------------------------------------------------
const FELLS = [ // x, z, height, radius   (north is -z)
  [-1650, -3200, 104, 820], [-850, -3250, 120, 900], [50, -3450, 126, 850], [820, -3420, 98, 760], [-500, -4700, 330, 1300], [1600, -4900, 300, 1200], [-2300, -4500, 250, 1100],
  [3500, -3600, 210, 1100], [-4750, 1100, 250, 900], [-4650, -500, 290, 950], [-4500, 2500, 170, 850], [-2350, 700, 175, 640], [-2250, -250, 150, 600], [-2250, -1450, 46, 420], [-2350, -2350, 52, 520], [-4300, -2300, 260, 1100],
  [0, 200, 150, 1300], [1100, -900, 105, 800], [1950, -1500, 62, 330], [2700, -2250, 58, 380], [1450, -2350, 60, 480], [2050, -3050, 34, 420], [700, 4650, 150, 950], [-2300, 4500, 110, 900], [2900, 4500, 120, 850], [-900, 1900, 70, 800],
];
export const MIRE = { x: -2050, z: 3300, rx: 1120, rz: 620, y: 33 };
export const mireK = (x, z) => 1 - smooth(.62, 1.12, Math.hypot((x - MIRE.x) / MIRE.rx, (z - MIRE.z) / MIRE.rz) + .16 * noise(x / 260, z / 260));
export const strings = (x, z) => { const q = noise(x / 34 + .9 * noise(x / 120, z / 120), z / 150 + 3); return 1 - smooth(.0, .16, Math.abs(q)); };   // peat ridges of an aapa mire, across the slope
function land(x, z, W) { // before any water is poured in
  let h = 24 + 26 * fbm(x / 1050 + 3.1, z / 1050 - 1.7, 3) + 7 * noise(x / 210, z / 210 + 8);
  for (const [fx, fz, fh, fr] of FELLS) { const dx = x - fx, dz = z - fz, d2 = (dx * dx + dz * dz) / (fr * fr); if (d2 < 9) h += fh * Math.exp(-d2 * (1 + .35 * noise(x / 600 + fx, z / 600))); }
  if (W.ry < 760) h = mix(17.5 + 2.5 * noise(x / 130, z / 130), h, smooth(120, 700, W.ry));                                 // flat valley floor, steep sides
  if (W.rd < 460) h = mix(W.yb + 4 + 2 * noise(x / 60, z / 60), h, smooth(20, 460, W.rd));                                      // the stream's own small valley
  const m = mireK(x, z); if (m > 0) h = mix(h, MIRE.y + .8 * noise(x / 300, z / 300), m);
  return h;
}
// how far the land has to rise or sink for the road profile, on the coarse grid, fading out 1 km from the road
const LIFT = (() => {
  const D = new Float32Array(N), n = 10, m = Math.floor(N / n), y = new Float32Array(N); for (let q = 0; q <= m; q++) { const i = w(q * n); y[i] = land(road.x[i], road.z[i], waterAt(road.x[i], road.z[i])); } for (let i = 0; i < N; i++) { const a = Math.floor(i / n) * n; y[i] = mix(y[a], y[w(a + n)], (i - a) / n); }
  const Y = box(box(y, 200), 160); for (let i = 0; i < N; i++) { const u = road.u[i], k = Math.floor(u), t = u - k, q = j => PROFILE[((k + j) % nCP + nCP) % nCP]; D[i] = (1 - t) ** 3 / 6 * q(-1) + (3 * t ** 3 - 6 * t * t + 4) / 6 * q(0) + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6 * q(1) + t ** 3 / 6 * q(2) - Y[i]; }
  let F = new Float32Array(CN * CN); for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { const q = coarse[j * CN + i], d = Math.hypot((i + .5) * CC - HALF - road.x[q], (j + .5) * CC - HALF - road.z[q]); F[j * CN + i] = D[q] * (1 - smooth(120, 1050, d)); }
  for (let p = 0; p < 3; p++) { const G = F.slice(); for (let j = 1; j < CN - 1; j++) for (let i = 1; i < CN - 1; i++) { const o = j * CN + i; F[o] = (4 * G[o] + 2 * (G[o - 1] + G[o + 1] + G[o - CN] + G[o + CN]) + G[o - CN - 1] + G[o - CN + 1] + G[o + CN - 1] + G[o + CN + 1]) / 16; } }
  return F;
})();
/** smooth (cubic B-spline) lookup in a coarse 64 m field */
export function field(F, x, z) {
  const fx = (x + HALF) / CC - .5, fz = (z + HALF) / CC - .5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, c = q => q < 0 ? 0 : q > CN - 1 ? CN - 1 : q, B = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], X = B(u), Z = B(v);
  let s = 0; for (let q = 0; q < 4; q++) { const o = c(j + q - 1) * CN; s += Z[q] * (X[0] * F[o + c(i - 1)] + X[1] * F[o + c(i)] + X[2] * F[o + c(i + 1)] + X[3] * F[o + c(i + 2)]); } return s;
}
/** bilinear, for the vegetation */
export function fieldL(F, x, z) { const fx = clamp((x + HALF) / CC - .5, 0, CN - 1.001), fz = clamp((z + HALF) / CC - .5, 0, CN - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * CN + i; return (F[o] * (1 - u) + F[o + 1] * u) * (1 - v) + (F[o + CN] * (1 - u) + F[o + CN + 1] * u) * v; }
function baseH(x, z, W = waterAt(x, z)) {
  let h = land(x, z, W) + field(LIFT, x, z); const fall = (sd, y, far) => { if (sd < far) h = mix(h, Math.min(h, y + 5 + 9 * smooth(20, 400, sd) + 5 * noise(x / 90, z / 90 + 1)), 1 - smooth(60, far, sd)); };   // ground falls toward water
  fall(W.sa, W.ya, 480); fall(W.sb, W.yb, 170); const pour = (sd, y, r) => { if (sd < r + 1) h = mix(y, Math.max(h, y + 1.2), smooth(-1, r, sd)); }; pour(W.sa, W.ya, 26); if (W.sb < W.sa + 26) pour(W.sb, W.yb, 11);
  return h;
}

// height field, shore distance and ice level on a 10 m grid
const HN = NG + 1, H = new Float32Array(HN * HN), WD = new Float32Array(HN * HN), WY = new Float32Array(HN * HN), WK = new Uint8Array(HN * HN);
for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) { const x = i * NC - HALF, z = j * NC - HALF, W = waterAt(x, z), q = j * HN + i; WD[q] = clamp(W.sd, -400, 400); WY[q] = W.y; WK[q] = W.k * 255; H[q] = baseH(x, z, W); }
const lk = [9, null], lkL = { y: 0, k: 0 };
/** [e, {y ice level, k rapids}]: e < 1 on the ice, 1 at the shore, +1 for every 60 m inland. Shared result. */
export function lakeE(x, z) {
  const fx = (x + HALF) / NC, fz = (z + HALF) / NC; if (!(fx >= 0 && fz >= 0 && fx < HN - 1 && fz < HN - 1)) { const W = waterAt(x, z); lk[0] = 1 + W.sd / 60; lkL.y = W.y; lkL.k = 0; lk[1] = W.sd < 300 ? lkL : null; return lk; }
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * HN + i, b = A => (A[o] * (1 - u) + A[o + 1] * u) * (1 - v) + (A[o + HN] * (1 - u) + A[o + HN + 1] * u) * v, sd = b(WD);
  lk[0] = 1 + sd / 60; if (sd > 300) lk[1] = null; else { lkL.y = b(WY); lkL.k = b(WK) / 255; lk[1] = lkL; } return lk;
}
function gridH(x, z) { // Catmull-Rom so hills are smooth between the posts
  const fx = (x + HALF) / NC, fz = (z + HALF) / NC;
  if (fx < 1 || fz < 1 || fx > HN - 3 || fz > HN - 3) return baseH(x, z);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const c = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const r = q => { const o = (j + q) * HN + i; return c(H[o - 1], H[o], H[o + 1], H[o + 2], u); };
  return c(r(-1), r(0), r(1), r(2), v);
}

// ---------- road profile ------------------------------------------------
{
  const y = new Float32Array(N), lift = Y => { for (const b of BRIDGES) for (let o = -400; o <= 400; o++) { const i = w(b.i + o); Y[i] = Math.max(Y[i], b.y + b.clear - Math.max(0, Math.abs(o) - b.half) * .042); } };
  const dry = Y => { for (let i = 0; i < N; i++) { const [e, l] = lakeE(road.x[i], road.z[i]); if (l && !bridge[i]) Y[i] = Math.max(Y[i], mix(l.y + 2.1, Y[i], smooth(1.4, 3, e))); } };
  for (let i = 0; i < N; i++) y[i] = gridH(road.x[i], road.z[i]) + .9;
  let Y = box(box(box(y, 150), 120), 90); dry(Y); lift(Y);
  for (let p = 0; p < 3; p++) { // no steeper than a real fell road
    const g = .068 * road.ds, A = Y.slice(), B = Y.slice(); for (let q = 0; q < 2; q++) for (let i = 0; i < N; i++) A[i] = clamp(A[i], A[w(i - 1)] - g, A[w(i - 1)] + g); for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) B[i] = clamp(B[i], B[w(i + 1)] - g, B[w(i + 1)] + g);
    for (let i = 0; i < N; i++) Y[i] = (A[i] + B[i]) / 2; dry(Y); lift(Y); Y = box(box(Y, 50), 40);
  }
  for (let i = 0; i < N; i++) Y[i] += (2.1 * bump(road.u[i], 31.3, 31.9, 33.6, 34.1) + 1.5 * bump(road.u[i], 6.9, 7.4, 9.9, 10.2)) * noise(i / 135, 8.8) * (1 - bridge[i]); Y = box(Y, 14);   // rolling ground
  road.y = Y; let B = new Float32Array(N); for (let i = 0; i < N; i++) B[i] = clamp(-road.k[i] * 7, -.045, .045) * (1 - bridge[i] * .6); road.bank = box(box(B, 12), 10); road.k = box(road.k, 6);
}

// ---------- parking areas, side roads and driveways (road coordinates) ---------------
const C0 = iu(10.8), V0 = iu(17.0), F0 = iu(26.35), G0 = iu(30.35);
export const SPOT = { cafe: C0, church: V0, view: F0, lodge: G0 };
export const PADS = [
  { id: 'cafe', a: C0 - 52, b: C0 + 52, side: 1, d1: 33, open: [[C0 - 49, C0 - 33], [C0 + 33, C0 + 49]] },
  { id: 'shop', a: V0 - 27, b: V0 + 25, side: 1, d1: 33, open: [[V0 - 24, V0 - 10], [V0 + 9, V0 + 22]] },
  { id: 'view', a: F0 - 24, b: F0 + 24, side: -1, d1: 19, open: [[F0 - 22, F0 + 22]] },
  { id: 'lodge', a: G0 - 30, b: G0 + 26, side: -1, d1: 38, open: [[G0 - 27, G0 - 12]] },
  { id: 'lane', a: C0 + 96, b: C0 + 103, side: -1, d1: 190, open: [[C0 + 94, C0 + 105]] }, { id: 'lane', a: V0 + 214, b: V0 + 220, side: -1, d1: 44, open: [[V0 + 213, V0 + 221]] },
  { id: 'lane', a: V0 - 168, b: V0 - 162, side: 1, d1: 150, open: [[V0 - 169, V0 - 161]] }, { id: 'lane', a: iu(28.2), b: iu(28.2) + 6, side: 1, d1: 120, open: [[iu(28.2) - 1, iu(28.2) + 7]] },
];

// ---------- buildings: road index, side (+ right of travel), kind, turn, colour -------------------
const O = 0xb08a45, W_ = 0xb9b7ad, S_ = 0x8796a3, E_ = 0x7f8b78, B_ = 0x6e1c14, T_ = 0x9a7a5a;   // ochre, white, blue-grey, sage, red, tan
const shoreV = m => w(m);
export const HOUSES = [
  // Rantakylä: red cottages by the road, saunas and boat sheds at the shore
  ...[[-255, 34, 'red', .1], [-205, -30, 'sauna', .1], [-168, 28, 'log', -.12], [-120, 31, 'red', .06], [-112, 62, 'red', -.3], [-78, -31, 'shed', .05], [-58, 30, 'house', .04, W_], [-18, 27, 'red', -.08], [-6, 58, 'log', .3], [22, -33, 'sauna', -.1], [30, 33, 'log', .1], [66, -29, 'shed', -.06], [78, 28, 'house', -.05, O], [92, 60, 'red', .25],
    [128, 31, 'red', .05], [150, -32, 'sauna', .12], [178, 29, 'log', -.1], [186, 63, 'red', -.35], [228, 32, 'red', .12], [246, -30, 'shed', 0], [286, 34, 'log', -.05], [345, 46, 'red', .3]].map(([m, d, kind, yaw, col]) => ({ i: shoreV(m), d, kind, yaw, col })),
  // along the lake
  ...[[1010, 42, 'red', .2], [1420, -21, 'log', .15], [1436, -20, 'sauna', -.1], [2230, 38, 'log', -.2], [2600, 48, 'red', .3], [3130, 36, 'log', .15], [3160, 58, 'sauna', .4]].map(([i, d, kind, yaw]) => ({ i, d, kind, yaw })),
  // pine heath
  ...[[4820, 40, 'log', .2], [5640, -44, 'red', -.3], [5668, -66, 'sauna', .2], [6480, 46, 'log', -.15]].map(([i, d, kind, yaw]) => ({ i, d, kind, yaw })),
  // crossroads
  { i: C0 + 14, d: 43, kind: 'cafe', yaw: 0 }, { i: C0 - 150, d: -40, kind: 'house', yaw: .1, col: E_ }, { i: C0 + 168, d: 36, kind: 'house', yaw: -.1, col: O }, { i: C0 + 186, d: 62, kind: 'barn', yaw: .4 }, { i: C0 + 145, d: -118, kind: 'red', yaw: .3 },
  // mire: one hut far out on a forest island
  { i: iu(12.9), d: 128, kind: 'hut', yaw: .4 },
  // river farms
  ...[[iu(14.9), 42, 'house', .1, O], [iu(14.9) + 34, 58, 'barn', -.5], [iu(14.9) - 42, 66, 'barn', .2], [iu(15.55), -40, 'house', -.1, W_], [iu(15.55) + 40, -46, 'barn', .3], [iu(15.55) - 30, 52, 'barn', .1], [iu(15.9), 46, 'red', .15]].map(([i, d, kind, yaw, col]) => ({ i, d, kind, yaw, col })),
  // Outajoki, the church village
  ...[[-330, 34, 'house', .06, S_], [-290, -36, 'house', -.08, O], [-246, 31, 'house', .1, W_], [-214, -34, 'house', .04, E_], [-205, 62, 'barn', .3], [-140, 32, 'house', -.06, O], [-128, -37, 'house', .1, T_], [-92, 34, 'house', .05, E_], [-72, -33, 'house', -.05, S_], [-60, 66, 'red', .2], [0, 46, 'shop', 0], [-10, -36, 'house', .06, W_], [46, -34, 'house', -.1, O], [72, 34, 'house', .08, B_], [98, 60, 'house', -.3, W_],
    [116, 32, 'house', -.04, S_], [160, 35, 'house', .1, O], [168, -40, 'church', .0], [228, 34, 'house', -.08, W_], [262, -36, 'house', .05, B_], [276, 33, 'house', .1, T_], [318, -38, 'house', .1, E_], [330, 36, 'house', -.05, O], [396, 40, 'barn', .2]].map(([m, d, kind, yaw, col]) => ({ i: w(V0 + m), d, kind, yaw, col })),
  // birch slopes and fell
  { i: iu(20.75), d: 52, kind: 'log', yaw: -.3 }, { i: iu(25.3), d: -96, kind: 'hut', yaw: .5 }, { i: iu(28.2) - 13, d: 35, kind: 'hut', yaw: -.3 },
  // spruce hills
  { i: iu(32.3), d: 44, kind: 'log', yaw: .2 }, { i: iu(33.1), d: -40, kind: 'red', yaw: -.2 }, { i: iu(33.1) + 24, d: -62, kind: 'sauna', yaw: .2 },
  { i: G0 + 2, d: -52, kind: 'lodge', yaw: 0 },
].map(p => ({ ...p, ...atI(p.i, p.d) }));
const REACH = { red: 5, log: 5, house: 5, cafe: 0, shop: 0, church: 0, lodge: 0 };
for (const h of HOUSES) if (REACH[h.kind] && Math.abs(h.d) < 60) { const s = Math.sign(h.d), a = h.i + 4; if (a > 8 && a < N - 8 && !PADS.some(p => p.side === s && p.a < a + 14 && p.b > a - 8)) PADS.push({ id: 'drive', a, b: a + 3, side: s, d1: Math.abs(h.d) - 3, open: [[a - .5, a + 3.5]], narrow: 1 }); }
const padOf = [new Int16Array(N).fill(-1), new Int16Array(N).fill(-1)];
PADS.forEach((p, k) => { p.m = p.narrow ? 2.5 : p.id === 'lane' ? 4 : 7; for (let i = Math.floor(p.a - p.m - 1); i <= p.b + p.m + 1; i++) padOf[p.side > 0 ? 1 : 0][w(i)] = k; });
/** 1 on a ploughed area beside the road; pad.o is the distance beyond its edge */
export const pad = { k: 0, o: 99, p: null };
export function padAt(i, d) { const q = padOf[d > 0 ? 1 : 0][i]; if (q < 0) { pad.k = 0; pad.o = 99; pad.p = null; return 0; } const p = PADS[q], o = Math.max(p.a - i, i - p.b, Math.abs(d) - p.d1, 0); pad.p = p; pad.o = o; return pad.k = 1 - smooth(0, p.m, o); }
export const openAt = (i, side) => { const q = padOf[side > 0 ? 1 : 0][i]; if (q < 0) return 0; let k = 0; for (const [a, b] of PADS[q].open) k = Math.max(k, 1 - smooth(0, 2.2, Math.max(a - i, i - b, 0))); return k; };
/** keeps the car on the road, on a bridge, or inside a parking area */
export function roam(i, d, from) {
  const a = Math.abs(d), s = d < 0 ? -1 : 1, lim = mix(5.2, 4.25, bridge[i]), q = padOf[s > 0 ? 1 : 0][i]; if (a <= lim) return d;
  if (q >= 0 && PADS[q].id !== 'drive') { const p = PADS[q], inI = i > p.a + 1 && i < p.b - 1, gap = p.open.some(([x, y]) => i > x + 1 && i < y - 1); if (gap && inI) return s * Math.min(a, p.d1 - 3); if (Math.abs(from) > 8.4 && s === Math.sign(from) && i > p.a - 4 && i < p.b + 4) return s * clamp(a, 9.6, p.d1 - 3); }
  return s * lim;
}
/** 1 where the car stands inside a parking area's length */
export const padHere = (i, d) => { const q = padOf[d > 0 ? 1 : 0][i]; return q >= 0 && PADS[q].id !== 'drive' && Math.abs(d) > 7 ? PADS[q] : null; };

export const CUT = 18; // half width of the road corridor mesh
export function terrainH(x, z) {
  let h = gridH(x, z);
  const [e, l] = lakeE(x, z), dry = smooth(1.0, 1.12, e), ly = l ? l.y : 0; if (l && e < 1.06) h = mix(ly, h, smooth(1.0, 1.06, e));
  const r = nearRoad(x, z), i = r.i, d = r.d, a = Math.abs(d);
  if (dry > 0) { const open = clamp(along.wind[i]), m = mireK(x, z); h += dry * ((.30 * noise(x / 13, z / 13) + .16 * noise(x / 5.1 + 7, z / 5.1)) * (1 - .6 * m) + open * .5 * noise(x / 46 + .4 * noise(x / 19, z / 19), z / 15) + m * .34 * strings(x, z)); }
  if (a < 200) {
    const b = bridge[i], k = padAt(i, d), o = pad.o, p = pad.p, ry = lerpR(road.y, i, r.f);
    let g = mix(ry - .35 + dry * .22 * noise(x / 9, z / 9), ry - .10, k); const f = (1 - (a > 110 ? 1 : smooth(13, mix(40, 84, smooth(1.15, 1.6, e)), a))) * (1 - b);
    h = mix(h, g, Math.max(f, k)); if (p && !p.narrow && a > 11 && o > 0) h += .75 * smooth(0, 2.5, o) * (1 - smooth(3.5, 7.5, o));                             // ploughed heaps around the yard
  }
  return h;
}
/** ploughed cross-section, relative to the road centreline height */
export function bankHeight(i, side) { const s = i * road.ds; return (.62 + .34 * noise(s * .021, side * 9.1) + .16 * noise(s * .11, side * 4.7) + .07 * noise(s * .55, side * 2.2)) * (1 - .45 * bridge[i]) * (1 + .35 * clamp(along.wind[i])); }
export function corridorH(i, d, x, z) {
  const a = Math.abs(d), side = d < 0 ? -1 : 1, br = bridge[i]; if (br > .5 && a > 5.75) return terrainH(x, z);
  const bh = bankHeight(i, side), keep = 1 - openAt(i, side), k = a > 3.8 ? padAt(i, d) : 0;
  let y = -.018 * Math.min(a, 4.2) + road.bank[i] * clamp(d, -5, 5) * (1 - smooth(5, 9, a));
  if (a > 3.8) {
    const wob = .22 * noise(i * .09, side * 3.3);
    y += keep * (.05 * smooth(3.8, 4.25, a) + bh * smooth(4.2 + wob, 5.25 + wob, a) * (1 - .24 * smooth(5.4, 6.6, a)));
    y -= keep * (bh * .76 + .32 * (1 - k)) * smooth(6.4, 9.6, a) * (1 - br);
  }
  y += road.y[i]; if (br > 0 && a > 5.6) return mix(y, terrainH(x, z), Math.max(smooth(.02, .5, br) * smooth(5.6, 7, a), smooth(8.5, CUT, a)));
  return a > 8.5 ? mix(y, terrainH(x, z), smooth(8.5, CUT, a)) : y;
}

// ---------- vegetation ---------------------------------------------------
const spread = A => { let F = new Float32Array(CN * CN); for (let q = 0; q < F.length; q++) F[q] = A[coarse[q]]; for (let p = 0; p < 3; p++) { const G = F.slice(); for (let j = 1; j < CN - 1; j++) for (let i = 1; i < CN - 1; i++) { const o = j * CN + i; F[o] = (4 * G[o] + 2 * (G[o - 1] + G[o + 1] + G[o - CN] + G[o + CN]) + G[o - CN - 1] + G[o - CN + 1] + G[o + CN - 1] + G[o + CN + 1]) / 16; } } return F; };
export const BIO = Object.fromEntries(['pine', 'spruce', 'birch', 'dens', 'size', 'rock', 'tykky', 'wind'].map(k => [k, spread(along[k])]));
// clearings, stamped on the 10 m grid
const CLR = new Float32Array(NG * NG).fill(1);
export function clear(x, z, r0, r1) { for (let j = Math.floor((z - r1 + HALF) / NC); j <= (z + r1 + HALF) / NC; j++) for (let i = Math.floor((x - r1 + HALF) / NC); i <= (x + r1 + HALF) / NC; i++) { const q = j * NG + i; CLR[q] = Math.min(CLR[q], smooth(r0, r1, Math.hypot((i + .5) * NC - HALF - x, (j + .5) * NC - HALF - z))); } }
for (const h of HOUSES) { const [a, b] = { cafe: [30, 60], shop: [26, 50], church: [24, 48], lodge: [30, 60], barn: [30, 75], house: [14, 34], hut: [8, 20] }[h.kind] || [11, 28]; clear(h.x, h.z, a, b); }
/** the glass igloos: [x, z, bearing index, distance] */
export const IGLOOS = (() => { const R = rng(61), out = []; for (const [m, d, n] of [[48, 36, 5], [62, 66, 6], [70, 98, 6], [92, 130, 5]]) for (let k = 0; k < n; k++) { const i = SPOT.lodge + m + k * 30, p = atI(i, -(d + 5 * Math.sin(k * 2.1 + d))), x = p.x + (R() - .5) * 4, z = p.z + (R() - .5) * 4; if (lakeE(x, z)[0] >= 1.15) out.push({ x, z, p, yaw: -.5 + (R() - .5) * .7 }); } return out; })();
for (const g of IGLOOS) clear(g.x, g.z, 11, 20);
for (const p of PADS) if (!p.narrow) for (let i = p.a; i <= p.b; i += 8) for (let d = 10; d < p.d1; d += 9) { const q = atI(i, p.side * d); clear(q.x, q.z, p.id === 'lane' ? 5 : 12, p.id === 'lane' ? 14 : 24); }
export const LINES = [{ a: 4400, b: 7020, d: 16.5 }, { a: iu(14.5), b: V0 - 380, d: 17 }, { a: V0 + 430, b: iu(18.6), d: 17 }];   // power lines on wooden poles
for (const l of LINES) for (let i = l.a; i <= l.b; i += 7) { const q = atI(i, l.d); clear(q.x, q.z, 5, 12); }
export const TREELINE = 122, CONIFER = 92;   // birch and conifer limits above the lake
/** 0..1 forest density */
export function forest(x, z, h) {
  const [e] = lakeE(x, z); if (e < 1.03) return 0; const dens = fieldL(BIO.dens, x, z), m = mireK(x, z);
  let f = smooth(-.24, .06, fbm(x / 330 + 9, z / 330, 3) + .06 + .24 * dens) * Math.min(1, dens * 1.15);
  f = Math.max(f, .05 * dens); if (m > 0) f = mix(f, f * .25 + .30 * strings(x, z) * (noise(x / 90, z / 90) > -.1 ? 1 : .2), m);
  f *= 1 - .975 * smooth(TREELINE - 26, TREELINE + 12, h + 10 * noise(x / 140, z / 140)); f *= smooth(1.03, 1.12, e);
  if (e < 2.4 && e > 1) { const n = nearRoad(x, z); if (n.d < 0 && n.d > -95 && n.i < 4300) f *= .06 + .94 * smooth(.12, .42, noise(n.i / 88, 3.1)) * smooth(0, 1, (e - 1) * 4); }   // long views over the lake between stands of pine
  const gx = Math.floor((x + HALF) / NC), gz = Math.floor((z + HALF) / NC); if (gx >= 0 && gz >= 0 && gx < NG && gz < NG) f *= CLR[gz * NG + gx];
  return f;
}

// ---------- what the driver is told ----------------------------------------
const LIM = new Uint8Array(N); for (let i = 0; i < N; i++) LIM[i] = REGIONS[regionOf(i)].lim; for (let o = -390; o < 420; o++) LIM[w(V0 + o)] = 50; for (let o = -90; o < 90; o++) LIM[w(C0 + o)] = 60; for (let o = 400; o < 586; o++) LIM[o] = 60;
/** speed limit (km/h) */
export const limitAt = i => LIM[w(i)];
/** names worth announcing, in driving order: [road index, name, kind] */
export const STOPS = [[0, 'Rantakylä', 'village'], [BRIDGES[0].i, 'Salmen silta', 'bridge'], [C0, 'Kahvila Outa', 'charge'], [V0, 'Outajoki', 'village'], [BRIDGES[1].i, 'Outakoski', 'bridge'], [F0, 'Susitunturi', 'view'], [G0, 'Tunturilampi', 'igloo']];
export { HALF };
