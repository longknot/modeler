import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type AuditMode, auditTraceability, renderMatrix } from './traceability-core.js';

const libraryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const webappRoot = resolve(libraryRoot, '../modeler-playground');
const args = process.argv.slice(2);
const warnOnly = args.includes('--warn-only');
const flags = args.filter((arg) => arg !== '--warn-only');
let mode: AuditMode = 'modeler-v2';
if (flags.length === 1 && flags[0] === '--workspace') mode = 'workspace';
else if (flags.length === 2 && flags[0] === '--project' && flags[1] === 'webapp') mode = 'webapp';
else if (flags.length) {
  process.stderr.write('Usage: traceability.ts [--project webapp | --workspace] [--warn-only]\n');
  process.exit(1);
}
const result = auditTraceability({ libraryRoot, webappRoot, mode });
const output =
  mode === 'webapp'
    ? join(webappRoot, 'test/TRACEABILITY.md')
    : join(
        libraryRoot,
        'spec',
        mode === 'workspace' ? 'TRACEABILITY-WORKSPACE.md' : 'TRACEABILITY.md',
      );
for (const warning of result.warnings) process.stderr.write(`[traceability] warning: ${warning}\n`);
for (const problem of result.problems) process.stderr.write(`[traceability] ${problem}\n`);
if (result.problems.length && !warnOnly) process.exit(1);
writeFileSync(output, renderMatrix(result), 'utf8');
process.stdout.write(
  `[traceability] ${mode}: ${result.requirements.length - result.external} owned requirements, ${result.covered} covered; ${result.external} externally owned (not audited). Wrote ${output}.\n`,
);
