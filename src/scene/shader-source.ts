/** Decode a shader asset before its stage or target backend is selected. */
export function decodeShaderSource(bytes: Uint8Array): string {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!text.trim() || text.includes('\0')) throw Error('Expected nonblank shader text without NUL');
  return text;
}
