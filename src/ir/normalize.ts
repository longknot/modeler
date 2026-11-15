import type { Document } from './types.js';

export function stripSourceRefs(document: Document): Document {
  const stripped = stripValue(document) as Document;
  return { ...stripped, scene: { ...stripped.scene, sources: [] } };
}

function stripValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripValue);
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'source') continue;
      result[key] = stripValue(entry);
    }
    return result;
  }
  return value;
}
