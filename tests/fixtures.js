// Shared test fixtures: build cubes and STL buffers without any dependency.
// Works in the browser (window.MeshFixtures) and in Node (globalThis.MeshFixtures).

(function (root) {
  'use strict';

  function cube(x, y, z, s) {
    const v = [
      [x, y, z], [x + s, y, z], [x + s, y + s, z], [x, y + s, z],
      [x, y, z + s], [x + s, y, z + s], [x + s, y + s, z + s], [x, y + s, z + s]
    ];
    const f = [
      [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
      [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
      [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]
    ];
    return f.map(([a, b, c]) => [v[a], v[b], v[c]]);
  }

  function binarySTL(tris) {
    const buf = new ArrayBuffer(84 + tris.length * 50);
    const dv = new DataView(buf);
    dv.setUint32(80, tris.length, true);
    let o = 84;
    for (const t of tris) {
      o += 12;
      for (const v of t) {
        dv.setFloat32(o, v[0], true);
        dv.setFloat32(o + 4, v[1], true);
        dv.setFloat32(o + 8, v[2], true);
        o += 12;
      }
      o += 2;
    }
    return buf;
  }

  function asciiSTL(tris, headerPadding) {
    let s = 'solid test\n';
    if (headerPadding) s += '; ' + 'comment '.repeat(headerPadding / 8) + '\n';
    for (const t of tris) {
      s += 'facet normal 0 0 0\nouter loop\n';
      for (const v of t) s += 'vertex ' + v[0] + ' ' + v[1] + ' ' + v[2] + '\n';
      s += 'endloop\nendfacet\n';
    }
    return new TextEncoder().encode(s + 'endsolid test\n').buffer;
  }

  root.MeshFixtures = { cube, binarySTL, asciiSTL };
})(typeof window !== 'undefined' ? window : globalThis);
