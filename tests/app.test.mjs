import test from 'node:test';
import assert from 'node:assert/strict';
import '../app.js';

const { parse, analyze } = globalThis.MeshDoctor;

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

function asciiSTL(tris) {
  let s = 'solid test\n';
  for (const t of tris) {
    s += 'facet normal 0 0 0\nouter loop\n';
    for (const v of t) s += 'vertex ' + v[0] + ' ' + v[1] + ' ' + v[2] + '\n';
    s += 'endloop\nendfacet\n';
  }
  return new TextEncoder().encode(s + 'endsolid test\n').buffer;
}

test('binary STL parses', () => {
  const parsed = parse(binarySTL(cube(0, 0, 0, 2)));
  assert.equal(parsed.triangles, 12);
  assert.equal(parsed.format, 'binary');
});

test('ASCII STL parses', () => {
  const parsed = parse(asciiSTL(cube(0, 0, 0, 2)));
  assert.equal(parsed.triangles, 12);
  assert.equal(parsed.format, 'ascii');
});

test('closed 2 mm cube is watertight with volume 8 and area 24', () => {
  const m = analyze(parse(binarySTL(cube(0, 0, 0, 2))).positions);
  assert.equal(m.watertight, true);
  assert.equal(m.shells, 1);
  assert.equal(m.vertices, 8);
  assert.ok(Math.abs(m.volume - 8) < 1e-4);
  assert.ok(Math.abs(m.area - 24) < 1e-4);
  assert.deepEqual(m.dims.map((d) => Math.round(d * 1e6) / 1e6), [2, 2, 2]);
  assert.equal(m.boundaryEdges, 0);
  assert.equal(m.nonManifoldEdges, 0);
});

test('two separate cubes give two shells and 16 mm3', () => {
  const tris = cube(0, 0, 0, 2).concat(cube(10, 0, 0, 2));
  const m = analyze(parse(binarySTL(tris)).positions);
  assert.equal(m.shells, 2);
  assert.equal(m.watertight, true);
  assert.ok(Math.abs(m.volume - 16) < 1e-4);
  assert.ok(Math.abs(m.dims[0] - 12) < 1e-6);
});

test('a missing face is reported as three open edges', () => {
  const m = analyze(parse(binarySTL(cube(0, 0, 0, 2).slice(0, 11))).positions);
  assert.equal(m.watertight, false);
  assert.equal(m.boundaryEdges, 3);
});

test('a short file is rejected', () => {
  assert.throws(() => parse(new ArrayBuffer(10)));
});
