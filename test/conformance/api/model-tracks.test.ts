import { expect, it } from 'vitest';
import { fakeBackend } from './helpers.js';
import { bound, linkage, value } from './model-fixtures.js';

it('[API-R086] isolates nested selectors and qualified aliases', () => {
  const source = `startshape WORLD
evalmode dfs
selector KEY sequential
rule KEY { FRAME {x 1} }
rule KEY { FRAME {x 2} }
rule CHOICE { FRAME {z 1} }
rule CHOICE { FRAME {z 2} }
rule EARLY { KEY {} }
rule GUIDE { KEY {} CHOICE {} }
rule BOTH { KEY {} KEY {} }
rule FIRST * EARLY { ANCHOR["early"] {} }
rule MARK * GUIDE { ANCHOR["guide"] {} }
rule WORLD { FIRST {} MARK {} }`;
  for (const first of [true, false]) {
    const m = bound(source);
    if (first) value(m.track('GUIDE')).keys();
    const before = m.sample();
    expect(before.anchors?.find((a) => a.name === 'guide')?.position[0]).toBe(2);
    expect(value(m.track('GUIDE')).keys()[0]?.position[0]).toBe(1);
    expect(
      value(m.track('BOTH'))
        .keys()
        .map((f) => f.position[0]),
    ).toEqual([1, 2]);
    expect(m.sample()).toEqual(before);
    m.dispose();
  }
});
it('[API-R087] solves the unit rod between keys in either seek order', () => {
  const model = bound(linkage);
  const view = value(model.attach({ backend: fakeBackend() }));
  const slider = value(model.track('SLIDER'));
  const driver = value(model.track('DRIVER'));
  for (const f of slider.keys()) expect(f.position[0]).toBeCloseTo(-0.6);
  for (let i = 0; i <= 200; i++) {
    const t = ((97 * i) % 201) / 100;
    const y = 0.8 - 1.6 * Math.abs(1 - t);
    view.seek(t);
    const a = driver.sampleTime(t)?.position;
    const b = slider.sampleTime(t)?.position;
    if (!a || !b) throw Error('missing frame');
    expect(a[1]).toBeCloseTo(y, 6);
    expect(b[0]).toBeCloseTo(-Math.sqrt(1 - y * y), 6);
    expect(Math.hypot(a[1] - b[1], a[0] - b[0])).toBeCloseTo(1, 6);
    expect(view.getAnchor('driver')?.position).toEqual(a);
    expect(view.getAnchor('end')?.position).toEqual(b);
  }
  view.dispose();
  model.dispose();
});
it('[API-R088] preserves closing keys and ordered guide hits', () => {
  const model = bound(`${linkage}
rule LOOP fps 1 cyclic {FRAME {} FRAME {x 2} FRAME {x -2}}
rule SITES = resample(LOOP,4)
rule BACK = ~position(SITES)
rule POINT {FRAME {x 1}}
rule EMPTY {}`);
  const loop = value(model.track('SITES'));
  expect(loop.keys().map((f) => f.position[0])).toEqual([0, 1, 2, 1, 0]);
  expect(value(model.track('LOOP')).sampleTime(3)?.position[0]).toBeCloseTo(2);
  expect(value(model.track('BACK')).keys()[1]?.position[0]).toBe(-1);
  const guide = value(model.track('GUIDE'));
  const frames = guide.keys();
  const p = frames[0]?.position;
  if (p) Reflect.set(p, 0, 99);
  expect(guide.sampleTime(0)?.position[0]).toBe(-2);
  expect(guide.closestPoint([0.5, 2, 0])?.position[0]).toBeCloseTo(0.5);
  expect(guide.firstIntersection([0, 0, 0], 1)?.position[0]).toBeCloseTo(-1);
  expect(guide.firstIntersection([0, 1, 0], 1)?.position[0]).toBeCloseTo(0);
  expect(guide.firstIntersection([0, 2, 0], 1)).toBeNull();
  expect(value(model.track('POINT')).firstIntersection([1, 0, 0], 0)?.position[0]).toBe(1);
  const empty = value(model.track('EMPTY'));
  expect(empty.keys()).toEqual([]);
  expect(empty.sampleTime(0)).toBeNull();
  expect(empty.closestPoint([0, 0, 0])).toBeNull();
  model.dispose();
});

it('[API-R088] [API-R095] rejects nonfinite interpolated frame fields', () => {
  const huge = '1'.padEnd(309, '0');
  const model = bound(`startshape WORLD
rule WORLD {}
rule KEY { FRAME {} }
rule G fps 1 { KEY {x -1 s ${huge}} KEY {x 1 s -${huge}} }`);
  const track = value(model.track('G'));
  expect(() => track.closestPoint([0, 0, 0])).toThrow(
    expect.objectContaining({ code: 'EVAL-E008' }),
  );
  expect(() => track.sampleTime(0.5)).toThrow(expect.objectContaining({ code: 'EVAL-E008' }));
  expect(track.sampleTime(0)?.scale).toBe(1e308);
  model.dispose();
});
