// Browser-only prototype. Keep the existing binding admission, geometry
// snapshots and visibility tree. Change only the last step of submission.
import { createWebGL2Backend } from '../../src/render/index.ts';

export function pack(g, capacity, layout = 'byte') {
  const ids = g.materialIds;
  if (!ids?.length || !g.materials || ids.length * 3 !== g.bones.length) return;
  const slots = new Map();
  const data = new Float32Array(12 * capacity);
  const n = g.bones.length;
  const stride = layout === 'interleaved' ? 32 : 2;
  const indices = layout === 'byte' ? new Uint8Array(n) : new Uint16Array(n * stride);
  const floats = layout === 'interleaved' ? new Float32Array(indices.buffer) : null;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    let slot = slots.get(id);
    if (slot === undefined) {
      const m = g.materials[id];
      if (!m || m.texture || slots.size >= capacity) return;
      slot = slots.size;
      slots.set(id, slot);
      data.set(
        [
          ...m.baseColor,
          0,
          ...m.emission,
          m.metallicity,
          m.glossiness,
          m.transmission,
          m.ior,
          m.reflectivity,
        ],
        slot * 12,
      );
    }
    for (let v = i * 3; v < i * 3 + 3; v++) {
      if (layout === 'byte') {
        indices[v] = slot;
        continue;
      }
      const end = (v + 1) * stride;
      indices[end - 2] = g.bones[v];
      indices[end - 1] = slot;
      if (floats) {
        const base = v * 16;
        for (let j = 0; j < 4; j++) {
          floats[base + j] = g.positions[v * 4 + j];
          floats[base + 4 + j] = g.colors[v * 4 + j];
          floats[base + 8 + j] = g.weights[v * 4 + j];
          if (j < 3) floats[base + 12 + j] = g.normals[v * 3 + j];
        }
      }
    }
  }
  if (slots.size < 2) return;
  return { data, indices, size: slots.size };
}

// One call per camera pass. Skip gaps even when only one triangle was culled.
export function submit(runs, draw) {
  let start = 0;
  let end = 0;
  for (const { first, count } of runs) {
    if (first !== end) {
      if (end > start) draw(start, end - start);
      start = first;
    }
    end = first + count;
  }
  if (end > start) draw(start, end - start);
}

function shaders(source, capacity, pair) {
  if (pair && source.includes('in uint aBone;')) {
    return shaders(source, capacity, false)
      .replace('in uint aBone;', 'in uvec2 aBone;')
      .replace('in uint aMaterialSlot;', '')
      .replace('int(aBone)', 'int(aBone.x)')
      .replace('int(aMaterialSlot)', 'int(aBone.y)');
  }
  if (source.includes('in uint aBone;'))
    return source
      .replace(
        'in uint aBone;',
        `in uint aBone;
      in uint aMaterialSlot;
      uniform vec4 uPalette[${3 * capacity}];
      flat out vec4 paint[3];`,
      )
      .replace(
        'vWeight = aWeight;',
        `vWeight = aWeight;
      for(int k=0;k<3;k++) paint[k]=uPalette[int(aMaterialSlot)*3+k];`,
      );
  if (source.includes('uniform vec4 uEmissionMetal;'))
    return source.replace(
      'uniform vec4 uSurface;',
      `uniform vec4 uSurface;
    flat in vec4 paint[3];
    uniform bool uPaletteEnabled;
    #define uBaseColor (uPaletteEnabled?paint[0].rgb:uBaseColor)
    #define uEmissionMetal (uPaletteEnabled?paint[1]:uEmissionMetal)
    #define uSurface (uPaletteEnabled?paint[2]:uSurface)`,
    );
  return source;
}

