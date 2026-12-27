// Inlined after the recorded geometry and benchmark data.
const byId = (id) => document.getElementById(id);
const show = (id, text) => {
  byId(id).textContent = text;
};
const fixture = byId('fixture');
const position = byId('position');
const plot = byId('plot');
const { figures, timing } = data;
for (const f of figures) fixture.add(new Option(f.name));
let method = 'sweep';
const methodNames = { sequential: 'Current', bands: 'APC bands', sweep: 'Fused sweep' };
const chosen = () => figures[fixture.selectedIndex];
const times = (f) =>
  timing.rows.find((r) => r.name === f.name && r.reverse === !!byId('order').selectedIndex);
const fmt = (x) => x.toPrecision(3);
let view;

function preparePlot(f, r) {
  const vertices = f.input.flat(2);
  const xs = vertices.map((p) => p[0]);
  const ys = vertices.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const scale = Math.min(538 / (x1 - x0), 274 / (y1 - y0));
  const X = (x) => 300 + (x - (x0 + x1) / 2) * scale;
  const Y = (y) => 162.5 - (y - (y0 + y1) / 2) * scale;
  const path = (ring) =>
    `M${ring.map(([x, y]) => `${X(x).toFixed(3)} ${Y(y).toFixed(3)}`).join('L')}Z`;
  view = { x0, x1, X, Y };
  let svg = `<defs><pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#466963"/></pattern></defs>
  <rect width="600" height="325" fill="url(#grid)" />
  <path d="${r.rings.map(path).join('')}" fill="#23a78c" fill-opacity=".4"/>`;
  for (const rings of f.input)
    svg += `<path d="${rings.map(path).join('')}" stroke="#bad9d1" stroke-dasharray="4 4" stroke-width="1.25" fill="none"/>`;
  svg += `<path d="${r.rings.map(path).join('')}" fill="none" stroke="#57ebc7" stroke-width="2.3" stroke-linejoin="round"/>`;
  if (r.points <= 180)
    for (const [x, y] of r.rings.flat())
      svg += `<circle cx="${X(x)}" cy="${Y(y)}" r="2" fill="#9bffe6"/>`;
  if (f.input.length <= 4)
    for (const [i, rings] of f.input.entries()) {
      const top = rings.flat().reduce((a, b) => (a[1] > b[1] ? a : b));
      svg += `<text x="${X(top[0])}" y="${Y(top[1]) - 7}" fill="#fff" stroke="#102e2e" stroke-width="4" paint-order="stroke" font-size="15" font-weight="650" text-anchor="middle">${f.names[i]}</text>`;
    }
  plot.innerHTML = `${svg}<g id="guide"></g>`;
  slice();
}

function slice() {
  const f = chosen();
  const { x0, x1, X, Y } = view;
  const x = x0 + ((x1 - x0) * Number(position.value)) / 1000;
  show('coord', `x = ${x.toFixed(3)}`);
  const events = [];
  function append(rings, index) {
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const [a, b] = ring[i];
        const [c, d] = ring[(i + 1) % ring.length];
        if (a > x !== c > x) events.push({ y: b + ((d - b) * (x - a)) / (c - a), index });
      }
  }
  f.input.forEach(append);
  append(f.result[method].rings, -1);
  events.sort((a, b) => b.y - a.y);
  const active = new Set();
  let svg = `<line x1="${X(x)}" x2="${X(x)}" y1="8" y2="317" stroke="#ffbc5f" stroke-opacity=".7" stroke-width="1.5"/>`;
  const rows = [];
  let kept = 0;
  for (let i = 0; i + 1 < events.length; i++) {
    const { index, y } = events[i];
    if (active.has(index)) active.delete(index);
    else active.add(index);
    const next = events[i + 1].y;
    if (y - next < 1e-8 || active.size === 0) continue;
    const inside = active.has(-1);
    const label = f.names.filter((_, k) => active.has(k)).join(' + ');
    if (inside) {
      svg += `<path d="M${X(x)} ${Y(y)}V${Y(next)}" stroke="#ffbc5f" stroke-width="5"/>`;
      kept++;
    }
    for (const p of [y, next])
      svg += `<circle cx="${X(x)}" cy="${Y(p)}" r="3.3" stroke="#102e2e" stroke-width="1" fill="#ffda91"/>`;
    rows.push(
      `<div class="strip ${inside ? 'on' : ''}"><span>${label}</span><span>${inside ? 'keep' : 'discard'}</span></div>`,
    );
  }
  byId('guide').innerHTML = svg;
  byId('spans').innerHTML = rows.join('') || '<small>No source interior at this position.</small>';
  show('spanCount', `${kept} of ${rows.length} kept`);
}

