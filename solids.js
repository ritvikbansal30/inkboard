// 3D solids for Inkboard: a cube/cuboid, cylinder, cone or sphere you can turn, unfold into its net, cut in half
// and resize. Drawn as clean line drawings: visible edges solid, hidden edges dashed, cut faces shaded.
// it.d3 = { yaw, pitch (degrees), mode: 'solid' | 'net' | 'cut', dims: {...}, labels: bool, k: page units per unit }
const PI = Math.PI, rad = d => d * PI / 180;

export const SOLID_KINDS = { cube: 1, cylinder: 1, sphere: 1, cone: 1 };
export const DIMS = {
  cube: [['l', 'Length'], ['b', 'Breadth'], ['h', 'Height']],
  cylinder: [['r', 'Radius'], ['h', 'Height']],
  cone: [['r', 'Radius'], ['h', 'Height']],
  sphere: [['r', 'Radius']],
};
export function defaultD3(kind) {
  const dims = { cube: { l: 1, b: 1, h: 1 }, cylinder: { r: 0.5, h: 1.4 }, cone: { r: 0.55, h: 1.4 }, sphere: { r: 0.7 } }[kind];
  return { yaw: -32, pitch: 22, mode: 'solid', dims: { ...dims }, labels: false, ...(kind === 'cube' ? { view: 'oblique' } : {}) };
}

