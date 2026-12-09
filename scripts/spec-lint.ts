import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const specDir = join(root, 'spec');

const REQUIRED_HEADINGS = [
  'Summary',
  'Motivation',
  'Goals and Non-goals',
  'Terminology',
  'Requirements',
  'Grammar and Interface',
  'Semantics',
  'IR Mapping',
  'Errors and Edge Cases',
  'Acceptance Criteria',
  'Test Plan',
  'Parity Notes',
  'Open Questions',
  'Changelog',
] as const;

const REQUIRED_META = ['id', 'title', 'status', 'owners', 'created', 'updated'] as const;

const VALID_STATUS = new Set([
  'Draft',
  'In review',
  'Approved',
  'Implemented',
  'Verified',
  'Superseded',
  'Deferred',
]);

const REQ_DECL_RE =
  /^\s*-\s+\*\*([A-Z][A-Z0-9]{1,9}-R\d{3})\*\*\s+\((?:MUST NOT|SHOULD NOT|MUST|SHOULD|MAY)\)/gm;

interface Problem {
  readonly file: string;
  readonly message: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const problems: Problem[] = [];
const seen = new Map<string, string>();

const files = readdirSync(specDir)
  .filter(
    (file) =>
      file.endsWith('.md') &&
      file !== '_template.md' &&
      file !== 'TRACEABILITY.md' &&
      file !== 'TRACEABILITY-WORKSPACE.md',
  )
  .sort();

for (const file of files) {
  const text = readFileSync(join(specDir, file), 'utf8');

  for (const key of REQUIRED_META) {
    if (!new RegExp(`^${key}:\\s*\\S`, 'm').test(text)) {
      problems.push({ file, message: `missing metadata key "${key}"` });
    }
  }

  const status = /^status:\s*(.+)$/m.exec(text)?.[1]?.trim();
  if (status !== undefined && !VALID_STATUS.has(status)) {
    problems.push({ file, message: `invalid status "${status}"` });
  }

  for (const heading of REQUIRED_HEADINGS) {
    if (!new RegExp(`^## ${escapeRegExp(heading)}\\s*$`, 'm').test(text)) {
      problems.push({ file, message: `missing required heading "## ${heading}"` });
    }
  }

  const ids = new Set<string>();
  for (const match of text.matchAll(REQ_DECL_RE)) {
    const id = match[1];
    if (id !== undefined) ids.add(id);
  }
  for (const id of [...ids].sort()) {
    const existing = seen.get(id);
    if (existing !== undefined) {
      problems.push({ file, message: `duplicate requirement id ${id} (also in ${existing})` });
    } else {
      seen.set(id, file);
    }
  }
}

if (problems.length > 0) {
  process.stderr.write(`[spec-lint] ${problems.length} problem(s):\n`);
  for (const problem of problems) {
    process.stderr.write(`  spec/${problem.file}: ${problem.message}\n`);
  }
  process.exit(1);
}

process.stdout.write(`[spec-lint] OK — ${files.length} spec(s), ${seen.size} requirement id(s).\n`);
