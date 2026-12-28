// Read one pinned implementation without switching the working tree.
import { execFileSync } from 'node:child_process';
import { registerHooks, stripTypeScriptTypes } from 'node:module';

export async function referenceModule(revision, path) {
  const source = execFileSync('git', ['show', `${revision}:${path}`], { encoding: 'utf8' });
  const reference = new URL(`../../${path}?reference`, import.meta.url).href;
  const loader = registerHooks({
    load(url, context, next) {
      if (url !== reference) return next(url, context);
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source) };
    },
  });
  try {
    return await import(reference);
  } finally {
    loader.deregister();
  }
}
