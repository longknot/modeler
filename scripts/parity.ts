import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const legacyRoot = resolve(root, '..', 'modeler');
const legacyBuild = join(legacyRoot, 'js', 'modeler.js');
const fixtures = join(root, 'test', 'fixtures', 'reference', 'legacy-models');
const strict = process.argv.includes('--strict');

const issues: string[] = [];

if (!existsSync(legacyRoot)) issues.push(`legacy project not found at ${legacyRoot}`);
if (!existsSync(legacyBuild)) issues.push(`legacy build not found at ${legacyBuild}`);

const models = existsSync(fixtures)
  ? readdirSync(fixtures).filter((file) => file.endsWith('.mdg'))
  : [];

if (models.length === 0) issues.push(`no reference models in ${fixtures}`);

if (issues.length > 0) {
  for (const issue of issues) process.stderr.write(`[parity] ${issue}\n`);
  if (strict) process.exit(1);
  process.stdout.write('[parity] stub: prerequisites missing; skipping (non-strict).\n');
  process.exit(0);
}

process.stdout.write(
  `[parity] stub: legacy build present, ${models.length} reference model(s) available.\n`,
);
process.stdout.write(
  '[parity] TODO(phase 2): launch Playwright, export STL/PNG from legacy, compare structurally.\n',
);
process.stdout.write('[parity] No comparisons are performed yet.\n');