function refresh() {
  const f = chosen();
  const r = f.result[method];
  const ref = f.result.sequential;
  for (const b of byId('tabs').children)
    b.setAttribute('aria-pressed', String(b.dataset.method === method));
  const expr = f.source.split('rule RESULT = ')[1].split('\n')[0];
  show('expr', f.name === 'Shared branch' ? `${expr}  (U = union(A,B))` : expr);
  show('source', f.source);
  show(
    'plotLabel',
    `${methodNames[method]} · ${r.components} ${r.components === 1 ? 'piece' : 'pieces'} · CAP ${r.cap ? 'on' : 'off'}`,
  );
  show('points', r.points);
  show('triangles', r.triangles);
  show('ms', fmt(times(f)[method][1]));
  const n = ref.stages.length;
  const detail =
    method === 'sequential'
      ? `${n} clipping ${n === 1 ? 'call' : 'calls'} produced ${ref.stages.slice(0, -1).reduce((s, c) => s + c.points, 0)} intermediate vertices before the final result.`
      : `${r.kept} of ${r.parts} fragments retained across ${r.maskCount} membership states. ${method === 'bands' ? `${r.bandCount} horizontal bands for midpoint queries.` : `One event sweep over ${f.names.length} sources.`}`;
  show('detail', detail);
  show(
    'caution',
    r.components !== ref.components || r.points !== ref.points
      ? `Same measured area. Current output has ${ref.components} ${ref.components === 1 ? 'piece' : 'pieces'} and ${ref.points} vertices.`
      : '',
  );
  preparePlot(f, r);
  byId('times').innerHTML = figures
    .map((entry, i) => {
      const row = times(entry);
      const methods = Object.keys(methodNames);
      const best = Math.min(...methods.map((m) => row[m][1]));
      const cells = methods
        .map((m) => {
          const [q1, mid, q3] = row[m];
          return `<td class="${mid === best ? 'best' : ''}" title="Middle half ${q1}–${q3} ms">${fmt(mid)}</td>`;
        })
        .join('');
      return `<tr class="${entry === f ? 'active' : ''}"><td><button data-index="${i}">${entry.name}</button></td><td>${entry.result.sequential.stages.length}</td>${cells}<td>${(row.sequential[1] / row.sweep[1]).toFixed(2)}×</td></tr>`;
    })
    .join('');
}
byId('times').onclick = (e) => {
  if (e.target.dataset.index === undefined) return;
  fixture.selectedIndex = Number(e.target.dataset.index);
  refresh();
  fixture.focus({ preventScroll: true });
  document.querySelector('.heading').scrollIntoView();
};
for (const b of byId('tabs').children)
  b.onclick = () => {
    method = b.dataset.method;
    refresh();
  };
byId('order').onchange = refresh;
fixture.onchange = refresh;
position.oninput = slice;
plot.onpointermove = (e) => {
  const box = plot.getBoundingClientRect();
  const px = ((e.clientX - box.left) * 600) / box.width;
  position.value = (1000 * (px - view.X(view.x0))) / (view.X(view.x1) - view.X(view.x0));
  slice();
};
show(
  'meta',
  `Chromium ${timing.browser} · ${timing.cpu} · Excludes MDG evaluation, mesh generation and rendering.`,
);
refresh();
