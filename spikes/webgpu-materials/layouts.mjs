import { LEGACY_MATERIAL_ID as legacy } from '../../src/materials/index.ts';
import { mappedMaterialVertices } from '../../src/render/webgpu-environment.ts';
import { MATERIAL_WEBGPU_SHADER } from '../../src/render/webgpu-shaders.ts';

export const layouts = ['stock', 'vertex', 'triangle', 'fragment'];

function palette(materials) {
  const table = new Float32Array((materials.length + 1) * 12);
  table.set([1, 0, 1.5, 0], 8);
  for (const [i, m] of materials.entries()) {
    table.set(
      [
        ...m.baseColor,
        m.reflectivity,
        ...m.emission,
        m.metallicity,
        m.glossiness,
        m.transmission,
        m.ior,
        1,
      ],
      (i + 1) * 12,
    );
  }
  return table;
}

export function pack(g, mode) {
  if (mode === 'stock')
    return { indices: Uint32Array.from(g.bones), attributes: mappedMaterialVertices(g) };
  if (mode === 'triangle')
    return {
      indices: Uint32Array.from(g.bones),
      triangles: g.materialIds ?? new Uint32Array(g.bones.length / 3).fill(legacy),
      table: palette(g.materials ?? []),
    };
  if (mode !== 'vertex' && mode !== 'fragment') throw Error('Unknown layout');
  const indices = new Uint16Array(g.bones.length * 2);
  const slots = new Map([[legacy, 0]]);
  const materials = [];
  for (let t = 0; t < g.bones.length / 3; t++) {
    const id = g.materialIds?.[t] ?? legacy;
    let slot = slots.get(id);
    if (slot === undefined) {
      if (materials.length === 65535) throw RangeError('More than 65535 materials');
      slot = materials.push(g.materials[id]);
      slots.set(id, slot);
    }
    for (let i = 3 * t; i < 3 * t + 3; i++) {
      indices[2 * i] = g.bones[i];
      indices[2 * i + 1] = slot;
    }
  }
  return { indices, table: palette(materials) };
}

// Keep the production lighting function verbatim. Only change how its inputs arrive.
export function shader(mode) {
  let code = MATERIAL_WEBGPU_SHADER;
  if (mode === 'stock') return code;
  const patch = (from, to) => {
    if (code.split(from).length !== 2) throw Error(`Studio shader changed at ${from}`);
    code = code.replace(from, to);
  };
  const triangle = mode === 'triangle';
  const inputs = triangle
    ? '@location(4) boneIndex:u32, @builtin(vertex_index) v:u32'
    : '@location(4) pair:vec2<u32>';
  const fetch = triangle ? 'triangles[v/3u]+1u' : 'pair.y';
  patch(
    '@location(4) boneIndex:u32\n , @location(5) base:vec4<f32>, @location(6) emission:vec4<f32>, @location(7) surface:vec4<f32>',
    inputs,
  );
  if (!triangle) patch('bones[boneIndex]', 'bones[pair.x]');
  const fields =
    '@location(4) base:vec4<f32>, @location(5) emission:vec4<f32>, @location(6) surface:vec4<f32>,';
  const assign = 'result.base=base; result.emission=emission; result.surface=surface;';
  if (mode === 'fragment') {
    const vertex = code.match(/struct Vertex \{[^}]+\}/)[0];
    patch(
      vertex,
      `${vertex}\n${vertex
        .replace('Vertex', 'Packed')
        .replace(fields, '@location(4) @interpolate(flat) slot:u32,')}`,
    );
    patch(') -> Vertex {', ') -> Packed {');
    patch('var result: Vertex;', 'var result: Packed;');
    patch(assign, 'result.slot=pair.y;');
    patch('fn fs(vertex:Vertex,', 'fn fs(input:Packed,');
    patch(
      'var normal=safeNormal(vertex.normal);',
      `let m=palette[input.slot];
      let vertex=Vertex(input.position,input.normal,input.world,input.color,input.weight,m.base,m.emission,m.surface);
      var normal=safeNormal(vertex.normal);`,
    );
  } else {
    patch(
      assign,
      `let m=palette[${fetch}];result.base=m.base;result.emission=m.emission;result.surface=m.surface;`,
    );
  }
  return `struct MaterialRow { base:vec4<f32>, emission:vec4<f32>, surface:vec4<f32> }
    @group(0) @binding(2) var<storage,read> palette:array<MaterialRow>;
    ${triangle ? '@group(0) @binding(3) var<storage,read> triangles:array<u32>;' : ''}
    ${code}`;
}
