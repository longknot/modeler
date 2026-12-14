import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const root = realpathSync(fileURLToPath(new URL('../../../', import.meta.url)));

function localFile(path: string) {
  const file = join(root, path);
  expect(lstatSync(file).isFile(), path).toBe(true);
  expect(realpathSync(file), path).toBe(file);
  return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
}

function instruction(path: string) {
  const source = localFile(`.opencode/${path}`);
  const [header = '', body = ''] = source.split('\n---\n', 2);
  expect(header, path).toMatch(/^---\n/);
  expect(header, path).toMatch(/^description: \S/m);
  expect(body.trim(), path).toBeTruthy();
  return { header, body };
}

it('[GOV-R011] ships the registered development skills inside the library checkout', () => {
  const guide = localFile('AGENTS.md');
  for (const name of [
    'spec-driven-development',
    'spec-authoring',
    'conformance-testing',
    'language-grammar',
    'parameters-and-modules',
    'evaluator-and-ir',
    'animation-timeline',
    'geometry-drawables',
    'webgl2-renderer',
    'isosurfaces-marchingcubes',
    'export-stl-png',
    'modeler-video',
    'legacy-parity',
    'preprocessor',
  ]) {
    expect(guide).toContain(`\`${name}\``);
    const { header } = instruction(`skills/${name}/SKILL.md`);
    expect(header.split('\n')).toContain(`name: ${name}`);
  }
});

it('[GOV-R012] keeps the library commands and read-only review agents usable without a parent checkout', () => {
  for (const [command, agent] of Object.entries({
    'adr-new': 'build',
    'spec-new': 'build',
    'spec-lint': 'build',
    implement: 'build',
    verify: 'build',
    plan: 'plan',
    'spec-review': 'spec-reviewer',
  })) {
    const { header, body } = instruction(`command/${command}.md`);
    expect(header.split('\n')).toContain(`agent: ${agent}`);
    expect(body).toMatch(/library root/i);
    expect(body).not.toMatch(/modeler-v2\/(?:\$ARGUMENTS|spec\/|adr\/)/);
  }
  for (const name of ['spec-reviewer', 'conformance-reviewer', 'legacy-analyst']) {
    const { header } = instruction(`agent/${name}.md`);
    expect(header).toMatch(/^mode: subagent$/m);
    expect(header).toMatch(/^permission:\n {2}edit: deny\n {2}bash: ask$/m);
  }
});
