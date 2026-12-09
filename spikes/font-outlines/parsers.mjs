export async function parseFont(bytes, parser) {
  const magic = String.fromCharCode(...new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)));
  if (magic === 'wOF2') throw Error('WOFF2 needs a separate decoder. Choose TTF, OTF or WOFF.');
  if (magic === 'ttcf')
    throw Error('Font collections are outside this spike. Choose a single font.');
  if (!['\u0000\u0001\u0000\u0000', 'OTTO', 'wOFF'].includes(magic))
    throw Error('Unsupported or malformed font header');
  if (parser === 'typr') {
    if (magic === 'wOFF')
      throw Error('This Typr build supports TTF/OTF. Select opentype.js for WOFF.');
    const { Font } = await import('@fredli74/typr');
    const t = performance.now();
    const f = new Font(bytes);
    const parseMs = performance.now() - t;
    if (!f.head?.unitsPerEm || !f.hmtx) throw Error('Missing outline metrics');
    return {
      name: f.getFamilyName(),
      units: f.head.unitsPerEm,
      parseMs,
      glyph(code) {
        const id = f.codeToGlyph(code);
        const path = f.glyphToPath(id);
        let n = 0;
        const commands = path.cmds.map((type) => {
          const c = { type };
          for (const key of {
            M: ['x', 'y'],
            L: ['x', 'y'],
            Q: ['x1', 'y1', 'x', 'y'],
            C: ['x1', 'y1', 'x2', 'y2', 'x', 'y'],
            Z: [],
          }[type] ?? [])
            c[key] = path.crds[n++];
          return c;
        });
        return { id, commands, advance: f.hmtx.aWidth[id] ?? 0 };
      },
      kern: (a, b) => f.getPairAdjustment(a, b) || 0,
    };
  }
  const mod = await import('opentype.js');
  const api = mod.default ?? mod;
  const t = performance.now();
  const f = api.parse(bytes);
  const parseMs = performance.now() - t;
  return {
    name: f.names.fontFamily?.en ?? 'Font',
    units: f.unitsPerEm,
    parseMs,
    glyph(code) {
      const g = f.charToGlyph(String.fromCodePoint(code));
      return { id: g.index, commands: g.path.commands, advance: g.advanceWidth ?? 0 };
    },
    kern: (a, b) => f.getKerningValue(f.glyphs.get(a), f.glyphs.get(b)) || 0,
  };
}
