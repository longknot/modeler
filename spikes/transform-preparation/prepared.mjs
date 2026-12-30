// Private copy-on-write representation. Neither the parser nor the IR validator
// sees the two executable opcodes. Only the spike bundle consumes them.
import { applyTransformValue, rootFrame } from '../../src/evaluator/frame.ts';
import { axisAngle } from '../../src/math/quaternions.ts';

const rotates = (k) => k === 'rx' || k === 'ry' || k === 'rz';
const spatial = (k) => rotates(k) || k === 'x' || k === 'y' || k === 'z' || k === 's';
function compileRun(items, start, end) {
  const first = items[start];
  if (end === start + 1) {
    return rotates(first.key)
      ? { ...first, key: 'q', value: axisAngle(first.key[1], first.value) }
      : first;
  }
  const local = rootFrame();
  let rotationOnly = true;
  for (let i = start; i < end; i++) {
    const { key, value } = items[i];
    if (!rotates(key)) rotationOnly = false;
    applyTransformValue(local, key, value);
  }
  return rotationOnly
    ? { ...first, key: 'q', value: local.orientation }
    : { ...first, key: 'pose', value: local };
}

export function prepare(scene, mode) {
  if (mode === 'stock') return scene;
  const eligible = (v) =>
    v.kind === 'transform' && !v.live && (mode === 'C' ? spatial(v.key) : rotates(v.key));
  function sequence(input) {
    const out = [];
    for (let i = 0; i < input.length; ) {
      const item = input[i];
      if (item.kind === 'repeat') {
        const { total } = item;
        const steps =
          total === 1
            ? item.transforms
            : item.transforms.map((t) => ({
                ...t,
                value: t.key === 's' ? t.value ** (1 / total) : t.value / total,
              }));
        out.push({ ...item, total: 1, transforms: sequence(steps), body: shape(item.body) });
      } else if (item.kind === 'command' && item.body) {
        out.push({ ...item, body: shape(item.body) });
      } else if (mode !== 'step' && eligible(item)) {
        let end = i + 1;
        if (mode !== 'A') while (end < input.length && eligible(input[end])) end++;
        out.push(compileRun(input, i, end));
        i = end;
        continue;
      } else out.push(item);
      i++;
    }
    return out;
  }
  const shape = (s) => ({ ...s, items: sequence(s.items) });
  return { ...scene, rules: scene.rules.map((rule) => ({ ...rule, body: shape(rule.body) })) };
}
