import type { CommandStream, Document } from './types.js';

export function serializeDocument(document: Document): string {
  return JSON.stringify(document);
}

export function serializeCommandStream(stream: CommandStream): string {
  return JSON.stringify(stream);
}