// ---------- meshes (convex pieces). Each face: { v: [indices], g: smooth-group or null, cut: bool } ----------
function boxMesh(l, b, h, y0 = 0) {   // y up, base at y0, centred on x/z
  const x = l / 2, z = b / 2, V = [[-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z], [-x, y0 + h, -z], [x, y0 + h, -z], [x, y0 + h, z], [-x, y0 + h, z]];
  const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map(v => ({ v, g: null }));
  return { V, F };
}
function frustumMesh(r0, r1, y0, y1, n = 72) {   // radius r0 at y0, r1 at y1 (r1 = 0: a cone tip)
  const V = [], F = [];
  for (let i = 0; i < n; i++) { const a = 2 * PI * i / n; V.push([r0 * Math.cos(a), y0, r0 * Math.sin(a)]); }
  if (r1 > 1e-6) for (let i = 0; i < n; i++) { const a = 2 * PI * i / n; V.push([r1 * Math.cos(a), y1, r1 * Math.sin(a)]); }
  else V.push([0, y1, 0]);
  const tip = r1 <= 1e-6;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push({ v: tip ? [i, n, j] : [i, n + i, n + j, j], g: 'side' }); }
  F.push({ v: [...Array(n).keys()], g: null });                                   // bottom cap
  if (!tip) F.push({ v: [...Array(n).keys()].map(i => n + n - 1 - i), g: null });  // top cap
  return { V, F };
}
function sphereMesh(r, y0, y1, nu = 64, nv = 32) {   // the part of a sphere (centre at origin) between heights y0..y1, capped flat
  const V = [], F = [], rings = [];
  const t0 = Math.acos(Math.max(-1, Math.min(1, y1 / r))), t1 = Math.acos(Math.max(-1, Math.min(1, y0 / r)));   // polar angles
  const steps = Math.max(2, Math.round(nv * (t1 - t0) / PI));
  for (let s = 0; s <= steps; s++) {
    const t = t0 + (t1 - t0) * s / steps, y = r * Math.cos(t), rr = r * Math.sin(t), ring = [];
    if (rr < 1e-6) { ring.push(V.length); V.push([0, y, 0]); }
    else for (let i = 0; i < nu; i++) { const a = 2 * PI * i / nu; ring.push(V.length); V.push([rr * Math.cos(a), y, rr * Math.sin(a)]); }
    rings.push(ring);
  }
  for (let s = 0; s < steps; s++) {
    const A = rings[s], B = rings[s + 1];
    for (let i = 0; i < nu; i++) {
      const j = (i + 1) % nu;
      if (A.length === 1) F.push({ v: [A[0], B[j], B[i]].reverse(), g: 'sph' });
      else if (B.length === 1) F.push({ v: [A[i], B[0], A[j]].reverse(), g: 'sph' });
      else F.push({ v: [A[i], B[i], B[j], A[j]].reverse(), g: 'sph' });
    }
  }
  const top = rings[0], bot = rings[rings.length - 1];
  if (top.length > 1) F.push({ v: [...top].reverse().reverse(), g: null, cap: 1 });
  if (bot.length > 1) F.push({ v: [...bot].reverse(), g: null, cap: 1 });
  return { V, F };
}
// make every face's winding point outward (convex piece: away from the centroid)
function orient(m) {
  const c = m.V.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(x => x / m.V.length);
  for (const f of m.F) {
    const n = normal(m.V, f.v), p = m.V[f.v[0]];
    if ((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2] < 0) f.v.reverse();
  }
  return m;
}
function normal(V, ids) {   // Newell's method
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < ids.length; i++) { const a = V[ids[i]], b = V[ids[(i + 1) % ids.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const L = Math.hypot(x, y, z) || 1; return [x / L, y / L, z / L];
}

// the solid as convex pieces, for the current mode. 'cut' = cut across the middle, top half lifted off.
function pieces(kind, D, mode) {
  const lift = mode === 'cut' ? 0.35 * Math.max(...Object.values(D)) : 0;
  const mark = (m, cutY) => { for (const f of m.F) if (f.g === null && Math.abs(m.V[f.v[0]][1] - cutY) < 1e-9 && f.v.every(i => Math.abs(m.V[i][1] - cutY) < 1e-9)) f.cut = 1; return m; };
  const shift = (m, dy) => { m.V = m.V.map(([x, y, z]) => [x, y + dy, z]); return m; };
  if (kind === 'cube') {
    const { l, b, h } = D;
    if (mode !== 'cut') return [orient(boxMesh(l, b, h, -h / 2))];
    return [orient(mark(boxMesh(l, b, h / 2, -h / 2), 0)), orient(shift(mark(boxMesh(l, b, h / 2, 0), 0), lift))];
  }
  if (kind === 'cylinder') {
    const { r, h } = D;
    if (mode !== 'cut') return [orient(frustumMesh(r, r, -h / 2, h / 2))];
    return [orient(mark(frustumMesh(r, r, -h / 2, 0), 0)), orient(shift(mark(frustumMesh(r, r, 0, h / 2), 0), lift))];
  }
  if (kind === 'cone') {
    const { r, h } = D;
    if (mode !== 'cut') return [orient(frustumMesh(r, 0, -h / 2, h / 2))];
    return [orient(mark(frustumMesh(r, r / 2, -h / 2, 0), 0)), orient(shift(mark(frustumMesh(r / 2, 0, 0, h / 2), 0), lift))];
  }
  const { r } = D;   // sphere
  if (mode !== 'cut') return [orient(sphereMesh(r, -r, r))];
  return [orient(mark(sphereMesh(r, -r, 0), 0)), orient(shift(mark(sphereMesh(r, 0, r), 0), lift))];
}

export const isOblique = (kind, d3) => d3.view === 'oblique' || (!d3.view && kind === 'cube' && d3.yaw === -32 && d3.pitch === 22);
const rotator = (yaw, pitch) => {
  const a = rad(yaw), b = rad(pitch), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return ([x, y, z]) => { const x1 = x * ca + z * sa, z1 = -x * sa + z * ca; return [x1, y * cb - z1 * sb, y * sb + z1 * cb]; };   // camera looks along -z; screen y = -y
};

// ---------- line drawing of the solid: { vis: [[x,y,x,y]...], hid: [...], cut: [[poly]...], labels: [[x,y,text]] } in model units, y down
function solidLines(kind, d3) {
  const D = d3.dims, out = { vis: [], hid: [], cut: [], labels: [] };
  // textbook view (cubes start like this): front face square and upright, depth going back up-right at 45°, half length.
  // Turning the shape switches to a free 3D view.
  const obl = isOblique(kind, d3), a = 0.5 * Math.SQRT1_2;
  const R = obl ? (([x, y, z]) => [x - a * z, y - a * z, a * x + a * y + z]) : rotator(d3.yaw, d3.pitch);   // 3rd value: depth toward the viewer
  const P = p => { const q = R(p); return [q[0], -q[1]]; };
  for (const m of pieces(kind, D, d3.mode)) {
    const Vr = m.V.map(R), front = obl ? m.F.map(f => { const n = normal(m.V, f.v); return a * n[0] + a * n[1] + n[2] > 1e-9; }) : m.F.map(f => normal(Vr, f.v)[2] > 1e-9), edges = new Map();
    m.F.forEach((f, fi) => f.v.forEach((a, i) => { const b = f.v[(i + 1) % f.v.length], k = a < b ? a + ',' + b : b + ',' + a; (edges.get(k) || edges.set(k, []).get(k)).push(fi); }));
    for (const [k, fs] of edges) {
      const [a, b] = k.split(',').map(Number), [f1, f2] = fs; if (f2 == null) continue;
      const crease = m.F[f1].g === null || m.F[f2].g === null || m.F[f1].g !== m.F[f2].g;
      const A = P(m.V[a]), B = P(m.V[b]), seg = [A[0], A[1], B[0], B[1]];
      if (front[f1] !== front[f2]) out.vis.push(seg);
      else if (front[f1]) { if (crease) out.vis.push(seg); }
      else if (crease) out.hid.push(seg);
    }
    m.F.forEach((f, fi) => { if (f.cut && front[fi]) out.cut.push(f.v.map(i => P(m.V[i]))); });
  }
  if (kind === 'sphere' && d3.mode === 'solid') {   // the equator, so it reads as a ball and shows how it is turned
    const n = 96; for (let i = 0; i < n; i++) { const a0 = 2 * PI * i / n, a1 = 2 * PI * (i + 1) / n, p0 = [D.r * Math.cos(a0), 0, D.r * Math.sin(a0)], p1 = [D.r * Math.cos(a1), 0, D.r * Math.sin(a1)];
      const mid = R([(p0[0] + p1[0]) / 2, 0, (p0[2] + p1[2]) / 2]), A = P(p0), B = P(p1); (mid[2] >= 0 ? out.vis : out.hid).push([A[0], A[1], B[0], B[1]]); }
  }
  if (d3.labels && d3.mode !== 'cut') {
    const at = (p, s) => { const [x, y] = P(p); out.labels.push([x, y, s]); };
    if (kind === 'cube') { const { l, b, h } = D; at([0, -h / 2, b / 2 + 0.12], 'l'); at([l / 2 + 0.12, -h / 2, 0], 'b'); at([l / 2 + 0.12, 0, b / 2], 'h'); }
    else if (kind === 'sphere') { const [x, y] = P([0, 0, 0]), [x2, y2] = P([D.r, 0, 0]); out.vis.push([x, y, x2, y2]); out.labels.push([(x + x2) / 2, (y + y2) / 2 - 0.08, 'r']); }
    else { const { r, h } = D, [x, y] = P([0, -h / 2, 0]), [x2, y2] = P([r, -h / 2, 0]); out.hid.push([x, y, x2, y2]); out.labels.push([(x + x2) / 2, (y + y2) / 2 + 0.1, 'r']);
      const [hx, hy] = P([0, h / 2, 0]); out.hid.push([x, y, hx, hy]); out.labels.push([(x + hx) / 2 - 0.1, (y + hy) / 2, 'h']);
      if (kind === 'cone') { const [ex, ey] = P([-r, -h / 2, 0]); out.labels.push([(hx + ex) / 2 - 0.1, (hy + ey) / 2, 'l']); } }
  }
  return out;
}

// ---------- the flat net ----------
function netLines(kind, d3) {
  const D = d3.dims, out = { vis: [], hid: [], cut: [], labels: [], circles: [] };
  const rect = (x, y, w, h) => { out.vis.push([x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]); };
  const fold = (x1, y1, x2, y2) => out.hid.push([x1, y1, x2, y2]);
  const L = d3.labels;
  if (kind === 'cube') {   // cross: four side faces in a row, top and bottom on the second one
    const { l, b, h } = D, xs = [0, l, l + b, 2 * l + b, 2 * l + 2 * b];
    out.vis.push([0, b, xs[4], b], [0, b + h, xs[4], b + h], [0, b, 0, b + h], [xs[4], b, xs[4], b + h]);
    for (const x of xs.slice(1, 4)) fold(x, b, x, b + h);
    out.vis.push([l, 0, 2 * l, 0], [l, 0, l, b], [2 * l, 0, 2 * l, b]); fold(l, b, 2 * l, b);
    out.vis.push([l, 2 * b + h, 2 * l, 2 * b + h], [l, b + h, l, 2 * b + h], [2 * l, b + h, 2 * l, 2 * b + h]); fold(l, b + h, 2 * l, b + h);
    // the folds drawn solid above were along the row edges; redraw them as fold lines
    out.vis = out.vis.filter(s => !(s[1] === b && s[3] === b && s[0] === 0) && !(s[1] === b + h && s[3] === b + h && s[0] === 0));
    out.vis.push([0, b, l, b], [2 * l, b, xs[4], b], [0, b + h, l, b + h], [2 * l, b + h, xs[4], b + h]);
    if (L) out.labels.push([l * 1.5, b + h / 2, 'l × h'], [l * 1.5, b / 2, 'top'], [l * 1.5, 1.5 * b + h, 'base']);
    return out;
  }
  if (kind === 'cylinder') {   // rectangle 2πr × h with the two circles
    const { r, h } = D, W = 2 * PI * r, cx = W / 2;
    rect(0, 2 * r, W, h);
    out.circles.push([cx, r, r], [cx, 3 * r + h, r]);
    if (L) out.labels.push([W / 2, 2 * r + h / 2, '2πr'], [W + 0.12, 2 * r + h / 2, 'h'], [cx + r / 2, r - 0.08, 'r']);
    return out;
  }
  if (kind === 'cone') {   // sector of radius l, angle 360·r/l, plus the base circle
    const { r, h } = D, l = Math.hypot(r, h), th = 2 * PI * r / l, a0 = -PI / 2 - th / 2, n = 90, pts = [];
    for (let i = 0; i <= n; i++) { const a = a0 + th * i / n; pts.push([l * Math.cos(a), l + l * Math.sin(a)]); }
    for (let i = 0; i < n; i++) out.vis.push([...pts[i], ...pts[i + 1]]);
    out.vis.push([0, l, ...pts[0]], [0, l, ...pts[n]]);
    const by = l + r + l * Math.cos(th / 2) * 0 + 0.02 + r;   // base circle just below the apex point of the sector... placed under the arc
    out.circles.push([0, Math.max(...pts.map(p => p[1])) + r + 0.06, r]);
    if (L) out.labels.push([l * 0.35, l * 0.55, 'l'], [0, Math.max(...pts.map(p => p[1])) + r + 0.06, 'r']);
    void by; return out;
  }
  // a sphere has no flat net: show it as eight "orange peel" gores, which is how globes are made flat
  const { r } = D, g = 8, w = 2 * PI * r / g, H = PI * r;
  for (let k = 0; k < g; k++) {
    const cx = k * w + w / 2, n = 30, pts = [];
    for (let i = 0; i <= n; i++) { const t = -PI / 2 + PI * i / n, hw = (w / 2) * Math.cos(t); pts.push([cx + hw, H / 2 + t * r], [cx - hw, H / 2 + t * r]); }
    for (let i = 0; i < n; i++) { out.vis.push([...pts[2 * i], ...pts[2 * i + 2]], [...pts[2 * i + 1], ...pts[2 * i + 3]]); }
  }
  if (L) out.labels.push([g * w / 2, H + 0.15, 'gores of a sphere (r)']);
  return out;
}

// everything in model units with y down, plus its box
export function solidDrawing(kind, d3) {
  const L = d3.mode === 'net' ? netLines(kind, d3) : solidLines(kind, d3);
  L.circles = L.circles || [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const s of [...L.vis, ...L.hid]) { ext(s[0], s[1]); ext(s[2], s[3]); }
  for (const p of L.cut) for (const [x, y] of p) ext(x, y);
  for (const [x, y, r] of L.circles) { ext(x - r, y - r); ext(x + r, y + r); }
  const pad = 0.04 * Math.max(x1 - x0, y1 - y0, 0.1);
  return { ...L, box: { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad } };
}

// join little segments that meet end to end into long lines (so dashes run along a curve instead of restarting on every bit)
function chains(segs) {
  const key = (x, y) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5), ends = new Map(), used = new Array(segs.length).fill(false), out = [];
  segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) (ends.get(k) || ends.set(k, []).get(k)).push(i); });
  const next = (x, y) => (ends.get(key(x, y)) || []).find(i => !used[i]);
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue; used[i] = true; const s = segs[i], pts = [[s[0], s[1]], [s[2], s[3]]];
    for (let j; (j = next(...pts[pts.length - 1])) != null;) { used[j] = true; const t = segs[j], [lx, ly] = pts[pts.length - 1]; pts.push(key(t[0], t[1]) === key(lx, ly) ? [t[2], t[3]] : [t[0], t[1]]); }
    for (let j; (j = next(...pts[0])) != null;) { used[j] = true; const t = segs[j], [fx, fy] = pts[0]; pts.unshift(key(t[0], t[1]) === key(fx, fy) ? [t[2], t[3]] : [t[0], t[1]]); }
    out.push(pts);
  }
  return out;
}
// Inkboard drawing ops for a sym item that carries d3 (same format as physics.js symOps)
export function solidOps(it, builder) {
  const dr0 = solidDrawing(it.kind, it.d3), U = 100;   // work in hundredths so line widths match the other shapes
  const m = s => s.map(v => v * U), dr = { vis: dr0.vis.map(m), hid: dr0.hid.map(m), cut: dr0.cut.map(p => p.map(m)), circles: dr0.circles.map(m), labels: dr0.labels.map(([x, y, t]) => [x * U, y * U, t]),
    box: { x: dr0.box.x * U, y: dr0.box.y * U, w: dr0.box.w * U, h: dr0.box.h * U } };
  const b = dr.box, col = it.color || '#111111';
  const g = builder(it, { w: b.w, h: b.h });
  const X = x => x - b.x, Y = y => y - b.y;
  for (const p of dr.cut) { g.poly(p.map(([x, y]) => [X(x), Y(y)]), true); g.fill(it.nat === false ? col : '#f2a93b', 0.45); }
  for (const c of chains(dr.hid)) c.forEach(([x, y], i) => i ? g.L(X(x), Y(y)) : g.M(X(x), Y(y)));
  g.stroke(col, 0.6, { dash: 1 });
  for (const c of chains(dr.vis)) c.forEach(([x, y], i) => i ? g.L(X(x), Y(y)) : g.M(X(x), Y(y)));
  for (const [x, y, r] of dr.circles) g.circle(X(x), Y(y), r);
  g.stroke(col);
  const fs = Math.max(b.w, b.h) * 0.045;
  for (const [x, y, s] of dr.labels) g.text(X(x), Y(y), s, fs, col, { bold: true });
  return g.ops;
}
