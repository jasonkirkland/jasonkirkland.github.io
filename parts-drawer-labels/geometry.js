// Parametric geometry for the parts-drawer label system.
// Pure functions: (manifold wasm module, opentype font, params) -> plain mesh data.
// Shared by the browser app (index.html) and the node test script.
//
// Two printed pieces:
//   HANGER - clips over the 1.15 mm front wall of the drawer's pull lip. It is a constant
//            2D profile extruded across its width, exported lying on its side so every
//            hook/rail prints with zero supports and layer lines run the strong way.
//   LABEL  - a flat plate with the text inlaid flush (or raised). Printed text-up, so the
//            text is just the top few layers in a second filament. It slides sideways into
//            the hanger's rail channel and clicks onto a small center detent.

export const DEFAULTS = {
  // --- drawer (from caliper photos) ---
  wallT: 1.15,        // pull-lip front wall thickness
  slotClear: 0.45,    // extra slot gap (also absorbs the slight bow of the lip front)
  tabDepth: 6,        // how far the inner hook tab drops inside the pull
  tabT: 1.4,          // inner hook tab thickness
  bridgeT: 1.6,       // thickness of the part that sits on top of the wall
  backT: 1.6,         // backer plate thickness (sits against the wall front)
  hangerW: 22,        // hanger width (hook width) - keep under the pull's flat front width
  // --- label channel ---
  railH: 1.2,         // solid land above/below the label slot
  lipO: 1.2,          // how far the retaining lips overlap the label face
  lipT: 1.0,          // lip thickness (in front of the label)
  chanClearT: 0.3,    // thickness clearance for the label in the channel
  chanClearH: 0.4,    // height clearance for the label in the channel
  detent: true,
  ribH: 0.3,          // detent rib height (on hanger)
  ribW: 1.2,          // detent rib base width
  grooveW: 1.8,       // detent groove width (on label back)
  grooveD: 0.45,      // detent groove depth
  // --- label ---
  labelW: 40,
  labelH: 12,
  labelT: 1.6,
  textMode: 'inlay',  // 'inlay' (flush) | 'raised'
  textDepth: 0.6,
  textMargin: 0.6,    // margin inside the visible window
  sizeMode: 'auto',   // 'auto' | 'fixed'
  capHeight: 4,       // mm, used when sizeMode = 'fixed'
  line2Scale: 1.0,    // relative size of line 2
  lineSpacing: 1.55,  // baseline-to-baseline, in cap heights
  curveSegments: 8,
};

// ---------- helpers ----------

function scope() {
  const objs = [];
  const t = (o) => { objs.push(o); return o; };
  t.free = () => { for (const o of objs) { try { o.delete(); } catch (_) {} } objs.length = 0; };
  return t;
}

function toMesh(manifold) {
  const m = manifold.getMesh();
  const np = m.numProp;
  const nv = m.vertProperties.length / np;
  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    positions[i * 3] = m.vertProperties[i * np];
    positions[i * 3 + 1] = m.vertProperties[i * np + 1];
    positions[i * 3 + 2] = m.vertProperties[i * np + 2];
  }
  return { positions, indices: new Uint32Array(m.triVerts) };
}

