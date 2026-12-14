import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export type Owner = 'modeler-v2' | 'webapp';
export type AuditMode = Owner | 'workspace';
export interface AuditOptions {
  readonly libraryRoot: string;
  readonly webappRoot?: string;
  readonly mode: AuditMode;
}
interface Evidence {
  readonly owner: Owner;
  readonly path: string;
}
interface Requirement {
  readonly id: string;
  readonly spec: string;
  readonly status: string;
  owner: Owner;
  readonly tests: Evidence[];
}
export interface AuditResult {
  readonly mode: AuditMode;
  readonly requirements: readonly Requirement[];
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
  readonly covered: number;
  readonly external: number;
}
const declaration =
  /^\s*-\s+\*\*([A-Z][A-Z0-9]{1,9}-R\d{3})\*\*\s+\((?:MUST NOT|SHOULD NOT|MUST|SHOULD|MAY)\)/gm;
const tag = /\[([A-Z][A-Z0-9]{1,9}-R\d{3})\]/g;
const tested = new Set(['Implemented', 'Verified']);
const inactive = new Set(['Deferred', 'Superseded']);

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
function walk(directory: string): string[] {
  return readdirSync(directory)
    .sort()
    .flatMap((name) => {
      const full = join(directory, name);
      return statSync(full).isDirectory() ? walk(full).map((child) => `${name}/${child}`) : [name];
    });
}

export function auditTraceability(options: AuditOptions): AuditResult {
  const problems: string[] = [];
  const warnings: string[] = [];
  const requirements = new Map<string, Requirement>();
  const specDir = join(options.libraryRoot, 'spec');
  try {
    for (const file of readdirSync(specDir)
      .filter((name) => /^\d{4}-.+\.md$/.test(name))
      .sort()) {
      const source = readFileSync(join(specDir, file), 'utf8');
      const status = /^status:\s*(.+)$/m.exec(source)?.[1]?.trim() ?? 'Unknown';
      for (const id of new Set([...source.matchAll(declaration)].map((match) => match[1]))) {
        if (!id) continue;
        const existing = requirements.get(id);
        if (existing) problems.push(`duplicate requirement ${id} in ${file} and ${existing.spec}`);
        else requirements.set(id, { id, spec: file, status, owner: 'modeler-v2', tests: [] });
      }
    }
  } catch (error) {
    problems.push(`Cannot read registry ${specDir}: ${message(error)}`);
  }
  const ownershipPath = join(specDir, 'test-ownership.json');
  try {
    const value: unknown = JSON.parse(readFileSync(ownershipPath, 'utf8'));
    if (
      !value ||
      typeof value !== 'object' ||
      !('version' in value) ||
      value.version !== 1 ||
      !('webapp' in value) ||
      !Array.isArray(value.webapp) ||
      Object.keys(value).some((key) => key !== 'version' && key !== 'webapp')
    ) {
      throw Error('Expected exactly {version: 1, webapp: string[]}');
    }
    const seen = new Set<string>();
    for (const id of value.webapp) {
      if (typeof id !== 'string' || !/^[A-Z][A-Z0-9]{1,9}-R\d{3}$/.test(id))
        throw Error(`Invalid requirement ID ${String(id)}`);
      if (seen.has(id)) problems.push(`duplicate ownership assignment ${id} in ${ownershipPath}`);
      seen.add(id);
      const requirement = requirements.get(id);
      if (!requirement) problems.push(`unknown ownership requirement ${id} in ${ownershipPath}`);
      else requirement.owner = 'webapp';
    }
  } catch (error) {
    problems.push(`Invalid ownership ${ownershipPath}: ${message(error)}`);
  }
  const owners: readonly Owner[] =
    options.mode === 'workspace' ? ['modeler-v2', 'webapp'] : [options.mode];
  for (const owner of owners) {
    const root = owner === 'modeler-v2' ? options.libraryRoot : options.webappRoot;
    if (!root) {
      problems.push(`Missing ${owner} test root`);
      continue;
    }
    const testDir = join(root, 'test');
    try {
      for (const file of walk(testDir).filter((name) => /\.test\.(?:ts|mjs)$/.test(name))) {
        const path = `${owner === 'webapp' ? 'modeler-playground' : owner}/test/${file}`;
        const source = readFileSync(join(testDir, file), 'utf8');
        for (const id of new Set([...source.matchAll(tag)].map((match) => match[1]))) {
          if (!id) continue;
          const requirement = requirements.get(id);
          if (!requirement) problems.push(`orphan test tag [${id}] in ${path}`);
          else requirement.tests.push({ owner, path });
        }
      }
    } catch (error) {
      problems.push(`Cannot read ${owner} tests ${testDir}: ${message(error)}`);
    }
  }
  const ordered = [...requirements.values()].sort((a, b) => a.id.localeCompare(b.id));
  let covered = 0;
  let external = 0;
  for (const requirement of ordered) {
    requirement.tests.sort((a, b) => a.path.localeCompare(b.path));
    if (!owners.includes(requirement.owner)) {
      external++;
      continue;
    }
    if (requirement.tests.some((test) => test.owner === requirement.owner)) covered++;
    else if (tested.has(requirement.status))
      problems.push(
        `untested requirement ${requirement.id} (${requirement.spec}, ${requirement.status}, owner ${requirement.owner})`,
      );
    else if (!inactive.has(requirement.status))
      warnings.push(
        `${requirement.id} (${requirement.spec}, owner ${requirement.owner}) has no tagged test yet`,
      );
  }
  return { mode: options.mode, requirements: ordered, problems, warnings, covered, external };
}

export function renderMatrix(result: AuditResult): string {
  const lines = [
    '# Traceability Matrix',
    '',
    '> Generated by `scripts/traceability.ts`. Do not edit by hand.',
    `> Audit: ${result.mode}. Static tags identify evidence locations, not executed tests.`,
    '',
    '| Requirement | Spec | Status | Owner | Tests |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const requirement of result.requirements) {
    if (result.mode === 'webapp' && requirement.owner !== 'webapp' && !requirement.tests.length)
      continue;
    const external = result.mode !== 'workspace' && requirement.owner !== result.mode;
    const tests = requirement.tests.map((test) => `\`${test.path}\``).join('<br>');
    const cell = external
      ? `${tests ? `${tests}<br>` : ''}External ownership; not audited`
      : tests || '—';
    lines.push(
      `| ${requirement.id} | ${requirement.spec} | ${requirement.status} | ${requirement.owner} | ${cell} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
