import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('../../../', import.meta.url).pathname;

function sourceFiles(directory: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('public api editor separation', () => {
  it('[API-R011] ships no editor module or editor subpath', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      readonly exports?: Record<string, unknown>;
    };
    const subpaths = Object.keys(manifest.exports ?? {});
    expect(subpaths.some((path) => path.toLowerCase().includes('editor'))).toBe(false);
    const files = sourceFiles(join(root, 'src'));
    expect(files.some((file) => file.toLowerCase().includes('editor'))).toBe(false);
  });
});
