import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { evaluateSource } from '../geometry/linerule-helpers.js';

const source = `startshape SCENE
linerule PROFILE
rule TRACK fps 1 {FRAME {} FRAME {s 2}}
rule PROFILE : TRACK {4*{rz 90} VERTEX {x .1} CLOSE CAP}
rule SCENE {MOVETO {} LINETO {z 1}}`;

it('[LANG-R032] [IR-R038] preserves optional rule mode through lowering and validates metadata', () => {
  const s = 'startshape S\nrule S : T 2 fps 3 dynamic {BALL {}}\nrule T {FRAME {}}';
  const p = parse(s);
  expect(p.ok).toBe(true);
  if (!p.ok) return;
  const l = lowerProgram(p.ast, s);
  expect(l.ok).toBe(true);
  if (!l.ok) return;
  expect(l.document.scene.rules[0]?.animationMode).toBe('dynamic');
  expect(l.document.scene.rules[1]).not.toHaveProperty('animationMode');
  expect(
    validateDocument({
      ...l.document,
      scene: {
        ...l.document.scene,
        rules: [{ ...l.document.scene.rules[0], animationMode: 'bad' }],
      },
    }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'IR-E002' }] });
  expect(validateDocument(JSON.parse(JSON.stringify(l.document))).ok).toBe(true);
});

it('[LANG-R032] rejects conflicting and misplaced modifiers', () => {
  for (const header of [
    'S rigid dynamic',
    'S dynamic rigid',
    'S dynamic dynamic',
    'S dynamic fps 2',
  ])
    expect(parse(`rule ${header} {}`)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'LANG-E009' }],
    });
  expect(parse('rule S {dynamic}').ok).toBe(false);
  expect(parse('rule S rigid {BALL {}}').ok).toBe(true);
});

it('[ANIM-R030] rejects default and named varying profiles on rigid consumers', () => {
  for (const s of [
    source,
    source.replace('linerule PROFILE', '').replace('LINETO {', 'LINETO(PROFILE) {'),
    source.replace('rule PROFILE : TRACK {', 'rule PROFILE : TRACK dynamic {'),
  ])
    expect(evaluateSource(s)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'ANIM-E003', rule: 'PROFILE' }],
    });
});

it('[ANIM-R029] [ANIM-R030] inherits dynamic into helpers and isolates explicit rigid children and siblings in DFS/BFS', () => {
  for (const mode of ['dfs', 'bfs']) {
    const dynamic = source.replace('rule SCENE {', 'rule SCENE dynamic {');
    expect(evaluateSource(`${dynamic}\nevalmode ${mode}`)).toMatchObject({ ok: true });
    const wrapped = `${dynamic.replace('MOVETO {} LINETO {z 1}', 'HELPER {}')}\nrule HELPER {MOVETO {} LINETO {z 1}}`;
    expect(evaluateSource(`${wrapped}\nevalmode ${mode}`).ok).toBe(true);
    expect(
      evaluateSource(`${wrapped.replace('rule HELPER {', 'rule HELPER rigid {')}\nevalmode ${mode}`)
        .ok,
    ).toBe(false);
    const siblings = source.replace(
      'rule SCENE {MOVETO {} LINETO {z 1}}',
      'rule SCENE {DYNAMIC_PART {} RIGID_PART {}}\nrule DYNAMIC_PART dynamic {MOVETO {} LINETO {z 1}}\nrule RIGID_PART {MOVETO {} LINETO {z 1}}',
    );
    expect(evaluateSource(`${siblings}\nevalmode ${mode}`).ok).toBe(false);
  }
});

it('[ANIM-R029] [ANIM-R030] preserves lexical modes through reset and covers every profile segment consumer', () => {
  for (const mode of ['dfs', 'bfs']) {
    for (const command of ['LINETO', 'ALINETO', 'SLINETO', 'BLENDTO', 'AMOVETO']) {
      const s = source.replace('LINETO {', `${command} {`);
      expect(evaluateSource(`${s}\nevalmode ${mode}`)).toMatchObject({
        ok: false,
        diagnostics: [{ code: 'ANIM-E003' }],
      });
    }
    const dynamic = source.replace('rule SCENE {', 'rule SCENE dynamic {RESET {}');
    expect(evaluateSource(`${dynamic}\nevalmode ${mode}`).ok).toBe(true);
  }
});

it('[ANIM-R029] [ANIM-R030] keeps construction policy across continuation and saved turtle frames', () => {
  for (const mode of ['dfs', 'bfs']) {
    for (const parent of ['', 'dynamic']) {
      const child = parent ? 'rigid' : 'dynamic';
      const s = source.replace(
        'rule SCENE {MOVETO {} LINETO {z 1}}',
        `rule SCENE ${parent} {CHILD {} \\ LINETO {z 1}}\nrule CHILD ${child} {MOVETO {}}`,
      );
      expect(evaluateSource(`${s}\nevalmode ${mode}`).ok).toBe(parent === 'dynamic');
    }
  }
  const saved = source.replace(
    'rule SCENE {MOVETO {} LINETO {z 1}}',
    'rule SCENE {CHILD {} POP {} LINETO {z 1}}\nrule CHILD dynamic {PUSH {}}',
  );
  expect(evaluateSource(saved).ok).toBe(false);
});

it('[ANIM-R030] admits static and iteration-indexed profiles', () => {
  expect(evaluateSource(source.replace('FRAME {s 2}', 'FRAME {}')).ok).toBe(true);
  expect(
    evaluateSource(source.replace('rule PROFILE : TRACK', 'rule PROFILE * TRACK : TRACK')).ok,
  ).toBe(true);
});

it('[ANIM-R029] forces dynamic geometry through CPU updates while rigid BALL motion remains retained', () => {
  for (const dynamic of [false, true]) {
    let uploads = 0;
    const view = createModeler({
      backend: {
        resize() {},
        upload() {
          uploads++;
        },
        render() {},
        isAvailable: () => true,
        capturePixels: async () => new Uint8Array(),
        dispose() {},
      },
    });
    try {
      expect(
        view.compile(
          `startshape S\nrule T fps 1 dynamic {FRAME {} FRAME {x 1}}\nrule S : T ${dynamic ? 'dynamic' : 'rigid'} {BALL {s .2}}`,
        ),
      ).toMatchObject({ ok: true });
      const before = uploads;
      view.seek(0.5);
      expect(uploads - before).toBe(dynamic ? 1 : 0);
    } finally {
      view.dispose();
    }
  }
});
