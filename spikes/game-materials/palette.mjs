// Browser-only prototype. Keep the existing binding admission, geometry
// snapshots and visibility tree. Change only the last step of submission.
import { createWebGL2Backend } from '../../src/render/index.ts';

export function pack(g, capacity) {
  const ids = g.materialIds;
  if (!ids?.length || !g.materials || ids.length * 3 !== g.bones.length) return;
  const slots = new Map();
  const data = new Float32Array(12 * capacity);
  const indices = new Uint8Array(g.bones.length);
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
    indices.fill(slot, 3 * i, 3 * i + 3);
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

function shaders(source, capacity) {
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
export function renderer(canvas, options, capacity) {
  const gl = canvas.getContext('webgl2');
  const limits = {
    vectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
    attributes: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
    outputs: gl.getParameter(gl.MAX_VARYING_VECTORS),
  };
  if (
    !capacity ||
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
  const original = gl.shaderSource;
  let backend;
  try {
    gl.shaderSource = (handle, s) => original.call(gl, handle, shaders(s, capacity));
    backend = createWebGL2Backend(canvas, options);
  } finally {
    gl.shaderSource = original;
  }
  const { program, vao, images } = backend;
  const index = gl.getAttribLocation(program, 'aMaterialSlot');
  const enabled = gl.getUniformLocation(program, 'uPaletteEnabled');
  const table = gl.getUniformLocation(program, 'uPalette[0]');
  const buffer = gl.createBuffer();
  if (index < 0 || !enabled || !table || !buffer) throw Error('Missing palette resources');
  const upload = backend.upload.bind(backend);
  const dispose = backend.dispose.bind(backend);
  const ordinary = images.draw.bind(images);
  let palette;
  backend.upload = (g) => {
    upload(g);
    palette = pack(g, capacity);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform1i(enabled, Number(!!palette));
    if (palette) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, palette.indices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribIPointer(index, 1, gl.UNSIGNED_BYTE, 0, 0);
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
    gl.deleteBuffer(buffer);
    dispose();
  };
  return { backend, limits, slots: () => palette?.size ?? 0 };
}
