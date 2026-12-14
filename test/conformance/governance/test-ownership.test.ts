import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, it } from 'vitest';
import { auditTraceability, renderMatrix } from '../../../scripts/traceability-core.js';

const fixtureTag = (id: string) => `[${id}]`;
const temporary: string[] = [];
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true });
});
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'modeler-test-ownership-'));
  temporary.push(root);
  const libraryRoot = join(root, 'modeler-v2');
  const webappRoot = join(root, 'modeler-playground');
  for (const directory of ['modeler-v2/spec', 'modeler-v2/test', 'modeler-playground/test'])
    mkdirSync(join(root, directory), { recursive: true });
  const put = (path: string, value: string) => writeFileSync(join(root, path), value);
  put(
    'modeler-v2/spec/0010-example.md',
    'status: Verified\n- **API-R001** (MUST) Engine.\n- **RND-R001** (MUST) Wrapper.\n',
  );
  put('modeler-v2/spec/test-ownership.json', JSON.stringify({ version: 1, webapp: ['RND-R001'] }));
  put('modeler-v2/test/engine.test.ts', `it('${fixtureTag('API-R001')} engine', () => {});`);
  put(
    'modeler-playground/test/wrapper.test.mjs',
    `test('${fixtureTag('RND-R001')} wrapper', () => {});`,
  );
  return { libraryRoot, webappRoot, put };
}
it('[GOV-R001] [GOV-R003] audits the library with no sibling checkout and labels external ownership honestly', () => {
  const f = fixture();
  rmSync(f.webappRoot, { recursive: true });
  const result = auditTraceability({ ...f, mode: 'modeler-v2' });
  expect(result.problems).toEqual([]);
  expect(result.covered).toBe(1);
  expect(result.external).toBe(1);
  expect(renderMatrix(result)).toContain('External ownership; not audited');
  expect(auditTraceability({ ...f, mode: 'workspace' }).problems.join('\n')).toMatch(
    /webapp.*test/,
  );
});
it('[GOV-R002] [GOV-R003] supplemental tags cannot replace designated-owner evidence', () => {
  const f = fixture();
  f.put(
    'modeler-playground/test/wrapper.test.mjs',
    `test('${fixtureTag('API-R001')} supplemental', () => {});`,
  );
  const result = auditTraceability({ ...f, mode: 'workspace' });
  expect(result.problems.join('\n')).toContain('RND-R001');
  expect(result.covered).toBe(1);
  f.put(
    'modeler-playground/test/wrapper.test.mjs',
    `test('${fixtureTag('RND-R001')} owned', () => {}); test('${fixtureTag('API-R001')} supplemental', () => {});`,
  );
  f.put('modeler-v2/test/engine.test.ts', '');
  expect(auditTraceability({ ...f, mode: 'workspace' }).problems.join('\n')).toContain('API-R001');
});
it('[GOV-R003] [GOV-R004] enforces webapp mjs evidence, orphan tags and required roots', () => {
  const f = fixture();
  expect(auditTraceability({ ...f, mode: 'webapp' }).problems).toEqual([]);
  const orphan = `[${'RND'}-R999]`;
  f.put('modeler-playground/test/wrapper.test.mjs', `test('${orphan} orphan', () => {});`);
  const problems = auditTraceability({ ...f, mode: 'webapp' }).problems.join('\n');
  expect(problems).toContain(`orphan test tag ${orphan}`);
  expect(problems).toContain('untested requirement RND-R001');
  rmSync(f.webappRoot, { recursive: true });
  expect(auditTraceability({ ...f, mode: 'webapp' }).problems.join('\n')).toContain('test');
  rmSync(join(f.libraryRoot, 'spec'), { recursive: true });
  expect(auditTraceability({ ...f, mode: 'webapp' }).problems.join('\n')).toContain('spec');
});
it('[GOV-R002] [GOV-R004] rejects malformed, duplicate and unknown ownership instead of exempting requirements', () => {
  const f = fixture();
  for (const value of [
    '{',
    JSON.stringify({ version: 2, webapp: [] }),
    JSON.stringify({ version: 1, webapp: ['RND-R001', 'RND-R001'] }),
    JSON.stringify({ version: 1, webapp: ['RND-R999'] }),
    JSON.stringify({ version: 1, webapp: [1] }),
    JSON.stringify({ version: 1, webapp: [], other: [] }),
    JSON.stringify({ version: 1 }),
    'null',
  ]) {
    f.put('modeler-v2/spec/test-ownership.json', value);
    expect(auditTraceability({ ...f, mode: 'workspace' }).problems.length, value).toBeGreaterThan(
      0,
    );
  }
  rmSync(join(f.libraryRoot, 'spec/test-ownership.json'));
  expect(auditTraceability({ ...f, mode: 'modeler-v2' }).problems.length).toBeGreaterThan(0);
});
it('[GOV-R003] preserves Approved warnings, inactive exemptions and duplicate-spec failures', () => {
  const f = fixture();
  f.put('modeler-v2/spec/0020-approved.md', 'status: Approved\n- **API-R002** (MUST) Future.\n');
  for (const [index, status] of ['Draft', 'Deferred', 'Superseded'].entries())
    f.put(
      `modeler-v2/spec/003${index}-inactive.md`,
      `status: ${status}\n- **API-R00${index + 3}** (MUST) Inactive.\n`,
    );
  const result = auditTraceability({ ...f, mode: 'modeler-v2' });
  expect(result.problems).toEqual([]);
  expect(result.warnings).toHaveLength(2);
  expect(result.warnings.join('\n')).toContain('API-R002');
  expect(result.warnings.join('\n')).toContain('API-R003');
  f.put(
    'modeler-v2/spec/0090-duplicate.md',
    'status: Verified\n- **API-R001** (MUST) Duplicate.\n',
  );
  expect(auditTraceability({ ...f, mode: 'workspace' }).problems.join('\n')).toContain(
    'duplicate requirement API-R001',
  );
});
it('[GOV-R004] emits deterministic owner-labeled actual paths in separate reports', () => {
  const f = fixture();
  const result = auditTraceability({ ...f, mode: 'workspace' });
  expect(result.problems).toEqual([]);
  expect(result.covered).toBe(2);
  const matrix = renderMatrix(result);
  expect(matrix).toContain('modeler-v2/test/engine.test.ts');
  expect(matrix).toContain('modeler-playground/test/wrapper.test.mjs');
  expect(matrix).toContain('| Owner |');
  expect(renderMatrix(auditTraceability({ ...f, mode: 'workspace' }))).toBe(matrix);
});
it('[GOV-R001] keeps library executable tests and browser imports independent of sibling wrapper files', () => {
  const root = new URL('../../../', import.meta.url);
  function inspect(directory: URL) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory);
      if (entry.isDirectory()) inspect(file);
      else if (/\.(?:ts|mjs)$/.test(entry.name) && file.href !== import.meta.url) {
        expect(readFileSync(file, 'utf8'), file.pathname).not.toMatch(
          /(?:\.\.\/)+(?:webapp|modeler-playground)\//,
        );
      }
    }
  }
  inspect(new URL('test/', root));
  for (const file of ['scripts/browser-session.mjs', 'scripts/browser-session.d.mts'])
    expect(readFileSync(new URL(file, root), 'utf8')).not.toMatch(
      /(?:webapp|modeler-playground)\/node_modules/,
    );
});

