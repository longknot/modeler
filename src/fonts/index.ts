import { Font } from '@fredli74/typr';
import { type Point, flattenPath } from './flatten.js';
import type { FontResource } from './types.js';
export type { FontResource, FontResources } from './types.js';
export type FontLoadResult =
  | { readonly ok: true; readonly font: FontResource; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly font: null;
      readonly diagnostics: readonly { readonly code: string; readonly message: string }[];
    };
export function loadFont(input: ArrayBuffer): FontLoadResult {
  try {
    if (
      !(input instanceof ArrayBuffer) ||
      input.byteLength < 12 ||
      input.byteLength > 16 * 1024 * 1024
    )
      throw Error('Font must be an SFNT file up to16MiB');
    const bytes = input.slice(0);
    const view = new DataView(bytes);
    const magic = view.getUint32(0);
    if (magic !== 0x00010000 && magic !== 0x4f54544f)
      throw Error('Choose a single-face TTF or OTF font; WOFF/WOFF2/collections unsupported');
    const tables = view.getUint16(4);
    if (!tables || 12 + tables * 16 > bytes.byteLength) throw Error('Invalid font directory');
    for (let i = 0; i < tables; i++) {
      const o = 12 + i * 16;
      const offset = view.getUint32(o + 8);
      const length = view.getUint32(o + 12);
      if (offset > bytes.byteLength || length > bytes.byteLength - offset)
        throw Error('Invalid font table bounds');
    }
    const parsed = new Font(bytes);
    const units = parsed.head?.unitsPerEm;
    if (!units || !Number.isFinite(units) || !parsed.hmtx) throw Error('Missing font metrics');
    const widths = parsed.hmtx.aWidth;
    return {
      ok: true,
      diagnostics: [],
      font: {
        outline(text, tolerance) {
          if (!Number.isFinite(tolerance) || tolerance <= 0) throw Error('Invalid curve tolerance');
          const chars = Array.from(text.normalize('NFC'));
          if (
            chars.length > 128 ||
            Array.from(text).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
          )
            throw Error('Unsupported text or text limit128');
          let pen = 0;
          let previous: number | null = null;
          let count = 0;
          const contours: Point[][] = [];
          for (const char of chars) {
            const code = char.codePointAt(0);
            if (code === undefined) continue;
            const id = parsed.codeToGlyph(code);
            if (id === 0) throw Error(`Missing glyph ${char}`);
            if (previous !== null) pen += (parsed.getPairAdjustment(previous, id) || 0) / units;
            previous = id;
            const path = parsed.glyphToPath(id);
            const rings = flattenPath(path.cmds, path.crds, units, pen, tolerance);
            for (const ring of rings) {
              count += ring.length;
              if (count > 8192) throw Error('Text point limit8192');
              contours.push(ring);
            }
            pen += (widths[id] ?? 0) / units;
          }
          return contours;
        },
      },
    };
  } catch (error) {
    return {
      ok: false,
      font: null,
      diagnostics: [
        { code: 'GEO-E005', message: error instanceof Error ? error.message : 'Invalid font' },
      ],
    };
  }
}
