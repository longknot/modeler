import { describe, expect, it } from 'vitest';

import { parseFail } from '../../helpers.js';
import { lowerFail, lowerOk } from './helpers.js';

describe('parameter references', () => {
  it('[PARAM-R006] resolves references in rule weights, transforms, and directives', () => {
    const source = `
      param float size = 1
      param float angle = 90
      param float seconds = 30
      param float weight = 2
      startshape R
      duration $seconds
      rule R $weight { x $size rx $angle d }
    `;
    const result = lowerOk(source, {
      params: { size: 4, angle: 45, seconds: 12, weight: 3 },
    });

    expect(result.document.scene.settings.duration).toBe(12);
    const rule = result.document.scene.rules[0];
    expect(rule?.weight).toBe(3);
    expect(rule?.body.items[0]).toMatchObject({ kind: 'transform', key: 'x', value: 4 });
    expect(rule?.body.items[1]).toMatchObject({ kind: 'transform', key: 'rx' });
    expect(rule?.body.items[1]?.kind === 'transform' ? rule.body.items[1].value : null).toBeCloseTo(
      Math.PI / 4,
    );
  });

  it('[PARAM-R006] reports unknown and non-numeric references', () => {
    expect(lowerFail('rule R { x $missing }').code).toBe('PARAM-E003');
    expect(lowerFail('param bool on = true\nrule R { x $on }').code).toBe('PARAM-E002');
    expect(lowerFail('param enum style = fast { fast, slow }\nduration $style').code).toBe(
      'PARAM-E002',
    );
  });

  it('[PARAM-R006] rejects references outside numeric slots', () => {
    expect(parseFail('startshape $name').code).toBe('LANG-E013');
    expect(parseFail('uniform $u 1 2 3').code).toBe('LANG-E013');
    expect(parseFail('isosurface S { xyz $a 1 2 }').code).toBe('LANG-E013');
    expect(parseFail('isosurface S { function { $a } }').code).toBe('EXPR-E001');
  });

  it('[PARAM-R006] does not accept signed references', () => {
    expect(parseFail('rule R { x -$size }').code).toBe('LANG-E014');
  });

  it('[PARAM-R006] applies directive numeric constraints after resolution', () => {
    expect(lowerFail('param float h = 1.5\nhashsize $h').code).toBe('LANG-E013');
    expect(lowerFail('param float c = 0\ncellsize $c').code).toBe('LANG-E013');
  });
});