it('[GOV-R003] [GOV-R004] CLI gates fail nonzero and keep local and combined evidence reports separate', () => {
  const f = fixture();
  mkdirSync(join(f.libraryRoot, 'scripts'));
  for (const name of ['traceability.ts', 'traceability-core.ts'])
    cpSync(
      new URL(`../../../scripts/${name}`, import.meta.url),
      join(f.libraryRoot, 'scripts', name),
    );
  const loader = fileURLToPath(
    new URL('../../../node_modules/tsx/dist/loader.mjs', import.meta.url),
  );
  function run(...args: string[]) {
    return spawnSync(
      process.execPath,
      ['--import', loader, join(f.libraryRoot, 'scripts/traceability.ts'), ...args],
      { encoding: 'utf8' },
    );
  }
  expect(run().status).toBe(0);
  const local = readFileSync(join(f.libraryRoot, 'spec/TRACEABILITY.md'), 'utf8');
  expect(run('--project', 'webapp').status).toBe(0);
  expect(readFileSync(join(f.webappRoot, 'test/TRACEABILITY.md'), 'utf8')).toContain(
    'wrapper.test.mjs',
  );
  expect(run('--workspace').status).toBe(0);
  expect(readFileSync(join(f.libraryRoot, 'spec/TRACEABILITY-WORKSPACE.md'), 'utf8')).toContain(
    'wrapper.test.mjs',
  );
  expect(readFileSync(join(f.libraryRoot, 'spec/TRACEABILITY.md'), 'utf8')).toBe(local);
  f.put('modeler-playground/test/wrapper.test.mjs', '');
  expect(run('--project', 'webapp').status).toBe(1);
  expect(run('--workspace').status).toBe(1);
  rmSync(f.webappRoot, { recursive: true });
  mkdirSync(join(f.libraryRoot, '../webapp/test'), { recursive: true });
  f.put('webapp/test/stale.test.mjs', `test('${fixtureTag('RND-R001')} stale', () => {});`);
  expect(run().status).toBe(0);
  expect(run('--project', 'webapp').status).toBe(1);
  expect(run('--workspace').status).toBe(1);
  expect(run('--unknown').status).toBe(1);
});

it('[GOV-R004] generated local and workspace reports cannot be mistaken for specifications', () => {
  const f = fixture();
  mkdirSync(join(f.libraryRoot, 'scripts'));
  cpSync(
    new URL('../../../scripts/spec-lint.ts', import.meta.url),
    join(f.libraryRoot, 'scripts/spec-lint.ts'),
  );
  cpSync(
    new URL('../../../spec/0790-test-ownership.md', import.meta.url),
    join(f.libraryRoot, 'spec/0010-example.md'),
  );
  for (const name of ['TRACEABILITY.md', 'TRACEABILITY-WORKSPACE.md'])
    f.put(`modeler-v2/spec/${name}`, '# Generated report, without spec metadata');
  const loader = fileURLToPath(
    new URL('../../../node_modules/tsx/dist/loader.mjs', import.meta.url),
  );
  const result = spawnSync(
    process.execPath,
    ['--import', loader, join(f.libraryRoot, 'scripts/spec-lint.ts')],
    { encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
});
it('[GOV-R002] synthetic governance fixtures do not supply coverage for real engine or wrapper requirements', () => {
  const source = readFileSync(new URL('./test-ownership.test.ts', import.meta.url), 'utf8');
  expect(source).not.toMatch(/\[(?:API|RND)-R\d{3}\]/);
});
