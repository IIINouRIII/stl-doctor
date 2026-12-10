// STL Doctor - dependency-free STL parsing and mesh analysis.
// Runs in the browser. No upload, no network calls.

(function (root) {
  'use strict';

  function parseBinary(buffer, dv) {
    if (buffer.byteLength < 84) throw new Error('File is too small to be a binary STL.');
    const count = dv.getUint32(80, true);
    const size = 84 + count * 50;
    if (count === 0 || size > buffer.byteLength + 1) {
      throw new Error('Binary STL header does not match the file size.');
    }
    const positions = new Float32Array(count * 9);
    let offset = 84;
    for (let t = 0; t < count; t++) {
      offset += 12; // normal
      for (let v = 0; v < 9; v++) {
        positions[t * 9 + v] = dv.getFloat32(offset, true);
        offset += 4;
      }
      offset += 2; // attribute byte count
    }
    return { positions, triangles: count, format: 'binary' };
  }

  function parseAscii(text) {
    const found = [];
    const re = /vertex\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g;
    let m;
    while ((m = re.exec(text))) {
      found.push(+m[1], +m[2], +m[3]);
    }
    if (found.length === 0 || found.length % 9 !== 0) {
      throw new Error('ASCII STL has no complete triangles.');
    }
    return {
      positions: new Float32Array(found),
      triangles: found.length / 9,
      format: 'ascii'
    };
  }

  function parse(buffer) {
    if (!buffer || buffer.byteLength < 15) throw new Error('File is empty or unreadable.');
    const dv = new DataView(buffer);
    const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(2048, buffer.byteLength)));
    if (/^\s*solid/i.test(head) && /facet\s+normal/i.test(head)) {
      return parseAscii(new TextDecoder().decode(buffer));
    }
    return parseBinary(buffer, dv);
  }

  function key(x, y, z) {
    const q = 1e5;
    return Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q);
  }

  function analyze(positions) {
    const triCount = positions.length / 9;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let area = 0, volume = 0, degenerate = 0;

    const index = new Map();
    const verts = [];
    const indices = new Uint32Array(triCount * 3);

    const ax = [0, 0, 0], bx = [0, 0, 0], cx = [0, 0, 0];

    for (let t = 0; t < triCount; t++) {
      const o = t * 9;
      const a = [positions[o], positions[o + 1], positions[o + 2]];
      const b = [positions[o + 3], positions[o + 4], positions[o + 5]];
      const c = [positions[o + 6], positions[o + 7], positions[o + 8]];
      ax[0] = a[0]; ax[1] = a[1]; ax[2] = a[2];
      bx[0] = b[0]; bx[1] = b[1]; bx[2] = b[2];
      cx[0] = c[0]; cx[1] = c[1]; cx[2] = c[2];

      for (const p of [a, b, c]) {
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[2] < minZ) minZ = p[2];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
        if (p[2] > maxZ) maxZ = p[2];

        const k = key(p[0], p[1], p[2]);
        let id = index.get(k);
        if (id === undefined) {
          id = verts.length;
          index.set(k, id);
          verts.push(p[0], p[1], p[2]);
        }
        if (p === a) indices[t * 3] = id;
        else if (p === b) indices[t * 3 + 1] = id;
        else indices[t * 3 + 2] = id;
      }

      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const triArea = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
      if (triArea < 1e-12) degenerate++;
      area += triArea;

      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) -
                 a[1] * (b[0] * c[2] - b[2] * c[0]) +
                 a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }

    // edges and shells
    const edges = new Map();
    for (let t = 0; t < triCount; t++) {
      const i0 = indices[t * 3], i1 = indices[t * 3 + 1], i2 = indices[t * 3 + 2];
      const pairs = [[i0, i1], [i1, i2], [i2, i0]];
      for (const [p, q] of pairs) {
        const e = p < q ? p + ':' + q : q + ':' + p;
        const rec = edges.get(e);
        if (rec) rec.push(t); else edges.set(e, [t]);
      }
    }

    let boundary = 0, nonManifold = 0;
    for (const list of edges.values()) {
      if (list.length === 1) boundary++;
      else if (list.length > 2) nonManifold++;
    }

    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    function find(i) {
      while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
      return i;
    }
    for (const list of edges.values()) {
      for (let i = 1; i < list.length; i++) {
        const a = find(list[i - 1]), b = find(list[i]);
        if (a !== b) parent[b] = a;
      }
    }
    const roots = new Set();
    for (let i = 0; i < triCount; i++) roots.add(find(i));

    return {
      triangles: triCount,
      vertices: verts.length / 3,
      dims: [maxX - minX, maxY - minY, maxZ - minZ],
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      area,
      volume: Math.abs(volume),
      watertight: boundary === 0 && nonManifold === 0 && degenerate === 0,
      boundaryEdges: boundary,
      nonManifoldEdges: nonManifold,
      degenerateTriangles: degenerate,
      shells: roots.size
    };
  }

  root.MeshDoctor = { parse, analyze };
})(typeof window !== 'undefined' ? window : globalThis);
