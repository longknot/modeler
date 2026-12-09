import { describe, expect, it } from 'vitest';

import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { sampleDocument } from './helpers.js';

const frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [0, 0, 0, 0],
  weight: [0, 0, 0, 0],
};

const profile = {
  points: [
    {
      position: [1, 0, 0],
      normal: [0, 0, 1],
      color: [0, 0, 0, 0],
      weight: [0, 0, 0, 0],
    },
    {
      position: [0, 1, 0],
      normal: [0, 0, 1],
      color: [0, 0, 0, 0],
      weight: [0, 0, 0, 0],
    },
  ],
  closed: false,
  cap: false,
};

function documentWithCommand(command: unknown, base = sampleDocument()) {
  const document = base;
  const rule = document.scene.rules[0];
  if (rule === undefined) throw new Error('missing sample rule');
  return {
    ...document,
    scene: {
      ...document.scene,
      rules: [
        {
          ...rule,
          body: { kind: 'shape', items: [command] },
        },
        ...document.scene.rules.slice(1),
      ],
    },
  };
}

describe('multiple line profile IR', () => {
  it('[IR-R031] preserves selectors through lowering and evaluates named profiles', () => {
    const source = `
      startshape START
      rule START { LINETO(ROUND) { x 1 } }
      rule ROUND { VERTEX { x 1 } VERTEX { y 1 } }
    `;
    const parsed = parse(source);
    if (!parsed.ok) throw new Error(`parse failed: ${parsed.diagnostics[0]?.code}`);
    const lowered = lowerProgram(parsed.ast, source);
    if (!lowered.ok) throw new Error(`lowering failed: ${lowered.diagnostics[0]?.code}`);
    const rule = lowered.document.scene.rules.find((entry) => entry.name === 'START');
    expect(rule?.body.items[0]).toMatchObject({
      kind: 'command',
      name: 'LINETO',
      profile: 'ROUND',
    });

    const stream = validateCommandStream({
      irVersion: 1,
      commands: [
        {
          kind: 'segment',
          from: frame,
          to: frame,
          command: 'LINETO',
          profile: 'ROUND',
        },
      ],
      lineProfiles: { ROUND: profile },
    });
    expect(stream.ok).toBe(true);
  });

  it('[IR-R032] rejects invalid invocation and segment profile fields', () => {
    const misplacedInvocation = validateDocument(
      documentWithCommand({ kind: 'command', name: 'SLINETO', body: null, profile: 'ROUND' }),
    );
    expect(misplacedInvocation.ok).toBe(false);
    if (!misplacedInvocation.ok) {
      expect(misplacedInvocation.diagnostics[0]?.code).toBe('IR-E002');
      expect(misplacedInvocation.diagnostics[0]?.path).toContain('profile');
    }

    const document = sampleDocument();
    const shadowed = {
      ...document,
      scene: {
        ...document.scene,
        settings: {
          ...document.scene.settings,
          isosurfaces: [
            ...document.scene.settings.isosurfaces,
            {
              kind: 'isosurface' as const,
              name: 'LINETO',
              properties: [
                {
                  kind: 'axis-range' as const,
                  axis: 'xyz' as const,
                  min: -1,
                  max: 1,
                  resolution: 2,
                },
              ],
            },
          ],
        },
      },
    };
    const shadowedInvocation = validateDocument(
      documentWithCommand(
        { kind: 'command', name: 'LINETO', body: null, profile: 'ROUND' },
        shadowed,
      ),
    );
    expect(shadowedInvocation.ok).toBe(false);
    expect(validateDocument(shadowed).ok).toBe(true);

    const base = sampleDocument();
    const groupShadowed = {
      ...base,
      scene: {
        ...base.scene,
        rules: [
          ...base.scene.rules,
          {
            kind: 'rule' as const,
            name: 'LINETO',
            weight: 1,
            iterators: [],
            fps: null,
            body: { kind: 'shape' as const, items: [] },
          },
        ],
      },
    };
    const groupInvocation = validateDocument(
      documentWithCommand(
        { kind: 'command', name: 'LINETO', body: null, profile: 'ROUND' },
        groupShadowed,
      ),
    );
    expect(groupInvocation.ok).toBe(false);
    if (!groupInvocation.ok) expect(groupInvocation.diagnostics[0]?.code).toBe('IR-E002');

    for (const command of [
      { kind: 'segment', from: frame, to: frame, command: 'SLINETO', profile: 'ROUND' },
      { kind: 'segment', from: frame, to: frame, command: 'LINETO', profile: '' },
      { kind: 'segment', from: frame, to: frame, command: 'LINETO', profile: 'MISSING' },
    ]) {
      const result = validateCommandStream({
        irVersion: 1,
        commands: [command],
        lineProfiles: { ROUND: profile },
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.diagnostics[0]?.code).toBe('IR-E002');
        expect(result.diagnostics[0]?.path).toContain('profile');
      }
    }

    const malformed = validateCommandStream({
      irVersion: 1,
      commands: [],
      lineProfiles: { ROUND: { ...profile, points: 'bad' } },
    });
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.diagnostics[0]?.code).toBe('IR-E002');
  });
});
