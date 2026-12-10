import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Manifest {
  readonly type?: string;
  readonly main?: string;
  readonly module?: string;
  readonly types?: string;
  readonly exports?: Record<string, Record<string, string>>;
}

const manifest = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as Manifest;

describe('public api packaging', () => {
  it('[API-R006] is ESM-first with declarations and no CommonJS-only entry', () => {
    expect(manifest.type).toBe('module');
    expect(manifest.main).toMatch(/\.m?js$/);
    expect(manifest.module).toMatch(/\.m?js$/);
    expect(manifest.types).toMatch(/\.d\.ts$/);
    for (const entry of Object.values(manifest.exports ?? {})) {
      expect(entry.import).toMatch(/\.m?js$/);
      expect(entry.types).toMatch(/\.d\.ts$/);
      expect(entry.require).toBeUndefined();
    }
  });
});

it('[API-R033] keeps scoped package identity consistent with lockfile and consumer imports', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(
    readFileSync(new URL('../../../package-lock.json', import.meta.url), 'utf8'),
  );
  expect(pkg.name).toBe('@longknot/modeler');
  expect(lock.name).toBe(pkg.name);
  expect(lock.packages[''].name).toBe(pkg.name);
  const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
  const imports = [...readme.matchAll(/from ['"]([^'"]+)['"]/g)].map((match) => match[1]);
  expect(imports.length).toBeGreaterThan(0);
  for (const name of imports) {
    expect(name === pkg.name || name?.startsWith(`${pkg.name}/`), name).toBe(true);
  }
  expect(readme).toContain(`is \`${pkg.name}\``);
});
