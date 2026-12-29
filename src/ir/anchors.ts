import type { ShapeItem } from './types.js';
/** Only the annotated uppercase spelling is reserved. */
export function standaloneAnchor(item: {
  readonly name: string;
  readonly anchor?: string;
  readonly sample?: unknown;
}): boolean {
  return item.name === 'ANCHOR' && item.anchor !== undefined && !item.sample;
}

/** Structural pattern checks must see the same adjacency as the draw stream. */
export function withoutAnchors(items: readonly ShapeItem[]) {
  const marker = (item: ShapeItem) => item.kind === 'command' && standaloneAnchor(item);
  return items.some(marker) ? items.filter((item) => !marker(item)) : items;
}
