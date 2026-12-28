// Redirect one import in this Node process to exercise the exact fallback.
// No switch or alternative checking mode ships in the library.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { sharedContact as original } from '../../src/geometry/solids/contacts.ts';

let general = false;
export function sharedContact(a, b) {
  return !general && original(a, b);
}
export function generalOnly(run) {
  general = true;
  try {
    return run();
  } finally {
    general = false;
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
    assert(linked, 'Cannot observe shared contacts');
  };
}