function rect(u0, u1, v0, v1) {
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

// Derived dimensions shared by hanger + label + preview.
export function derive(p) {
  const gap = p.wallT + p.slotClear;
  const vTop = p.bridgeT;                       // wall top is v = 0
  const slotH = p.labelH + p.chanClearH;
  const Htot = slotH + 2 * p.railH;
  const vBot = vTop - Htot;
  const chanFront = -p.backT - (p.labelT + p.chanClearT);
  const lipFront = chanFront - p.lipT;
  // visible window measured from label bottom edge (label rests on the bottom land)
  const winLo = p.lipO;
  const winHi = slotH - p.lipO;
  return { gap, vTop, slotH, Htot, vBot, chanFront, lipFront, winLo, winHi };
}

// ---------- hanger ----------
// Built in print orientation: profile in XY (x = depth u, + toward drawer; y = height v),
// extruded along Z (= hanger width). Then dropped so it sits on z = 0, x/y >= 0.

export function buildHanger(wasm, p) {
  const { CrossSection, Manifold } = wasm;
  const t = scope();
  const d = derive(p);
  const { gap, vTop, vBot, chanFront, lipFront } = d;
  const ch = Math.min(0.6, p.tabT * 0.45);      // lead-in chamfer on tab tip
  const polys = [
    rect(-p.backT, 0.01, vBot, vTop),                              // backer
    rect(-p.backT, gap + p.tabT, 0, vTop),                         // bridge over wall
    [[gap + ch, -p.tabDepth], [gap + p.tabT, -p.tabDepth],         // inner hook tab
     [gap + p.tabT, vTop], [gap, vTop], [gap, -p.tabDepth + ch]],
    rect(chanFront, -p.backT + 0.01, vTop - p.railH, vTop),        // top land
    rect(chanFront, -p.backT + 0.01, vBot, vBot + p.railH),        // bottom land
    rect(lipFront, chanFront + 0.01, vTop - p.railH - p.lipO, vTop), // top lip
    rect(lipFront, chanFront + 0.01, vBot, vBot + p.railH + p.lipO), // bottom lip
  ];
  const cs = t(new CrossSection(polys, 'Positive'));
  let solid = t(cs.extrude(p.hangerW));

  if (p.detent && p.ribH > 0) {
    // triangular vertical rib on the backer face, centered across the width
    const tri = t(new CrossSection([[
      [-p.backT + 0.01, p.hangerW / 2 - p.ribW / 2],
      [-p.backT + 0.01, p.hangerW / 2 + p.ribW / 2],
      [-p.backT - p.ribH, p.hangerW / 2],
    ]], 'NonZero'));
    // extrude along z, then rotate +90 about X:  (u, w, z) -> (u, -z, w)
    const rib = t(t(t(tri.extrude(d.slotH)).rotate([90, 0, 0])).translate([0, vTop - p.railH, 0]));
    solid = t(solid.add(rib));
  }

  const bb = solid.boundingBox();
  const placed = t(solid.translate([-bb.min[0], -bb.min[1], -bb.min[2]]));
  const mesh = toMesh(placed);
  t.free();
  return mesh;
}

// ---------- text ----------

function flattenPath(path, segs) {
  const polys = [];
  let cur = null, x = 0, y = 0;
  for (const c of path.commands) {
    if (c.type === 'M') { if (cur && cur.length > 2) polys.push(cur); cur = [[c.x, -c.y]]; x = c.x; y = c.y; }
    else if (c.type === 'L') { cur.push([c.x, -c.y]); x = c.x; y = c.y; }
    else if (c.type === 'Q') {
      for (let i = 1; i <= segs; i++) {
        const s = i / segs, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, e = s * s;
        cur.push([a * x + b * c.x1 + e * c.x, -(a * y + b * c.y1 + e * c.y)]);
      }
      x = c.x; y = c.y;
    } else if (c.type === 'C') {
      for (let i = 1; i <= segs; i++) {
        const s = i / segs, r = 1 - s;
        const a = r * r * r, b = 3 * r * r * s, cc = 3 * r * s * s, e = s * s * s;
        cur.push([a * x + b * c.x1 + cc * c.x2 + e * c.x, -(a * y + b * c.y1 + cc * c.y2 + e * c.y)]);
      }
      x = c.x; y = c.y;
    } else if (c.type === 'Z') { if (cur && cur.length > 2) polys.push(cur); cur = null; }
  }
  if (cur && cur.length > 2) polys.push(cur);
  // drop duplicate closing point
  for (const p of polys) {
    const a = p[0], b = p[p.length - 1];
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) p.pop();
  }
  return polys;
}

function capRatio(font) {
  const os2 = font.tables.os2;
  if (os2 && os2.sCapHeight) return os2.sCapHeight / font.unitsPerEm;
  const bb = font.getPath('H', 0, 0, 1).getBoundingBox();
  return (bb.y2 - bb.y1) || 0.7;
}

