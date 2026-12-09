export async function runReflectionTargetProbes() {
  const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
  const { attributeBoneTable } = await import('/src/render/pathtracer/bone-table.ts');
  const { packScene, IDENTITY } = await import('/src/render/pathtracer/scene.ts');
  const { buildReflectionTargets } = await import('/src/render/pathtracer/reflection-targets.ts');
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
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
@compute @workgroup_size(1) fn gateProbe(){
 accumulation[0]=vec4<f32>(select(0.0,1.0,suppressReflectedLight(true,1u,1u,0u,vec3<f32>(0))),select(0.0,1.0,suppressReflectedLight(true,1u,0u,0u,vec3<f32>(0))),select(0.0,1.0,suppressReflectedLight(true,2u,1u,0u,vec3<f32>(0))),select(0.0,1.0,suppressReflectedLight(false,3u,1u,0u,vec3<f32>(0))));
}
@compute @workgroup_size(1) fn originProbe(){let hit=connectionMirror(vec3<f32>(0,0,-EPSILON),normalize(vec3<f32>(1,0,0.5)),0u);accumulation[0]=vec4<f32>(select(0.0,1.0,hit.triangle==0xffffffffu));}
@compute @workgroup_size(1) fn chainProbe(){accumulation[0]=vec4<f32>(trace(vec3<f32>(0,0,-1),vec3<f32>(0,0,1),2.0,0u),1);}
`,
  });
  const run = async (entryPoint, constants, resources) => {
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint, constants },
    });
    const entries = resources.map(([binding, buffer]) => ({ binding, resource: { buffer } }));
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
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
  const material = {
    model: 'surface-v1',
    baseColor: [1, 1, 1],
    emission: [0, 0, 0],
    reflectivity: 1,
    metallicity: 0,
    transmission: 0,
    glossiness: 1,
    ior: 1.5,
  };
  const geometry = (points) => ({
    positions: Float32Array.from(points),
    normals: new Float32Array((points.length / 4) * 3),
    colors: new Float32Array(points.length).fill(1),
    weights: new Float32Array(points.length),
    bones: new Uint16Array(points.length / 4),
  });
  const p = [-3, -3, 0, 1, 3, -3, 0, 1, 0, 3, 0, 1, -3, -3, -2, 1, 3, -3, -2, 1, 0, 3, -2, 1];
  const g = {
    ...geometry(p),
    materials: [material],
    materialIds: Uint32Array.from([0xffffffff, 0]),
  };
  const scene = packScene(g);
  const registry = buildReflectionTargets(scene, g, [IDENTITY]);
  const state = new Float32Array(72);
  state.set([1.5, 0, 0.5, 0.15], 32);
  state[67] = 1;
  const gateResources = [
    [1, out],
    [3, buffer(state, 64)],
    [10, buffer(registry.data)],
  ];
  for (const [budget, broad, expected] of [
    [1, false, [1, 0, 0, 0]],
    [1, true, [1, 1, 1, 0]],
    [0, true, [0, 0, 0, 0]],
  ]) {
    const actual = await run(
      'gateProbe',
      { TARGET_CANDIDATES: budget, SUPPRESS_UNTARGETED: +broad, SUPPRESS_CHAINS: +broad },
      gateResources,
    );
    check(
      actual.every((v, i) => v === expected[i]),
      `Suppression gate ${budget}/${broad}: ${actual}`,
    );
  }
  const originGeometry = {
    ...geometry([...p.slice(0, 12), -10, -10, 1, 1, 10, -10, 1, 1, 0, 10, 1, 1]),
    materials: [material],
    materialIds: Uint32Array.from([0xffffffff, 0]),
  };
  const originScene = packScene(originGeometry);
  const originRegistry = buildReflectionTargets(originScene, originGeometry, [IDENTITY]);
  const originState = new Float32Array(72);
  new Uint32Array(originState.buffer)[26] = 2;
  new Uint32Array(originState.buffer).set([Math.max(1, originScene.attributes.length / 4), 1], 68);
  const originResult = await run('originProbe', { TARGET_CANDIDATES: 1 }, [
    [0, buffer(originScene.packed)],
    [1, out],
    [3, buffer(originState, 64)],
    [4, dummy],
    [5, dummy],
    [6, buffer(attributeBoneTable(originScene.attributes, { viewProjection: IDENTITY }, 1))],
    [10, buffer(originRegistry.data)],
  ]);
  check(
    originResult[0] === 1,
    'Connection validation crossed receiver surface instead of preserving proposal origin',
  );
  const hash = (value) => {
    let x = value >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
  };
  const random = (dimension) => (hash(hash(0x9e3779b9) ^ hash(dimension * 17)) >>> 8) / 16777216;
  const u = random(2);
  const angle = 2 * Math.PI * random(3);
  const direction = [
    -Math.sqrt(u) * Math.cos(angle),
    Math.sqrt(u) * Math.sin(angle),
    -Math.sqrt(1 - u),
  ];
  const normalize = (v) => {
    const length = Math.hypot(...v);
    return v.map((c) => c / length);
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const quad = (p, n) => {
    const t = normalize(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
    const b = cross(n, t);
    const vertex = (x, y) => [...p.map((v, i) => v + 0.3 * (x * t[i] + y * b[i])), 1];
    return [
      ...vertex(-1, -1),
      ...vertex(1, -1),
      ...vertex(1, 1),
      ...vertex(-1, -1),
      ...vertex(1, 1),
      ...vertex(-1, 1),
    ];
  };
  const m1 = direction.map((v) => v * 2);
  const m2 = m1.map((v, i) => v + (i === 0 ? 2 : 0));
  const light = m2.map((v, i) => v + (i === 1 ? 2 : 0));
  const n1 = normalize(direction.map((v, i) => v - (i === 0 ? 1 : 0)));
  const n2 = normalize([1, -1, 0]);
  const chain = {
    ...geometry([...p.slice(0, 12), ...quad(m1, n1), ...quad(m2, n2)]),
    materials: [{ ...material, reflectivity: 0 }, material],
    materialIds: Uint32Array.from([0, 1, 1, 1, 1]),
  };
  const packed = packScene(chain);
  const uniforms = new Float32Array(72);
  const ints = new Uint32Array(uniforms.buffer);
  ints.set([1, 1, 5, 0], 24);
  ints[28] = 4;
  uniforms.set([...light, 0.3], 32);
  uniforms.set([1, 1, 1], 48);
  uniforms[67] = 1;
  ints.set([Math.max(1, packed.attributes.length / 4), 1], 68);
  const resources = [
    [0, buffer(packed.packed)],
    [1, out],
    [3, buffer(uniforms, 64)],
    [4, dummy],
    [5, dummy],
    [6, buffer(attributeBoneTable(packed.attributes, { viewProjection: IDENTITY }, 1))],
    [7, buffer(packed.shading)],
    [9, dummy],
    [10, dummy],
  ];
  const values = [];
  for (const suppress of [false, true])
    values.push(
      await run(
        'chainProbe',
        {
          TARGET_CANDIDATES: 1,
          SUPPRESS_UNTARGETED: 0,
          SUPPRESS_CHAINS: +suppress,
          NORMAL_MAPS: 0,
          ISOLATE_INDIRECT: 1,
        },
        resources,
      ),
    );
  check(values[0][0] > 1, 'Chained-mirror fixture failed to hit emitter');
  check(
    values[1].slice(0, 3).every((v) => v === 0),
    'Main trace did not suppress chained mirrored light',
  );
  for (const b of owned) b.destroy();
  device.destroy();
  return 'PASS reflection suppression gates and main chained path';
}
