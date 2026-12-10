# STL Doctor

**Instant mesh report in your browser.** Drop an STL file and get a full
diagnosis in a moment: triangles, real size in millimetres, volume, surface
area, separate shells, watertightness, open edges and non-manifold edges. Two
built-in samples work without any file.

No install. No account. No upload — the file is read in your browser and never
leaves your computer.

## Why

Most mesh checks need Python, a CAD seat or a cloud upload. STL Doctor is one
static page. It is useful before 3D printing, before a CAD import, and before
you send a file to a colleague.

## What it reports

| Value | Meaning |
| --- | --- |
| Triangles, vertices | Size of the mesh (vertices after welding at 0.00001 mm) |
| Separate shells | How many disconnected bodies the file contains |
| Size X × Y × Z | Bounding box in millimetres |
| Volume, surface area | Closed-mesh measurements |
| Watertight | Every edge is shared by exactly two triangles |
| Open edges | Edge segments used by only one triangle — the holes |
| Non-manifold edges | Edges used by more than two triangles |
| Degenerate triangles | Zero-area triangles |

Units are read as millimetres. The report can be copied as text or downloaded as
JSON.

## How it works

- `app.js` — dependency-free binary and ASCII STL parser, vertex welding by
  quantised coordinates, edge map, union-find for shell counting, signed
  tetrahedron volume, area integration.
- `index.html` — the interface and an animated canvas wireframe. No Three.js, no
  libraries, no network calls.
- `tests.html` — 19 assertions on synthetic meshes: binary and ASCII parse, cube
  geometry (volume 8 mm³, area 24 mm²), two separate shells, an open mesh with
  three boundary edges, and a rejected short file.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8765 --bind 127.0.0.1
# then open http://127.0.0.1:8765/index.html
# tests: http://127.0.0.1:8765/tests.html
```

## Status

Early version. Known limits: STL only, no OBJ or 3MF, no repair, no unit guessing
— the file is trusted to be in millimetres.

## License

MIT.
