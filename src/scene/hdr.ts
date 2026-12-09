import { type EnvironmentImage, validateEnvironmentDimensions } from '../environment/index.js';
import type { SceneResult } from './index.js';

/** Decode the bounded RGBE profile of SPEC-0620 without browser APIs or I/O. */
export function decodeRadianceHDR(bytes: Uint8Array): SceneResult<EnvironmentImage> {
  try {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > 16 * 1024 * 1024)
      throw Error('HDR input must be at most 16MiB');
    let offset = 0;
    const byte = () => {
      const value = bytes[offset++];
      if (value === undefined) throw Error('Truncated HDR pixels');
      return value;
    };
    const line = () => {
      const end = bytes.indexOf(10, offset);
      if (end < 0) throw Error('Truncated HDR header');
      const value = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(offset, end));
      offset = end + 1;
      return value.replace(/\r$/, '');
    };
    if (!['#?RADIANCE', '#?RGBE'].includes(line())) throw Error('Unsupported HDR signature');
    let formats = 0;
    let exposure = 1;
    const correction = [1, 1, 1];
    const positive = (v: number) => {
      if (!Number.isFinite(v) || v <= 0) throw Error('Invalid HDR correction factor');
      return v;
    };
    for (let header = line(); header !== ''; header = line()) {
      if (header.startsWith('FORMAT=')) {
        if (++formats !== 1 || header !== 'FORMAT=32-bit_rle_rgbe')
          throw Error('Unsupported HDR format');
      } else if (header.startsWith('EXPOSURE=')) {
        exposure = positive(exposure * positive(Number(header.slice(9).trim())));
      } else if (header.startsWith('COLORCORR=')) {
        const factors = header.slice(10).trim().split(/\s+/).map(Number);
        if (factors.length !== 3) throw Error('Invalid HDR COLORCORR');
        for (let c = 0; c < 3; c++)
          correction[c] = positive((correction[c] as number) * positive(factors[c] as number));
      }
    }
    if (formats !== 1) throw Error('Missing HDR FORMAT');
    const resolution = /^([+-])Y\s+(\d+)\s+([+-])X\s+(\d+)$/.exec(line().trim());
    if (!resolution) throw Error('HDR requires Y-major signed Y/X resolution');
    const height = Number(resolution[2]);
    const width = Number(resolution[4]);
    validateEnvironmentDimensions(width, height);
    const divisors = correction.map((v) => positive(v * exposure));
    const pixels = new Float32Array(width * height * 3);
    const scanline = new Uint8Array(width * 4);
    for (let row = 0; row < height; row++) {
      if (
        width >= 8 &&
        bytes[offset] === 2 &&
        bytes[offset + 1] === 2 &&
        (bytes[offset + 2] ?? 128) < 128
      ) {
        byte();
        byte();
        if (byte() * 256 + byte() !== width) throw Error('HDR scanline width mismatch');
        for (let c = 0; c < 4; c++) {
          let x = 0;
          while (x < width) {
            const packet = byte();
            const count = packet > 128 ? packet - 128 : packet;
            if (count === 0 || x + count > width) throw Error('Invalid HDR channel packet');
            if (packet > 128) {
              const value = byte();
              for (let end = x + count; x < end; x++) scanline[x * 4 + c] = value;
            } else {
              for (let end = x + count; x < end; x++) scanline[x * 4 + c] = byte();
            }
          }
        }
      } else {
        let x = 0;
        let shift = 0;
        while (x < width) {
          const r = byte();
          const g = byte();
          const b = byte();
          const e = byte();
          if (r === 1 && g === 1 && b === 1) {
            if (x === 0 || shift > 24) throw Error('Invalid legacy HDR repeat');
            const count = e * 2 ** shift;
            if (x + count > width) throw Error('Legacy HDR repeat overflow');
            for (let end = x + count; x < end; x++) scanline.copyWithin(x * 4, (x - 1) * 4, x * 4);
            shift += 8;
          } else {
            scanline.set([r, g, b, e], x++ * 4);
            shift = 0;
          }
        }
      }
      const y = resolution[1] === '-' ? row : height - 1 - row;
      for (let column = 0; column < width; column++) {
        const x = resolution[3] === '+' ? column : width - 1 - column;
        const exponent = scanline[column * 4 + 3] as number;
        for (let c = 0; c < 3; c++) {
          const value =
            exponent === 0
              ? 0
              : (((scanline[column * 4 + c] as number) + 0.5) * 2 ** (exponent - 136)) /
                (divisors[c] as number);
          if (!Number.isFinite(value) || value > 1e6) throw Error('HDR radiance exceeds 1000000');
          pixels[(y * width + x) * 3 + c] = value;
        }
      }
    }
    if (offset !== bytes.length) throw Error('Trailing HDR pixel data');
    return { ok: true, value: { width, height, pixels }, diagnostics: [] };
  } catch (error) {
    return {
      ok: false,
      value: null,
      diagnostics: [
        { code: 'API-E007', message: error instanceof Error ? error.message : String(error) },
      ],
    };
  }
}
