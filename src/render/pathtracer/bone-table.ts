import { packedBones } from '../bones.js';
import type { RenderFrame } from '../types.js';
import { bones } from './scene.js';

/** Immutable CPU attribute prefix plus backend-owned pose tail (vec4 aligned). */
export function attributeBoneTable(
  attributes: Uint32Array,
  frame: RenderFrame,
  capacity: number,
): Uint32Array {
  const prefix = Math.max(4, attributes.length);
  const data = new Uint32Array(prefix + capacity * 16);
  data.set(attributes);
  new Float32Array(data.buffer).set(packedBones(bones(frame)), prefix);
  return data;
}
