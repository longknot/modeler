import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

it('[API-R034] configures a public npm release with repository metadata and fresh prepack build', () => {
  const pkg = JSON.parse(read('package.json'));
  expect(pkg.name).toBe('@longknot/modeler');
  expect(pkg.private).not.toBe(true);
  expect(pkg.publishConfig).toEqual({ access: 'public', registry: 'https://registry.npmjs.org/' });
  expect(pkg.repository).toEqual({
    type: 'git',
    url: 'git+https://github.com/longknot/modeler.git',
  });
  expect(pkg.homepage).toBe('https://longknot.github.io/modeler-docs/');
  expect(pkg.bugs).toEqual({ url: 'https://github.com/longknot/modeler/issues' });
  expect(pkg.scripts.prepack).toBe('npm run build');
});

it('[API-R035] generates byte-identical browser scripts, CDN defaults and bundled notices', () => {
  const dist = mkdtempSync(join(tmpdir(), 'modeler-package-assets-'));
  try {
    const code = 'globalThis.Modeler = {};\n//# sourceMappingURL=modeler.umd.cjs.map\n';
    writeFileSync(join(dist, 'modeler.umd.cjs'), code);
    writeFileSync(join(dist, 'modeler.umd.cjs.map'), '{}');
    execFileSync(process.execPath, ['scripts/prepare-package.mjs', dist]);
    for (const file of ['modeler.js', 'modeler.umd.js', 'modeler.umd.cjs']) {
      expect(readFileSync(join(dist, file), 'utf8')).toBe(code);
    }
    expect(readFileSync(join(dist, 'modeler.umd.cjs.map'), 'utf8')).toBe('{}');
    const notices = readFileSync(join(dist, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
    for (const name of ['earcut', '@fredli74/typr']) {
      const dep = JSON.parse(read(`node_modules/${name}/package.json`));
      expect(notices).toContain(`${name}@${dep.version}`);
      expect(notices).toContain(read(`node_modules/${name}/LICENSE`).trim());
    }
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    for (const name of ['polygon-clipping', 'splaytree', 'robust-predicates']) {
      expect(notices).not.toContain(name);
      expect(pkg.dependencies).not.toHaveProperty(name);
      expect(pkg.devDependencies).not.toHaveProperty(name);
      expect(Object.keys(lock.packages).some((key) => key.endsWith(`node_modules/${name}`))).toBe(
        false,
      );
    }
    expect(pkg.jsdelivr).toBe('./dist/modeler.js');
    expect(pkg.unpkg).toBe(pkg.jsdelivr);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

it('[API-R036] exposes the explicit packed-consumer verification command', () => {
  const pkg = JSON.parse(read('package.json'));
  expect(pkg.scripts['test:package']).toBe('node scripts/verify-package.mjs');
  // The actual install/type/browser assertions run through this explicit command
  // after building; ordinary unit tests do not require registry access or a GPU.
});
