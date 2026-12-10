// Exporters: Bambu Studio / Orca-style multi-part 3MF, and binary STL.
// `zipSync` / `strToU8` come from fflate (passed in so this file works in node + browser).

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function meshXml(mesh) {
  const v = mesh.positions, f = mesh.indices;
  const out = ['<mesh><vertices>'];
  for (let i = 0; i < v.length; i += 3) out.push(`<vertex x="${+v[i].toFixed(4)}" y="${+v[i + 1].toFixed(4)}" z="${+v[i + 2].toFixed(4)}"/>`);
  out.push('</vertices><triangles>');
  for (let i = 0; i < f.length; i += 3) out.push(`<triangle v1="${f[i]}" v2="${f[i + 1]}" v3="${f[i + 2]}"/>`);
  out.push('</triangles></mesh>');
  return out.join('');
}

function bounds(parts) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of parts) {
    const v = p.mesh.positions;
    for (let i = 0; i < v.length; i += 3) {
      if (v[i] < x1) x1 = v[i]; if (v[i] > x2) x2 = v[i];
      if (v[i + 1] < y1) y1 = v[i + 1]; if (v[i + 1] > y2) y2 = v[i + 1];
    }
  }
  return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
}

export const meshBounds = (meshes) => bounds(meshes.map((mesh) => ({ mesh })));

// Shelf packer shared by the capacity check, the bed preview and the 3MF export, so all
// three always agree. sizes: [{w, h}] footprints in mm, in placement order.
// Returns { placed: [{x, y, w, h}] (bed coords, front-left origin, layout centered),
//           fits: boolean, used: {w, h} }.
export function packSheet(sizes, { bedW = 256, bedH = 256, gap = 3, margin = 8 } = {}) {
  const usableW = bedW - 2 * margin, usableH = bedH - 2 * margin;
  const raw = [];
  let x = 0, y = 0, rowH = 0, maxX = 0, fits = true;
  for (const s of sizes) {
    if (x > 0 && x + s.w > usableW) { x = 0; y += rowH + gap; rowH = 0; }
    if (s.w > usableW || y + s.h > usableH) fits = false;
    raw.push({ x, y, w: s.w, h: s.h });
    x += s.w + gap; rowH = Math.max(rowH, s.h); maxX = Math.max(maxX, x - gap);
  }
  const usedH = y + rowH;
  const ox = (bedW - maxX) / 2, oy = (bedH - usedH) / 2;
  // 3MF/slicer Y grows toward the back; put row 0 at the back so the preview reads top-down
  const placed = raw.map((r) => ({ ...r, x: ox + r.x, y: oy + (usedH - r.y - r.h) }));
  return { placed, fits, used: { w: maxX, h: usedH } };
}

// How many of `size` fit, given `fixed` items that come after them (e.g. hangers).
export function capacity(labelSize, extraPerLabel, bed, limit = 1000) {
  let n = 0;
  for (let k = 1; k <= limit; k++) {
    const sizes = Array(k).fill(labelSize).concat(Array(k * extraPerLabel.count).fill(extraPerLabel.size));
    if (!packSheet(sizes, bed).fits) break;
    n = k;
  }
  return n;
}

// objects: [{ name, parts: [{ name, mesh, extruder }] }]
// Each object becomes one slicer object; each part a separate volume with its own filament.
export function make3MF(objects, { zipSync, strToU8 }, bed = {}) {
  let id = 1;
  const resources = [];
  const items = [];
  const cfg = ['<?xml version="1.0" encoding="UTF-8"?>\n<config>'];

  const bs = objects.map((o) => bounds(o.parts));
  const pack = packSheet(bs.map((b) => ({ w: b.w, h: b.h })), bed);
  const placed = objects.map((obj, i) => ({ obj, b: bs[i], x: pack.placed[i].x, y: pack.placed[i].y }));
  const ox = 0, oy = 0;

  for (const { obj, b, x: px, y: py } of placed) {
    const partIds = [];
    for (const part of obj.parts) {
      const pid = id++;
      resources.push(`<object id="${pid}" type="model">${meshXml(part.mesh)}</object>`);
      partIds.push(pid);
    }
    const oid = id++;
    resources.push(`<object id="${oid}" type="model"><components>${partIds.map((p) => `<component objectid="${p}"/>`).join('')}</components></object>`);
    const tx = ox + px - b.x1, ty = oy + py - b.y1;
    items.push(`<item objectid="${oid}" transform="1 0 0 0 1 0 0 0 1 ${tx.toFixed(3)} ${ty.toFixed(3)} 0" printable="1"/>`);

    cfg.push(`  <object id="${oid}">`);
    cfg.push(`    <metadata key="name" value="${esc(obj.name)}"/>`);
    cfg.push(`    <metadata key="extruder" value="${obj.parts[0].extruder}"/>`);
    obj.parts.forEach((part, i) => {
      cfg.push(`    <part id="${partIds[i]}" subtype="normal_part">`);
      cfg.push(`      <metadata key="name" value="${esc(part.name)}"/>`);
      cfg.push(`      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>`);
      cfg.push(`      <metadata key="extruder" value="${part.extruder}"/>`);
      cfg.push('    </part>');
    });
    cfg.push('  </object>');
  }
  cfg.push('</config>\n');

  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Application">PartsDrawerLabels</metadata>
<metadata name="Title">Parts drawer labels</metadata>
<resources>
${resources.join('\n')}
</resources>
<build>
${items.join('\n')}
</build>
</model>
`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
<Default Extension="config" ContentType="text/xml"/>
</Types>
`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;
  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    '3D/3dmodel.model': strToU8(model),
    'Metadata/model_settings.config': strToU8(cfg.join('\n')),
  }, { level: 6 });
}

export function makeSTL(meshes, name = 'part') {
  const list = Array.isArray(meshes) ? meshes : [meshes];
  const ntri = list.reduce((a, m) => a + m.indices.length / 3, 0);
  const buf = new ArrayBuffer(84 + ntri * 50);
  const dv = new DataView(buf);
  const hdr = `${name}`.slice(0, 79);
  for (let i = 0; i < hdr.length; i++) dv.setUint8(i, hdr.charCodeAt(i) & 0x7f);
  dv.setUint32(80, ntri, true);
  let o = 84;
  for (const m of list) {
    const v = m.positions, f = m.indices;
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
      const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
      o += 12;
      for (const k of [a, b, c]) {
        dv.setFloat32(o, v[k], true); dv.setFloat32(o + 4, v[k + 1], true); dv.setFloat32(o + 8, v[k + 2], true);
        o += 12;
      }
      dv.setUint16(o, 0, true); o += 2;
    }
  }
  return new Uint8Array(buf);
}
