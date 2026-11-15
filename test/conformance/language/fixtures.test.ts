import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { parseOk } from '../../helpers.js';

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../fixtures/models');

const fixtures = [
  ['lang-rule-weights.mdg', '[LANG-R003]'],
  ['lang-transforms.mdg', '[LANG-R007]'],
  ['lang-directives.mdg', '[LANG-R004]'],
  ['lang-rule-references.mdg', '[LANG-R013]'],
] as const;

describe('model fixtures', () => {
  for (const [fixture, tag] of fixtures) {
    it(`${tag} parses fixture ${fixture}`, () => {
      const source = readFileSync(join(fixturesDir, fixture), 'utf8');
      expect(parseOk(source)).toMatchSnapshot();
    });
  }
});
