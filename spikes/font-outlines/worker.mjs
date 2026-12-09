import {
  fromFontContours,
  fromLineProfile,
  renderVertices,
  sweepCompound,
  sweepFrames,
} from './compound-profile.mjs';
import { extrude, flatten, triangulate } from './geometry.mjs';
import { parseFont } from './parsers.mjs';
self.onmessage = async ({ data }) => {
  try {
    const font =
      data.source === 'font' || !data.source
        ? await parseFont(data.bytes, data.parser)
        : {
            name:
              data.source === 'hollow'
                ? 'Authored hollow profile'
                : data.source === 'islands'
                  ? 'Authored two islands'
                  : 'Legacy diamond profile',
            parseMs: 0,
          };
    const started = performance.now();
    const chars =
      data.source && data.source !== 'font' ? [] : Array.from(data.text.normalize('NFC'));
    if (chars.length > 128) throw Error('Text limit128 Unicode scalars');
    let pen = 0;
    let previous = null;
    let holes = 0;
    let filledArea = 0;
    let curveCount = 0;
    let pointCount = 0;
    const allContours = [];
    const triangles = [];
    const boundaries = [];
    const missing = [];
    for (const char of chars) {
      const g = font.glyph(char.codePointAt(0));
      if (!g.id) missing.push(char);
      if (previous !== null) pen += font.kern(previous, g.id) / font.units;
      previous = g.id;
      const commands = g.commands.map((c) => {
        const out = { ...c };
        if (c.type === 'Q' || c.type === 'C') curveCount++;
        for (const key of ['x', 'x1', 'x2']) if (key in c) out[key] = c[key] / font.units + pen;
        for (const key of ['y', 'y1', 'y2']) if (key in c) out[key] = c[key] / font.units;
        return out;
      });
      const contours = flatten(commands, data.tolerance);
      pointCount += contours.reduce((s, r) => s + r.length, 0);
      if (pointCount > 100000) throw Error('Text point limit100000');
      const mesh = triangulate(contours);
      triangles.push(...mesh.triangles);
      boundaries.push(...mesh.boundaries);
      allContours.push(...contours);
      holes += mesh.holes;
      filledArea += mesh.filledArea;
      pen += g.advance / font.units;
    }
    if (data.source && data.source !== 'font') {
      const box = (x1, x2, y1, y2) => [
        [x1, y1],
        [x2, y1],
        [x2, y2],
        [x1, y2],
      ];
      const authored =
        data.source === 'hollow'
          ? [box(-0.5, 0.5, -0.5, 0.5), box(-0.25, 0.25, -0.25, 0.25).reverse()]
          : data.source === 'islands'
            ? [box(-0.65, -0.1, -0.4, 0.4), box(0.1, 0.65, -0.4, 0.4)]
            : [
                [
                  [0.5, 0],
                  [0, 0.5],
                  [-0.5, 0],
                  [0, -0.5],
                ],
              ];
      const m = triangulate(authored);
      allContours.push(...authored);
      triangles.push(...m.triangles);
      boundaries.push(...m.boundaries);
      holes = m.holes;
      filledArea = m.filledArea;
      pointCount = authored.reduce((n, r) => n + r.length, 0);
    }
    let sweep = null;
    let vertices;
    if (data.sweep && data.sweep !== 'extrude' && data.depth > 0 && allContours.length) {
      const shape = fromFontContours(allContours);
      const actual =
        data.source === 'legacy'
          ? fromLineProfile({ points: shape.contours[0].points, closed: true, cap: true })
          : shape;
      sweep = sweepCompound(actual, sweepFrames(data.sweep, data.depth));
      vertices = renderVertices(sweep.geometry);
    } else vertices = extrude(triangles, boundaries, data.depth);
    self.postMessage(
      {
        vertices,
        contours: allContours,
        stats: {
          font: font.name,
          sweep: data.sweep ?? 'extrude',
          frames: sweep?.frames ?? 2,
          contours: sweep?.contours ?? allContours.length,
          sideTriangles: sweep?.sideTriangles ?? null,
          capTriangles: sweep?.capTriangles ?? null,
          legacy: sweep?.legacy ?? false,
          parser: data.parser,
          parseMs: font.parseMs,
          meshMs: performance.now() - started,
          glyphs: chars.length,
          missing,
          holes,
          filledArea,
          curveCount,
          pointCount,
          triangles: vertices.length / 18,
          bytes: vertices.byteLength,
        },
      },
      [vertices.buffer],
    );
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
