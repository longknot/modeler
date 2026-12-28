// Redirect one import in this Node process to exercise the exact fallback.
// No switch or alternative checking mode ships in the library.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as original from '../../src/geometry/solids/contacts.ts';

let control;
export function sharedContact(a, b) {
  return control !== 'general' && original.sharedContact(a, b);
}
export function coplanarSeparated(a, b) {
  return !control && original.coplanarSeparated(a, b);
}
export function withoutShortcut(mode, run) {
  assert(mode === 'general' || mode === 'coplanar');
  control = mode;
  try {
    return run();
  } finally {
    control = undefined;
  }
}
export function interceptContacts() {
  const boundary = new URL('../../src/geometry/solids/boundary.ts', import.meta.url).href;
  let linked = false;
  const hook = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL !== boundary || id !== './contacts.js') return next(id, context);
      linked = true;
      return next(import.meta.url, context);
    },
  });
  return () => {
    hook.deregister();
    assert(linked, 'Cannot observe contact tests');
  };
}
