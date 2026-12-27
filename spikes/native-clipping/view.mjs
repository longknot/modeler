const get = (id) => document.getElementById(id);
const show = (id, text) => {
  get(id).textContent = text;
};
const { bench, checks, shapes, source, center } = data;
const fmt = (n) => n.toLocaleString('en-US');
const { reference, filtered } = bench.builds;
show(
  'passes',
  fmt(
    Object.values(checks.differential).reduce(
      (s, c) => s + c.cases - c.areaDifferences - c.referenceErrors,
      0,
    ),
  ),
);
show('matches', `${checks.mdg.filter((r) => r.mesh).length} / ${checks.mdg.length}`);
show('bytes', `${((reference.bytes - filtered.bytes) / 1000).toFixed(2)} kB`);
show('gzip', `${((reference.gzip - filtered.gzip) / 1000).toFixed(2)} kB gzip · filtered`);
show('mdg', source);
get('sizes').innerHTML = Object.values(bench.builds)
  .map(
    (b, i) =>
      `<tr><td>${['Current', 'Exact', 'Filtered'][i]}</td><td>${fmt(b.bytes)}</td><td>${fmt(b.gzip)}</td><td>${b.packages.join(', ')}</td></tr>`,
  )
  .join('');
show(
  'machine',
  `Chromium ${bench.browser} · ${bench.cpu}. Medians of nine batches, in milliseconds.`,
);
function table() {
  const stage = get('type').value;
  const reverse = !!get('order').selectedIndex;
  show(
    'stage',
    stage === 'clip'
      ? 'Classified input rings go directly to the clipping operation. The last column identifies the path taken by the filtered build.'
      : 'From a lowered MDG scene through profile evaluation, clipping and mesh generation. The last column identifies buffers that differed from the current build.',
  );
  show('last', stage === 'clip' ? 'Path' : 'Mesh changes');
  get('results').innerHTML = bench.timings
    .filter((r) => r.reverse === reverse && r.type === stage)
    .map((r) => {
      const cells = [r.reference, r.native, r.filtered]
        .map(([q1, m, q3]) => `<td title="Middle half ${q1}–${q3} ms">${m.toPrecision(3)}</td>`)
        .join('');
      const ratio = r.reference[1] / r.filtered[1];
      const label =
        stage === 'clip'
          ? checks.paths[r.name]
          : checks.mdg.find((f) => f.name === r.name).changes.join(', ') || 'none';
      return `<tr><td>${r.name}</td>${cells}<td class="${ratio > 1 ? 'win' : 'loss'}">${ratio.toFixed(2)}×</td><td>${label}</td></tr>`;
    })
    .join('');
}
function draw() {
  const level = Number(get('zoom').value) / 10;
  const scale = 46 * 10 ** level;
  const origin = level ? [center[0], center[1] - 0.5 * 10 ** (-level * 2)] : [0, 0.25];
  const project = ([x, y]) => [230 + (x - origin[0]) * scale, 129 - (y - origin[1]) * scale];
  const colors = ['#48e2c1', '#ffbc62', '#8cb7ff', '#ef91cf'];
  show('span', `Width ${(460 / scale).toPrecision(3)} units`);
  show(
    'note',
    level
      ? 'Dots are returned vertices. Lines connect them in ring order. The orange region in the current result separates into two pieces in the native build.'
      : 'The crosshair marks the junction. At this scale the outputs have the same silhouette. Both produce 608 triangles.',
  );
  get('whole').setAttribute('aria-pressed', String(level === 0));
  get('detail').setAttribute('aria-pressed', String(level === 15.6));
  for (const [k, rings] of shapes.entries()) {
    show(`r${k}`, `${rings.length} pieces · ${rings.flat().length} points`);
    let svg = '';
    for (const [j, ring] of rings.entries()) {
      const color = colors[j === rings.length - 1 ? 2 : j === 2 ? 3 : j];
      const points = ring.map(project);
      if (!level)
        svg += `<path d="M${points.map((p) => p.join(' ')).join('L')}Z" stroke="${color}" fill="${color}" fill-opacity=".29" stroke-width="2"/>`;
      else
        for (let i = 0; i < points.length; i++) {
          let [x, y] = points[i];
          let [u, v] = points[(i + 1) % points.length];
          // Clip long projected lines before handing them to the SVG rasterizer.
          if (Math.hypot(x, y) > Math.hypot(u, v)) [x, y, u, v] = [u, v, x, y];
          let lo = 0;
          let hi = 1;
          for (const [a, d, max] of [
            [x, u - x, 460],
            [y, v - y, 258],
          ]) {
            if (!d) {
              if (a < 0 || a > max) hi = -1;
              continue;
            }
            lo = Math.max(lo, Math.min(-a / d, (max - a) / d));
            hi = Math.min(hi, Math.max(-a / d, (max - a) / d));
          }
          if (lo > hi) continue;
          svg += `<path d="M${x + lo * (u - x)} ${y + lo * (v - y)}L${x + hi * (u - x)} ${y + hi * (v - y)}" stroke="${color}" stroke-width="2.5"/>`;
        }
      if (level)
        for (const [x, y] of points)
          if (x >= 0 && y >= 0 && x <= 460 && y <= 258)
            svg += `<circle cx="${x}" cy="${y}" r="4.3" stroke="#102e2e" fill="${color}"/>`;
    }
    if (!level) {
      const [x, y] = project(center);
      svg += `<g transform="translate(${x},${y})" stroke="white" fill="none"><circle r="10"/><path d="M-16 0H16M0 -16V16"/></g>`;
    }
    get(k ? 'b' : 'a').innerHTML = svg;
  }
}
get('type').onchange = table;
get('order').onchange = table;
get('zoom').oninput = draw;
for (const [id, value] of [
  ['whole', 0],
  ['detail', 156],
])
  get(id).onclick = () => {
    get('zoom').value = value;
    draw();
  };
table();
draw();
