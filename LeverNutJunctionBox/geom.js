// Parametric inline junction box for lever wire connectors (JSCAD geometry).
// Mirrors lever_junction_box_3wire.scad. Works in the browser (window.buildBox)
// and in Node (module.exports) for testing.
(function (root) {
  const DEFAULTS = {
    n: 3, connL: 40.1, connW: 8.53, connH: 14.41,
    // seat: 'snap' = connectors snapped together, held by rib slots + groove posts
    //       'pockets' = one pocket per connector with dividers and end stops
    seat: 'snap', stackClr: 0.4, ribPitch: 12.65, ribP: 0.97,
    slotW: 1.7, slotD: 1.2, postW: 1.25, postP: 0.9, postH: 5,
    cordD: 7.85, bite: 0.6,
    fitW: 0.23, fitL: 0.4, topClr: 0.7,
    wall: 3.0, floorT: 2.0, topT: 2.0, fanLen: 12, clampL: 14,
    screws: '6,8,10,12,16,20'
  };

  function plan(p) {
    const cordR = p.cordD / 2 + 0.025;
    const snap = p.seat !== 'pockets';
    const pocketL = p.connL + 2 * p.fitL;
    const pocketW = p.connW + p.ribP + 2 * p.fitW; // pockets: body + rib + clearance
    const divT = 1.6, stopT = 1.6, ribH = Math.min(6, p.connH * 0.45);
    const innerW = snap ? p.n * p.connW + p.stackClr : p.n * pocketW + (p.n - 1) * divT;
    const screwY = cordR + 7.5;
    const W = Math.max(innerW + 2 * p.wall, 2 * (screwY + 4.6));
    const cavityL = pocketL + (snap ? 0 : 2 * (stopT + 0.4)) + 2 * p.fanLen;
    const L = cavityL + 2 * p.clampL;
    const splitZ = Math.max(p.floorT + 4.5, cordR + 2.5);
    const innerTop = Math.max(p.floorT + p.connH + p.topClr, splitZ + 3);
    const H = Math.max(innerTop + p.topT, splitZ + cordR + 2.5);
    const toothR = Math.max(cordR - p.bite, 0.5);
    const screwX = cavityL / 2 + p.clampL / 2;
    // screw: tip flush with the bottom, head recessed in a counterbore
    const kit = String(p.screws).split(/[^0-9.]+/).map(Number).filter(v => v > 0).sort((a, b) => a - b);
    const minLs = splitZ + 2, maxLs = H - 3.0;
    const fits = kit.filter(v => v >= minLs && v <= maxLs);
    const screwLen = fits.length ? fits[fits.length - 1] : Math.floor(maxLs);
    const warnings = [];
    if (!fits.length) warnings.push(`No screw in your kit fits. Needs M3 × ${Math.ceil(minLs)}–${Math.floor(maxLs)} mm.`);
    if (screwY + 4 > W / 2) warnings.push('Screws are close to the outside edge.');
    if (L > 250 || W > 250) warnings.push('Longer than a 256 mm bed (P1S/X1/A1).');
    if (p.bite > 1.2) warnings.push('Grip bite over 1.2 mm may crush the jacket.');
    if (snap && p.slotD >= p.wall - 0.8) warnings.push('Rib slots are nearly as deep as the wall.');
    if (snap && p.ribPitch + p.slotW > p.connL) warnings.push('Rib spacing is wider than the connector.');
    return { ...p, snap, cordR, pocketL, pocketW, divT, stopT, ribH, innerW, screwY, W, cavityL, L,
             splitZ, innerTop, H, toothR, screwX, screwLen, warnings,
             lipT: 1.4, lipH: 2.5, lipClr: 0.2, cornerR: 3,
             screwR: 1.7, headR: 3.1, nutAF: 5.7, nutH: 3.2 };
  }

  function build(params, J, opts) {
    opts = opts || {};
    const seg = opts.segments || 40;
    const p = plan({ ...DEFAULTS, ...params });
    const { primitives: P, booleans: B, transforms: T, extrusions: E } = J;
    const box = (x0, y0, z0, x1, y1, z1) =>
      P.cuboid({ size: [x1 - x0, y1 - y0, z1 - z0], center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
    const cyl = (x, y, z0, z1, r, s) =>
      P.cylinder({ radius: r, height: z1 - z0, center: [x, y, (z0 + z1) / 2], segments: s || seg });
    const outline = (z0, z1) => T.translate([0, 0, z0], E.extrudeLinear({ height: z1 - z0 },
      P.roundedRectangle({ size: [p.L, p.W], roundRadius: p.cornerR, segments: 32 })));
    const cavity = (z0, z1) => box(-p.cavityL / 2, -p.innerW / 2, z0, p.cavityL / 2, p.innerW / 2, z1);
    const pocketY = i => -p.innerW / 2 + p.pocketW / 2 + i * (p.pocketW + p.divT);

    // cord channel: teeth every 3 mm, flared mouth
    const len = p.clampL + 2, r = p.cordR, t = p.toothR;
    const prof = [[0, 0], [r, 0], [r, 2]];
    let z = 2;
    while (z + 3 <= len - 3.5) { prof.push([t, z + 1], [r, z + 2], [r, z + 3]); z += 3; }
    prof.push([r, len - 2.5], [r + 1.5, len], [0, len]);
    const ch1 = T.translate([p.cavityL / 2 - 1, 0, p.splitZ],
      T.rotateY(Math.PI / 2, E.extrudeRotate({ segments: 48 }, P.polygon({ points: prof }))));
    const channels = B.union(ch1, T.mirrorX(ch1));

    const screwXY = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) screwXY.push([sx * p.screwX, sy * p.screwY]);
    const holes = screwXY.map(([x, y]) => cyl(x, y, -1, p.H + 1, p.screwR, 24));
    const nuts = screwXY.map(([x, y]) => T.translate([x, y, 0], T.rotateZ(Math.PI / 6,
      P.cylinder({ radius: p.nutAF / Math.sqrt(3), height: p.nutH + 1, center: [0, 0, (p.nutH - 1) / 2], segments: 6 }))));
    const heads = screwXY.map(([x, y]) => cyl(x, y, p.screwLen, p.H + 1, p.headR, 32));

    // ---- base
    const lips = [1, -1].map(s => box(-p.cavityL / 2, s > 0 ? p.innerW / 2 : -p.innerW / 2 - p.lipT, p.splitZ - 0.01,
      p.cavityL / 2, s > 0 ? p.innerW / 2 + p.lipT : -p.innerW / 2, p.splitZ + p.lipH));
    const ribs = [], slots = [];
    if (p.snap) {
      // ribs on the -Y face of the stack drop into slots; posts on +Y ride in the grooves
      for (const sx of [-1, 1]) {
        const x = sx * p.ribPitch / 2;
        slots.push(box(x - p.slotW / 2, -p.innerW / 2 - p.slotD, p.floorT, x + p.slotW / 2, -p.innerW / 2 + 0.01, p.H - p.topT));
        ribs.push(box(x - p.postW / 2, p.innerW / 2 - p.postP, p.floorT - 0.01, x + p.postW / 2, p.innerW / 2 + 0.01, p.floorT + p.postH));
      }
    } else for (let i = 1; i < p.n; i++) {
      const y0 = -p.innerW / 2 + i * p.pocketW + (i - 1) * p.divT;
      ribs.push(box(-p.pocketL / 2, y0, p.floorT - 0.01, p.pocketL / 2, y0 + p.divT, p.floorT + p.ribH));
    }
    const gap = 5, segW = (p.pocketW - gap) / 2;
    if (!p.snap) for (let i = 0; i < p.n; i++) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x0 = sx > 0 ? p.pocketL / 2 : -p.pocketL / 2 - p.stopT;
      const y0 = pocketY(i) + (sy > 0 ? gap / 2 : -p.pocketW / 2);
      ribs.push(box(x0, y0, p.floorT - 0.01, x0 + p.stopT, y0 + segW, p.floorT + p.ribH));
    }
    let base = B.subtract(B.union(outline(0, p.splitZ), ...lips), cavity(p.floorT, p.H + 5), channels, ...holes, ...nuts, ...slots);
    base = B.union(base, ...ribs);

    // ---- lid (modelled in place)
    const rebates = [1, -1].map(s => box(-p.cavityL / 2 - p.lipClr,
      s > 0 ? p.innerW / 2 - 0.01 : -p.innerW / 2 - p.lipT - p.lipClr, p.splitZ - 1,
      p.cavityL / 2 + p.lipClr, s > 0 ? p.innerW / 2 + p.lipT + p.lipClr : -p.innerW / 2 + 0.01, p.splitZ + p.lipH + p.lipClr));
    const lid = B.subtract(outline(p.splitZ, p.H), cavity(p.splitZ - 1, p.innerTop), ...rebates, channels, ...holes, ...heads, ...slots);

    // ---- dummies for the preview
    const conns = [], levers = [];
    for (let i = 0; i < p.n; i++) {
      const y = p.snap ? -p.innerW / 2 + p.stackClr / 2 + (i + 0.5) * p.connW : pocketY(i), bw = p.connW - 0.05;
      conns.push(box(-p.connL / 2, y - bw / 2, p.floorT, p.connL / 2, y + bw / 2, p.floorT + p.connH - 1.5));
      if (p.snap && i === 0) for (const sx of [-1, 1])
        conns.push(box(sx * p.ribPitch / 2 - 0.75, y - bw / 2 - p.ribP, p.floorT + 2, sx * p.ribPitch / 2 + 0.75, y - bw / 2, p.floorT + 12));
      for (const sx of [-1, 1]) {
        const xa = sx > 0 ? 3 : -p.connL / 2 + 1;
        levers.push(box(xa, y - 2.5, p.floorT + p.connH - 3, xa + p.connL / 2 - 4, y + 2.5, p.floorT + p.connH));
      }
    }
    const cordLen = p.L / 2 - p.cavityL / 2 + 24;
    const cords = [1, -1].map(s => T.translate([s * (p.cavityL / 2 - 4 + cordLen / 2), 0, p.splitZ],
      T.rotateY(Math.PI / 2, P.cylinder({ radius: p.cordD / 2, height: cordLen, segments: 32 }))));

    return { plan: p, base, lid, lidPrint: T.translate([0, 0, p.H], T.rotateX(Math.PI, lid)), conns, levers, cords };
  }

  function toTriangles(J, g) {
    const out = [];
    for (const poly of J.geometries.geom3.toPolygons(g)) {
      const v = poly.vertices;
      for (let i = 1; i < v.length - 1; i++) out.push(v[0], v[i], v[i + 1]);
    }
    return fixTJunctions(out); // flat list of [x,y,z], 3 per triangle
  }

  // CSG output has T-junctions (a vertex sitting on a neighbour's edge).
  // Split those edges so the STL is watertight for slicers.
  function fixTJunctions(flat) {
    const key = p => p.map(x => Math.round(x * 1e4)).join(',');
    const verts = [], idx = new Map(), tris = [];
    const id = p => { const k = key(p); if (!idx.has(k)) { idx.set(k, verts.length); verts.push(p); } return idx.get(k); };
    for (let i = 0; i < flat.length; i += 3) {
      const a = id(flat[i]), b = id(flat[i + 1]), c = id(flat[i + 2]);
      if (a !== b && b !== c && c !== a) tris.push([a, b, c]);
    }
    const CS = 2, grid = new Map(), cell = (x, y, z) => `${Math.floor(x / CS)},${Math.floor(y / CS)},${Math.floor(z / CS)}`;
    verts.forEach((p, i) => { const k = cell(...p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    // every vertex lying strictly inside edge a->b, ordered from a to b
    const onEdge = (a, b) => {
      const A = verts[a], B = verts[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      const lo = [0, 1, 2].map(k => Math.floor((Math.min(A[k], B[k]) - 1e-3) / CS)), hi = [0, 1, 2].map(k => Math.floor((Math.max(A[k], B[k]) + 1e-3) / CS));
      const hits = [];
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        for (const v of grid.get(`${x},${y},${z}`) || []) {
          if (v === a || v === b) continue;
          const P = verts[v], t = ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1] + (P[2] - A[2]) * d[2]) / L2;
          if (t <= 1e-6 || t >= 1 - 1e-6) continue;
          const e = [A[0] + t * d[0] - P[0], A[1] + t * d[1] - P[1], A[2] + t * d[2] - P[2]];
          if (e[0] ** 2 + e[1] ** 2 + e[2] ** 2 < 1e-8) hits.push([t, v]);
        }
      }
      return hits.sort((m, n) => m[0] - n[0]).map(h => h[1]);
    };
    // One pass: a triangle with extra vertices on its edges becomes a fan
    // around its centroid, which always gives proper (non-degenerate) triangles.
    const out = [];
    for (const [a, b, c] of tris) {
      const ring = [a, ...onEdge(a, b), b, ...onEdge(b, c), c, ...onEdge(c, a)];
      if (ring.length === 3) { out.push(verts[a], verts[b], verts[c]); continue; }
      const A = verts[a], B = verts[b], C = verts[c];
      const m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      for (let i = 0; i < ring.length; i++) out.push(verts[ring[i]], verts[ring[(i + 1) % ring.length]], m);
    }
    return out;
  }

  function stl(J, g) {
    const tris = toTriangles(J, g), n = tris.length / 3;
    const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    const head = 'Lever-connector junction box';
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, n, true);
    let o = 84;
    for (let k = 0; k < n; k++) {
      const a = tris[3 * k], b = tris[3 * k + 1], c = tris[3 * k + 2];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const m = Math.hypot(nx, ny, nz) || 1;
      for (const q of [nx / m, ny / m, nz / m]) { dv.setFloat32(o, q, true); o += 4; }
      for (const vtx of [a, b, c]) for (const q of vtx) { dv.setFloat32(o, q, true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return new Uint8Array(buf);
  }

  // Minimal stored (uncompressed) ZIP writer.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // [{name, data:Uint8Array}]
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), d = f.data, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true);
      h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + d.length;
    }
    const csize = central.reduce((s, a) => s + a.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }

  const api = { DEFAULTS, plan, build, toTriangles, stl, zip, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BoxGeom = api;
})(typeof window !== 'undefined' ? window : globalThis);