// Single-part harness. Never install on raw or host shaders, image or
// environment profiles. A fresh backend owns each benchmark condition.
export function renderer(canvas, options, capacity, layout = 'byte') {
  const gl = canvas.getContext('webgl2');
  const limits = {
    vectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
    attributes: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
    outputs: gl.getParameter(gl.MAX_VARYING_VECTORS),
  };
  if (
    !capacity ||
    layout === 'production' ||
    !options.materialPreview ||
    options.surfaceShader ||
    options.postShader ||
    options.auxiliaryImages ||
    options.images ||
    options.environmentMap ||
    options.shaders ||
    options.shadows ||
    capacity * 3 + 16 > limits.vectors ||
    limits.attributes < 6 ||
    limits.outputs < 8
  )
    return { backend: createWebGL2Backend(canvas, options), limits };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 256)
    throw Error('Invalid slot capacity');
  const pair = layout === 'pair';
  const original = gl.shaderSource;
  let backend;
  try {
    gl.shaderSource = (handle, s) => original.call(gl, handle, shaders(s, capacity, pair));
    backend = createWebGL2Backend(canvas, { ...options, images: {} });
  } finally {
    gl.shaderSource = original;
  }
  const { program, vao, images } = backend;
  const index = gl.getAttribLocation(program, pair ? 'aBone' : 'aMaterialSlot');
  const enabled = gl.getUniformLocation(program, 'uPaletteEnabled');
  const table = gl.getUniformLocation(program, 'uPalette[0]');
  const buffer = layout === 'byte' ? gl.createBuffer() : backend.geometry.bones;
  // Packed trials replace the ordinary streams, never upload both layouts.
  if (layout !== 'byte')
    backend.uploadData = (g) => {
      if (pair)
        for (const key of ['positions', 'colors', 'normals', 'weights'])
          backend.uploadBuffer(backend.geometry[key], g[key]);
    };
  if (index < 0 || !enabled || !table || !buffer) throw Error('Missing palette resources');
  const upload = backend.upload.bind(backend);
  const dispose = backend.dispose.bind(backend);
  const ordinary = images.draw.bind(images);
  let palette;
  backend.upload = (g) => {
    upload(g);
    palette = pack(g, capacity, layout);
    if (!palette && layout !== 'byte') throw Error('Packed trials require a palette');
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform1i(enabled, Number(!!palette));
    if (palette) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, palette.indices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index);
      if (pair) gl.vertexAttribIPointer(index, 2, gl.UNSIGNED_SHORT, 4, 0);
      else if (layout === 'interleaved') {
        const a = backend.locations.attributes;
        gl.vertexAttribPointer(a.position, 4, gl.FLOAT, false, 64, 0);
        gl.vertexAttribPointer(a.color, 4, gl.FLOAT, false, 64, 16);
        gl.vertexAttribPointer(a.weight, 4, gl.FLOAT, false, 64, 32);
        gl.vertexAttribPointer(a.normal, 3, gl.FLOAT, false, 64, 48);
        gl.vertexAttribIPointer(a.bone, 1, gl.UNSIGNED_SHORT, 64, 60);
        gl.vertexAttribIPointer(index, 1, gl.UNSIGNED_SHORT, 64, 62);
      } else gl.vertexAttribIPointer(index, 1, gl.UNSIGNED_BYTE, 0, 0);
      gl.uniform4fv(table, palette.data);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    } else {
      gl.disableVertexAttribArray(index);
      gl.vertexAttribI4ui(index, 0, 0, 0, 0);
    }
    gl.bindVertexArray(null);
    if (gl.getError() !== gl.NO_ERROR) throw Error('Palette upload failed');
  };
  const emit = (first, count) => gl.drawArrays(gl.TRIANGLES, first, count);
  images.draw = (context, uniforms, runs) => {
    if (!palette) return ordinary(context, uniforms, runs);
    gl.uniform1i(uniforms.image, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, images.textures.get(''));
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(uniforms.mode, 1);
    submit(runs, emit);
  };
  backend.dispose = () => {
    if (layout === 'byte') gl.deleteBuffer(buffer);
    dispose();
  };
  return { backend, limits, slots: () => palette?.size ?? 0 };
}
