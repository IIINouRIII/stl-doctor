(function () {
  'use strict';
  const drop = document.getElementById('drop');
  const fileInput = document.getElementById('file');
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  const rowsEl = document.getElementById('rows');
  const verdictEl = document.getElementById('verdict');
  const hintEl = document.getElementById('viewHint');
  const copyBtn = document.getElementById('copy');
  const shareBtn = document.getElementById('share');
  const jsonBtn = document.getElementById('json');
  const rawEl = document.getElementById('raw');

  let current = null;      // {metrics, name}
  let geometry = null;     // welded triangle vertex array for drawing
  let angle = 0.6;
  let raf = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fmt = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

  function setVerdict(ok, text) {
    verdictEl.className = 'verdict ' + (ok ? 'ok' : 'broken');
    verdictEl.lastElementChild.textContent = text;
  }

  function row(label, value, cls) {
    const div = document.createElement('div');
    div.className = 'row';
    const a = document.createElement('span'); a.textContent = label;
    const b = document.createElement('b'); b.textContent = value;
    if (cls) b.className = cls;
    div.append(a, b);
    rowsEl.appendChild(div);
  }

  function report(m, name) {
    rowsEl.innerHTML = '';
    row('File', name);
    row('Triangles', m.triangles.toLocaleString('en-US'));
    row('Vertices', m.vertices.toLocaleString('en-US'));
    row('Separate shells', m.shells.toLocaleString('en-US'), m.shells > 1 ? 'warn' : '');
    row('Size X × Y × Z', fmt(m.dims[0], 3) + ' × ' + fmt(m.dims[1], 3) + ' × ' + fmt(m.dims[2], 3) + ' mm');
    row('Volume', fmt(m.volume, 2) + ' mm³');
    row('Surface area', fmt(m.area, 2) + ' mm²');
    row('Open edges', m.boundaryEdges.toLocaleString('en-US'), m.boundaryEdges ? 'warn' : '');
    row('Non-manifold edges', m.nonManifoldEdges.toLocaleString('en-US'), m.nonManifoldEdges ? 'warn' : '');
    row('Degenerate triangles', m.degenerateTriangles.toLocaleString('en-US'), m.degenerateTriangles ? 'warn' : '');

    if (m.watertight && m.shells === 1) setVerdict(true, 'Watertight · one solid body');
    else if (m.watertight && m.shells > 1) setVerdict(true, 'Watertight · ' + m.shells + ' separate bodies');
    else setVerdict(false, 'Not watertight · repair needed');

    copyBtn.disabled = false;
    shareBtn.disabled = false;
    jsonBtn.disabled = false;
  }

  function buildGeometry(positions) {
    const max = 60000;
    const step = Math.max(1, Math.floor(positions.length / (max * 9)));
    const out = [];
    for (let t = 0; t < positions.length; t += 9 * step) {
      out.push(positions[t], positions[t + 1], positions[t + 2],
               positions[t + 3], positions[t + 4], positions[t + 5],
               positions[t + 6], positions[t + 7], positions[t + 8]);
    }
    return new Float32Array(out);
  }

  function draw() {
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 320;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!geometry) return;

    const m = current.metrics;
    const c = [(m.min[0] + m.max[0]) / 2, (m.min[1] + m.max[1]) / 2, (m.min[2] + m.max[2]) / 2];
    const scale = 0.72 * Math.min(w, h) / Math.max(m.dims[0] || 1, m.dims[1] || 1, m.dims[2] || 1);
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    const tilt = 0.5, cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    const style = getComputedStyle(document.body);
    ctx.strokeStyle = style.getPropertyValue('--accent').trim() || '#6ea8fe';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.6;
    ctx.beginPath();

    for (let i = 0; i < geometry.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const x = (geometry[i + k * 3] - c[0]) * scale;
        const y = (geometry[i + k * 3 + 1] - c[1]) * scale;
        const z = (geometry[i + k * 3 + 2] - c[2]) * scale;
        const rx = x * cosA + z * sinA;
        const rz = -x * sinA + z * cosA;
        const ry = y * cosT - rz * sinT;
        const px = w / 2 + rx, py = h / 2 + ry;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function loop() {
    if (!reduce) { angle += 0.006; draw(); raf = requestAnimationFrame(loop); }
  }

  function handle(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = MeshDoctor.parse(reader.result);
        const metrics = MeshDoctor.analyze(parsed.positions);
        current = { metrics, name: file.name, format: parsed.format };
        geometry = buildGeometry(parsed.positions);
        report(metrics, file.name);
        hintEl.textContent = file.name + ' · ' + parsed.format.toUpperCase() + ' STL · ' + fmt(file.size / 1024, 1) + ' KB · wireframe preview rotates slowly';
        rawEl.classList.add('hidden');
        cancelAnimationFrame(raf);
        if (!reduce) loop(); else { angle = 0.6; draw(); }
      } catch (err) {
        current = null;
        geometry = null;
        copyBtn.disabled = true;
        jsonBtn.disabled = true;
        shareBtn.disabled = true;
        rawEl.classList.add('hidden');
        setVerdict(false, String(err.message || err));
        rowsEl.innerHTML = '';
        hintEl.textContent = 'No model loaded.';
        draw();
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function textReport() {
    if (!current) return '';
    const m = current.metrics;
    return [
      'STL Doctor report',
      'File: ' + current.name,
      'Format: ' + current.format.toUpperCase(),
      'Triangles: ' + m.triangles,
      'Vertices: ' + m.vertices,
      'Shells: ' + m.shells,
      'Size: ' + m.dims.map((d) => d.toFixed(3)).join(' x ') + ' mm',
      'Volume: ' + m.volume.toFixed(2) + ' mm3',
      'Surface area: ' + m.area.toFixed(2) + ' mm2',
      'Watertight: ' + (m.watertight ? 'yes' : 'no'),
      'Open edges: ' + m.boundaryEdges,
      'Non-manifold edges: ' + m.nonManifoldEdges,
      'Degenerate triangles: ' + m.degenerateTriangles
    ].join('\n');
  }

  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  fileInput.addEventListener('change', () => { if (fileInput.files[0]) handle(fileInput.files[0]); });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('hot'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('hot'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) handle(f); });

  copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(textReport()); copyBtn.textContent = 'Copied'; setTimeout(() => (copyBtn.textContent = 'Copy report'), 1400); }
    catch { rawEl.textContent = textReport(); rawEl.classList.remove('hidden'); }
  });
  jsonBtn.addEventListener('click', () => {
    if (!current) return;
    const blob = new Blob([JSON.stringify({ file: current.name, format: current.format, ...current.metrics }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = current.name.replace(/\.stl$/i, '') + '.report.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  function cubeTris(x, y, z, s) {
    const v = [[x,y,z],[x+s,y,z],[x+s,y+s,z],[x,y+s,z],[x,y,z+s],[x+s,y,z+s],[x+s,y+s,z+s],[x,y+s,z+s]];
    const f = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
    return f.map(([a, b, c]) => [v[a], v[b], v[c]]);
  }

  function trisToBinary(tris) {
    const buf = new ArrayBuffer(84 + tris.length * 50);
    const dv = new DataView(buf);
    dv.setUint32(80, tris.length, true);
    let o = 84;
    for (const t of tris) {
      o += 12;
      for (const p of t) {
        dv.setFloat32(o, p[0], true);
        dv.setFloat32(o + 4, p[1], true);
        dv.setFloat32(o + 8, p[2], true);
        o += 12;
      }
      o += 2;
    }
    return buf;
  }

  const SAMPLES = {
    closed: () => trisToBinary(cubeTris(0, 0, 0, 2)),
    hole: () => trisToBinary(cubeTris(0, 0, 0, 2).slice(0, 11)),
    two: () => trisToBinary(cubeTris(0, 0, 0, 2).concat(cubeTris(6, 0, 0, 2)))
  };

  document.getElementById('sample').addEventListener('click', () => handle(new File([SAMPLES.closed()], 'sample-cube-2mm.stl')));
  document.getElementById('sampleOpen').addEventListener('click', () => handle(new File([SAMPLES.hole()], 'sample-cube-hole.stl')));
  document.getElementById('sampleTwo').addEventListener('click', () => handle(new File([SAMPLES.two()], 'sample-two-bodies-2mm.stl')));

  shareBtn.addEventListener('click', async () => {
    if (!current) return;
    const m = current.metrics;
    const line = m.triangles + ' triangles · ' + m.shells + (m.shells === 1 ? ' shell' : ' shells') +
      ' · ' + (m.watertight ? 'watertight' : 'not watertight') +
      ' · ' + m.dims.map((d) => d.toFixed(2)).join('×') + ' mm — STL Doctor https://iiinouriii.github.io/stl-doctor/';
    try {
      await navigator.clipboard.writeText(line);
      shareBtn.textContent = 'Copied';
      setTimeout(() => (shareBtn.textContent = 'Share line'), 1400);
    } catch {
      rawEl.textContent = line;
      rawEl.classList.remove('hidden');
    }
  });

  window.addEventListener('resize', draw);
  draw();
})();
