export async function runGlassTargetProbes() {
  const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
  const { attributeBoneTable } = await import('/src/render/pathtracer/bone-table.ts');
  const { packScene, IDENTITY } = await import('/src/render/pathtracer/scene.ts');
  const { buildReflectionTargets } = await import('/src/render/pathtracer/reflection-targets.ts');
  const { createWebGPUPathTracerBackend: create } = await import(
    '/src/render/pathtracer/backend.ts'
  );
  const check = (v, message) => {
    if (!v) throw Error(message);
  };
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  const validationErrors = [];
  device.addEventListener('uncapturederror', (e) => validationErrors.push(e.error.message));
  const owned = [];
  const buffer = (data, usage = 128) => {
    const b = device.createBuffer({ size: Math.max(144, data.byteLength), usage: usage | 8 });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  const out = buffer(new Float32Array(4), 128 | 4);
  const dummy = buffer(new Float32Array(36));
  const module = device.createShaderModule({
    code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn mixedProbe(){accumulation[0]=vec4<f32>(trace(vec3<f32>(0,0,-1),vec3<f32>(0,0,1),2.0,0u),1);}
`,
  });
  const pipelines = new Map();
  const run = async (scene, g, uniforms, mode, emptyRegistry = false) => {
    const constants = {
      TARGET_CANDIDATES: mode === 'ordinary' ? 0 : 1,
      SUPPRESS_UNTARGETED: +(mode === 'broad'),
      SUPPRESS_CHAINS: +(mode === 'broad'),
      NORMAL_MAPS: 0,
      ISOLATE_INDIRECT: 1,
    };
    if (!pipelines.has(mode))
      pipelines.set(
        mode,
        await device.createComputePipelineAsync({
          layout: 'auto',
          compute: { module, entryPoint: 'mixedProbe', constants },
        }),
      );
    const pipeline = pipelines.get(mode);
    const registry = emptyRegistry
      ? new Float32Array(4)
      : buildReflectionTargets(scene, g, [IDENTITY]).data;
    const resources = [
      [0, buffer(scene.packed)],
      [1, out],
      [3, buffer(uniforms, 64)],
      [4, dummy],
      [5, dummy],
      [6, buffer(attributeBoneTable(scene.attributes, { viewProjection: IDENTITY }, 1))],
      [7, buffer(scene.shading)],
      [9, dummy],
      [10, buffer(registry)],
    ];
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: resources.map(([binding, b]) => ({ binding, resource: { buffer: b } })),
    });
    const read = device.createBuffer({ size: 16, usage: 1 | 8 });
    try {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(out, 0, read, 0, 16);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      const result = Array.from(new Float32Array(read.getMappedRange()));
      read.unmap();
      return result;
    } finally {
      read.destroy();
    }
  };
  const hash = (value) => {
    let x = value >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
  };
  const random = (seed, bounce, dim) =>
    (hash(hash(0x9e3779b9) ^ hash(bounce + dim * 17) ^ hash(seed)) >>> 8) / 16777216;
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const mul = (a, s) => a.map((v) => v * s);
  const normalize = (v) => mul(v, 1 / Math.hypot(...v));
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const diffuseDirection = (incoming, seed, bounce) => {
    const n = mul(incoming, -1);
    const t = normalize(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
    const b = cross(n, t);
    const u = random(seed, bounce, 2);
    const angle = 2 * Math.PI * random(seed, bounce, 3);
    return normalize(
      add(
        add(mul(t, Math.sqrt(u) * Math.cos(angle)), mul(b, Math.sqrt(u) * Math.sin(angle))),
        mul(n, Math.sqrt(1 - u)),
      ),
    );
  };
  const material = {
    model: 'surface-v1',
    baseColor: [1, 1, 1],
    emission: [0, 0, 0],
    reflectivity: 0,
    metallicity: 0,
    transmission: 0,
    glossiness: 1,
    ior: 1.5,
  };
  const materials = [
    material,
    { ...material, reflectivity: 1 },
    { ...material, transmission: 1 },
    { ...material, transmission: 1, ior: 4 },
  ];
  const geometry = (positions, normals, ids) => ({
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    colors: new Float32Array(positions.length).fill(1),
    weights: new Float32Array(positions.length),
    bones: new Uint16Array(positions.length / 4),
    materials,
    materialIds: Uint32Array.from(ids),
  });
  // Each scripted ray uses real intersections/scattering, with closed slabs for transmission.
  const fixture = (events) => {
    for (let seed = 0; seed < 10000; seed++) {
      const positions = [];
      const normals = [];
      const ids = [];
      const quad = (center, n, id, r = 0.18) => {
        const t = normalize(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
        const b = cross(n, t);
        for (const [x, y] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          positions.push(...add(center, add(mul(t, x * r), mul(b, y * r))), 1);
          normals.push(...n);
        }
        ids.push(id, id);
      };
      let point = [0, 0, 0];
      let incoming = [0, 0, 1];
      let bounce = 0;
      let valid = true;
      for (let i = 0; i < events.length; i++) {
        const event = events[i];
        if (event === 'D') {
          quad(point, mul(incoming, -1), 0);
          incoming = diffuseDirection(incoming, seed, bounce);
          bounce++;
        } else if (event === 'T') {
          if (random(seed, bounce, 4) < 0.04 || random(seed, bounce + 1, 4) < 0.04) {
            valid = false;
            break;
          }
          const near = point;
          const far = add(near, mul(incoming, 0.35));
          quad(near, mul(incoming, -1), 2);
          quad(far, incoming, 2);
          const t = normalize(cross(Math.abs(incoming[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], incoming));
          const b = cross(incoming, t);
          const mid = add(near, mul(incoming, 0.175));
          // Four outward side walls complete the slab, all outside the normal-incidence ray.
          for (const [axis, other] of [
            [t, b],
            [b, t],
          ])
            for (const sign of [-1, 1]) {
              const n = mul(axis, sign);
              const c = add(mid, mul(axis, 0.18));
              // General rectangle with a checked outward winding.
              const a = mul(incoming, 0.175);
              let v = mul(other, 0.18);
              if (dot(cross(a, v), n) < 0) v = mul(v, -1);
              for (const [x, y] of [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, -1],
                [1, 1],
                [-1, 1],
              ]) {
                positions.push(...add(c, add(mul(a, x), mul(v, y))), 1);
                normals.push(...n);
              }
              ids.push(2, 2);
            }
          point = far;
          bounce += 2;
        } else {
          const outgoing = i % 2 ? [1, 0, 0] : [0, 1, 0];
          const n = mul(normalize(add(incoming, mul(outgoing, -1))), event === 'R' ? -1 : 1);
          if (event === 'R') {
            const cosine = Math.abs(dot(incoming, n));
            const eta = 0.25;
            const ct = Math.sqrt(1 - eta * eta * (1 - cosine * cosine));
            const f =
              0.5 *
              (((eta * cosine - ct) / (eta * cosine + ct)) ** 2 +
                ((cosine - eta * ct) / (cosine + eta * ct)) ** 2);
            if (random(seed, bounce, 4) >= f) {
              valid = false;
              break;
            }
          }
          quad(point, n, event === 'R' || event === 'I' ? 3 : 1);
          incoming = outgoing;
          bounce++;
        }
        point = add(point, mul(incoming, 1.5));
      }
      if (!valid) continue;
      const g = geometry(positions, normals, ids);
      const scene = packScene(g);
      const uniforms = new Float32Array(72);
      const ints = new Uint32Array(uniforms.buffer);
      ints.set([1, 1, ids.length, 0], 24);
      ints[28] = bounce + 1;
      ints[30] = seed;
      uniforms.set([...point, 0.12], 32);
      uniforms.set([1, 1, 1], 48);
      uniforms[67] = 1;
      ints.set([Math.max(1, scene.attributes.length / 4), 1], 68);
      return { g, scene, uniforms };
    }
    throw Error('Could not construct deterministic glass path');
  };
  const results = [];
  try {
    for (const events of [
      ['D', 'T', 'M'],
      ['D', 'M', 'T'],
      ['D', 'R'],
      ['D', 'I'],
      ['D', 'R', 'M'],
      ['D', 'M', 'R'],
    ]) {
      const { g, scene, uniforms } = fixture(events);
      const values = [];
      for (const mode of ['ordinary', 'registered', 'broad'])
        values.push((await run(scene, g, uniforms, mode))[0]);
      check(values[0] > 1, `Fixture missed emitter ${events}: ${values}`);
      check(
        values.every((v) => Number.isFinite(v) && Math.abs(v - values[0]) < 1e-3),
        `Glass path suppressed or counted twice ${events}: ${values}`,
      );
      results.push([events.join(''), values]);
    }
    for (const events of [
      ['D', 'M'],
      ['D', 'M', 'M'],
      ['D', 'T', 'D', 'M'],
    ]) {
      const { g, scene, uniforms } = fixture(events);
      const a = await run(scene, g, uniforms, 'ordinary', true);
      const b = await run(scene, g, uniforms, 'broad', true);
      // Stop before the emitter to measure remaining direct/material illumination.
      // A second diffuse receiver legitimately adds direct light even with the
      // specular endpoint suppressed, and that contribution must be preserved.
      const truncated = uniforms.slice();
      new Uint32Array(truncated.buffer)[28]--;
      const withoutEndpoint = await run(scene, g, truncated, 'ordinary', true);
      check(
        a[0] > withoutEndpoint[0] + 1 &&
          b.slice(0, 3).every((v, i) => Math.abs(v - withoutEndpoint[i]) < 1e-5),
        `Opaque/diffuse reset suppression ${events}: ${a}/${b}/${withoutEndpoint}`,
      );
      results.push([events.join(''), [a[0], b[0]]]);
    }
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
  check(validationErrors.length === 0, validationErrors.join('\n'));
  // Actual backend admission/captures, including targets+maps and atomic rejection.
  const { g } = fixture(['D', 'T', 'M']);
  const backends = [];
  const frame = {
    viewProjection: IDENTITY,
    lights: [{ position: [0, 0, -4], radius: 0.5, color: [2, 2, 2] }],
  };
  try {
    const images = [];
    for (const reflectionSampling of [
      { mode: 'ordinary' },
      { mode: 'targeted-replacement', candidates: 0 },
      { mode: 'targeted-replacement', candidates: 1 },
    ]) {
      const backend = await create(document.createElement('canvas'), {
        reflectionSampling,
        captureSamples: 8,
        maxSurfaceInteractions: 8,
        seed: 123,
      });
      backends.push(backend);
      backend.upload(g);
      backend.render(frame);
      const image = await backend.capturePixels(8, 8);
      const again = await backend.capturePixels(8, 8);
      check(
        image.every((v, i) => v === again[i]),
        'Mixed capture nondeterministic',
      );
      images.push(image);
      if (reflectionSampling.candidates === 1)
        check(
          backend.getIndirectLightingStats().reflectionTargets === 1,
          'Glass leaked into target registry',
        );
    }
    check(
      images[0].every((v, i) => v === images[1][i]),
      'Candidate zero changed mixed image',
    );
    const target = backends[2];
    const before = images[2];
    let rejected = false;
    try {
      target.upload({
        ...g,
        materials: g.materials.map((m) => (m.transmission ? { ...m, glossiness: 0.5 } : m)),
      });
    } catch (e) {
      rejected = e.code === 'RND-E006';
    }
    check(rejected, 'Targeted rough glass accepted');
    check(
      (await target.capturePixels(8, 8)).every((v, i) => v === before[i]),
      'Rejected glass changed accepted scene',
    );
    for (const options of [
      { photonMapping: { mode: 'caustics' } },
      { indirectLighting: { mode: 'bvh-normal-maps' } },
      {
        reflectionSampling: { mode: 'targeted-replacement' },
        indirectLighting: { mode: 'bvh-normal-maps' },
      },
    ]) {
      const backend = await create(document.createElement('canvas'), {
        ...options,
        captureSamples: 1,
      });
      backends.push(backend);
      backend.upload({ ...g, materials: g.materials.map((m) => ({ ...m, transmission: 0 })) });
      backend.render(frame);
      const saved = await backend.capturePixels(8, 8);
      let rejected = false;
      try {
        backend.upload(g);
      } catch (e) {
        rejected = e.code === 'RND-E006';
      }
      check(rejected, `Unsupported glass combination accepted ${JSON.stringify(options)}`);
      check(
        (await backend.capturePixels(8, 8)).every((v, i) => v === saved[i]),
        'Mode rejection changed scene',
      );
    }
  } finally {
    for (const b of backends) b.dispose();
  }
  return `PASS [RND-R103] mixed glass/target paths ${JSON.stringify(results)}; backend admission, registry, deterministic/zero captures and atomic rejection`;
}
