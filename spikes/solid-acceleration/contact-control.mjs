// Redirect one import in this Node process to exercise the exact fallback.
// No switch or alternative checking mode ships in the library.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as original from '../../src/geometry/solids/contacts.ts';

export { planeSigns } from '../../src/geometry/solids/contacts.ts';
let current = original;
export async function signControl() {
  const { referenceModule } = await import('./reference.mjs');
  const reference = await referenceModule(
    '6ef2df2393a38d1fa3e4042b6515e5f4098a779a',
    'src/geometry/solids/contacts.ts',
  );
  return {
    ready: interceptContacts(),
    previous(run) {
      current = reference;
      try {
        return run();
      } finally {
        current = original;
      }
    },
  };
}
let control;
export function sharedContact(a, b, classify) {
  return control !== 'general' && current.sharedContact(a, b, classify);
}
export function coplanarSeparated(a, b) {
  return !control && current.coplanarSeparated(a, b);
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

// Both whole-scene and placement comparisons select one control before
// loading the library, then remove its temporary import hook.
export async function comparisonControl(prefix) {
  const classification = ['regions', 'stars', 'stream', 'guarded'];
  const flags = [
    ...classification,
    'contacts',
    'coplanar',
    'subdivision',
    'ranks',
    'turns',
    'blocking',
    'cutoff',
    'xyz',
    'weights',
    'predicates',
    'parity',
    'signs',
    'section',
    'order',
  ].filter((name) => process.argv.includes(prefix + name));
  assert(flags.length <= 1, 'Select one comparison mode');
  const [mode] = flags;
  if (!mode) return;
  if (classification.includes(mode)) {
    const { compare } = await import('../solid-regions/control.mjs');
    return compare(mode);
  }
  if (mode === 'weights') return import('./weights-control.mjs');
  if (mode === 'cutoff') return import('./cutoff-control.mjs');
  if (mode === 'predicates') return import('./predicates.mjs');
  if (mode === 'xyz') return import('./xyz-control.mjs');
  if (mode === 'order') return import('./order-control.mjs');
  if (mode === 'signs') return signControl();
  if (mode === 'parity' || mode === 'section') {
    const { exactControl } = await import('./exact-control.mjs');
    return exactControl(mode);
  }
  if (['subdivision', 'ranks', 'turns', 'blocking'].includes(mode))
    return import('./subdivision-control.mjs');
  const modes = mode === 'contacts' ? ['general', 'shared'] : ['coplanar', 'projected'];
  return { ready: interceptContacts(), modes, previous: (run) => withoutShortcut(modes[0], run) };
}
