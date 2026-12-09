// Node-only fixture generator. Wrap existing OS font data; no font is distributed.
import { deflateSync } from 'node:zlib';
export function toWoff(ttf) {
  const count = ttf.readUInt16BE(4);
  const tables = [];
  let length = 44 + count * 20;
  let sfnt = 12 + count * 16;
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    const offset = ttf.readUInt32BE(at + 8);
    const size = ttf.readUInt32BE(at + 12);
    const raw = ttf.subarray(offset, offset + size);
    const compressed = deflateSync(raw);
    const data = compressed.length < raw.length ? compressed : raw;
    tables.push({
      tag: ttf.readUInt32BE(at),
      checksum: ttf.readUInt32BE(at + 4),
      size,
      data,
      offset: length,
    });
    length += (data.length + 3) & ~3;
    sfnt += (size + 3) & ~3;
  }
  const out = Buffer.alloc(length);
  out.write('wOFF');
  out.writeUInt32BE(ttf.readUInt32BE(0), 4);
  out.writeUInt32BE(length, 8);
  out.writeUInt16BE(count, 12);
  out.writeUInt32BE(sfnt, 16);
  out.writeUInt16BE(1, 20);
  tables.forEach((t, i) => {
    const at = 44 + i * 20;
    [t.tag, t.offset, t.data.length, t.size, t.checksum].forEach((v, j) =>
      out.writeUInt32BE(v, at + j * 4),
    );
    t.data.copy(out, t.offset);
  });
  return out;
}