// Lay out 1-2 lines of text (y-up, mm) centered in a box. Returns polygons + info.
export function layoutText(font, lines, p, boxW, boxH) {
  lines = lines.map((s) => (s || '').trim()).filter((s) => s.length);
  if (!lines.length) return { polys: [], cap: 0, fits: true, bbox: null };
  const cr = capRatio(font);
  const scales = lines.map((_, i) => (i === 1 ? p.line2Scale : 1));

  const build = (cap) => {
    const size = cap / cr; // font size (em) in mm
    // baselines: first line at 0, next ones below
    let all = [];
    let base = 0;
    const widths = [];
    lines.forEach((s, i) => {
      const sz = size * scales[i];
      if (i > 0) base -= cap * p.lineSpacing * (0.5 + 0.5 * scales[i]);
      const w = font.getAdvanceWidth(s, sz, { kerning: true });
      widths.push(w);
      const path = font.getPath(s, -w / 2, -base, sz, { kerning: true }); // y-down in opentype
      all = all.concat(flattenPath(path, p.curveSegments));
    });
    // cap-based vertical block: from top of first line's caps to last baseline
    const top = cap * scales[0];
    const bottom = base;
    return { all, top, bottom, widths };
  };

  const bboxOf = (polys) => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const pl of polys) for (const [x, y] of pl) {
      if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
    }
    return { x1, y1, x2, y2 };
  };

  let cap;
  if (p.sizeMode === 'fixed') cap = p.capHeight;
  else {
    const probe = build(1);
    const blockH = probe.top - probe.bottom;
    const maxW = Math.max(...probe.widths);
    cap = Math.min(boxH / blockH, boxW / maxW);
    // shrink if descenders/accents push the real outline outside the box
    for (let k = 0; k < 4; k++) {
      const b = build(cap);
      const bb = bboxOf(b.all);
      const mid = (b.top + b.bottom) / 2;
      const needH = 2 * Math.max(bb.y2 - mid, mid - bb.y1);
      const needW = bb.x2 - bb.x1;
      const f = Math.min(1, boxH / needH, boxW / needW);
      if (f > 0.995) break;
      cap *= f * 0.995;
    }
  }
  const b = build(cap);
  const mid = (b.top + b.bottom) / 2;
  const polys = b.all.map((pl) => pl.map(([x, y]) => [x, y - mid]));
  const bb = bboxOf(polys);
  const fits = bb.x2 - bb.x1 <= boxW + 0.01 && bb.y2 <= boxH / 2 + 0.01 && -bb.y1 <= boxH / 2 + 0.01;
  return { polys, cap, fits, bbox: bb };
}

// ---------- label ----------
// Print orientation: plate on bed (z = 0 is the back), text on top face.

export function buildLabel(wasm, font, lines, p) {
  const { CrossSection, Manifold } = wasm;
  const t = scope();
  const d = derive(p);
  const W = p.labelW, H = p.labelH, T = p.labelT;

  let plate = t(Manifold.cube([W, H, T]));
  if (p.detent && p.grooveD > 0) {
    const g = t(t(Manifold.cube([p.grooveW, H + 2, p.grooveD + 0.01])).translate([W / 2 - p.grooveW / 2, -1, -0.01]));
    plate = t(plate.subtract(g));
  }

  // text area: visible window between lips (clamped to label), minus margin
  const winLo = Math.max(0, d.winLo), winHi = Math.min(H, d.winHi);
  const boxH = Math.max(0.5, winHi - winLo - 2 * p.textMargin);
  const boxW = Math.max(1, W - 2 * Math.max(p.textMargin, 1.2));
  const lay = layoutText(font, lines, p, boxW, boxH);

  let textMesh = null;
  if (lay.polys.length) {
    const cs = t(new CrossSection(lay.polys, 'NonZero'));
    const cx = W / 2, cy = (winLo + winHi) / 2;
    if (p.textMode === 'raised') {
      let txt = t(t(cs.extrude(p.textDepth)).translate([cx, cy, T]));
      textMesh = txt.isEmpty() ? null : toMesh(txt);
    } else {
      const depth = Math.min(p.textDepth, T - (p.detent ? p.grooveD : 0) - 0.4);
      let txt = t(t(cs.extrude(depth)).translate([cx, cy, T - depth]));
      txt = t(txt.intersect(t(Manifold.cube([W, H, T]))));
      plate = t(plate.subtract(txt));
      textMesh = txt.isEmpty() ? null : toMesh(txt);
    }
  }
  const body = toMesh(plate);
  t.free();
  return { body, text: textMesh, cap: lay.cap, fits: lay.fits, boxW, boxH };
}
