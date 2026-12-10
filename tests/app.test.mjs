import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../app.js';
import './fixtures.js';

const { parse, analyze } = globalThis.MeshDoctor;
const { cube, binarySTL, asciiSTL } = globalThis.MeshFixtures;
const here = dirname(fileURLToPath(import.meta.url));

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

test('ASCII STL with a 4 KB header is still detected as ASCII', () => {
  const parsed = parse(asciiSTL(cube(0, 0, 0, 2), 4096));
  assert.equal(parsed.format, 'ascii');
  assert.equal(parsed.triangles, 12);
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

test('the two-body demo file reports two shells and 2000 mm3', () => {
  const buf = readFileSync(join(here, '..', 'sample-two-bodies.stl'));
  const parsed = parse(new Uint8Array(buf).buffer);
  const m = analyze(parsed.positions);
  assert.equal(parsed.triangles, 24);
  assert.equal(m.shells, 2);
  assert.equal(m.watertight, true);
  assert.deepEqual(m.dims.map((d) => Math.round(d * 1e3) / 1e3), [25, 10, 10]);
  assert.ok(Math.abs(m.volume - 2000) < 0.01);
});

test('the shipped demo file reports 20 mm, 8000 mm3 and 2400 mm2', () => {
  const buf = readFileSync(join(here, '..', 'sample-cube-20mm.stl'));
  const parsed = parse(new Uint8Array(buf).buffer);
  const m = analyze(parsed.positions);
  assert.equal(parsed.format, 'binary');
  assert.equal(parsed.triangles, 12);
  assert.equal(m.vertices, 8);
  assert.equal(m.shells, 1);
  assert.equal(m.watertight, true);
  assert.deepEqual(m.dims.map((d) => Math.round(d * 1e3) / 1e3), [20, 20, 20]);
  assert.ok(Math.abs(m.volume - 8000) < 0.01);
  assert.ok(Math.abs(m.area - 2400) < 0.01);
});
