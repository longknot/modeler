import assert from 'node:assert/strict';
import { validateMirrorDiagnostic } from './mirror-diagnostic-data.js';
for (const view of ['render', 'frequency', 'overlay', 'isolated'])
  for (const source of ['both', 'ordinary', 'targeted']) validateMirrorDiagnostic(view, source);
assert.throws(() => validateMirrorDiagnostic('bad', 'both'), /view/);
assert.throws(() => validateMirrorDiagnostic('render', 'bad'), /source/);
console.log('Mirror diagnostic view/source validation PASS');
