// Directed GPU bake oracle: finite45-degree facets form a known staircase path.
export async function photonChainProbe(device) {
  const { PhotonMapper } = await import('/src/render/pathtracer/photons.ts');
  const { buildPhotonTargets } = await import('/src/render/pathtracer/photon-data.ts');
  const { attributeBoneTable } = await import('/src/render/pathtracer/bone-table.ts');
  const { packScene, refit, IDENTITY } = await import('/src/render/pathtracer/scene.ts');
  const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
  const { photonBakeShader } = await import('/src/render/pathtracer/photon-shaders.ts');
  const points = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
    [2, 2],
    [2, 3],
  ];
  const material = {
    model: 'surface-v1',
    baseColor: [0.5, 0.6, 0.7],
    metallicity: 1,
    reflectivity: 0,
    transmission: 0,
    glossiness: 1,
    ior: 1.5,
    emission: [0, 0, 0],
  };
  const diffuse = { ...material, baseColor: [1, 1, 1], metallicity: 0 };
  const mapper = new PhotonMapper(device, 4);
  const code = photonBakeShader(TRACE_SHADER)
    .replace('random(index,0u,0u,1000u)*header.y', '0.0')
    .replace('sqrt(random(index,0u,0u,1001u))', '(2.0/3.0)')
    .replace('let v=random(index,0u,0u,1002u);', 'let v=0.5;');
  const module = device.createShaderModule({ code });
  const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
  if (errors.length) throw Error(errors.map((e) => e.message).join('\n'));
  mapper.pipeline = device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module, entryPoint: 'bakePhotons', constants: { PHOTON_DEPTH: 4 } },
  });
  try {
    for (const [mirrors, unsupported] of [
      [1, false],
      [2, false],
      [3, false],
      [4, false],
      [5, false],
      [2, true],
    ]) {
      const vertices = [];
      const ids = [];
      for (let i = 0; i <= mirrors; i++) {
        const p = points[i];
        const t = 0.1 / Math.sqrt(2);
        for (const [dt, z] of [
          [-t, -0.1],
          [t, -0.1],
          [0, 0.2],
        ])
          vertices.push(p[0] + dt, p[1] + dt, z, 1);
        ids.push(i === mirrors ? 1 : unsupported && i === 1 ? 2 : 0);
      }
      const n = vertices.length / 4;
      const geometry = {
        positions: Float32Array.from(vertices),
        normals: new Float32Array(n * 3),
        colors: new Float32Array(n * 4).fill(1),
        weights: new Float32Array(n * 4),
        bones: new Uint16Array(n),
        materialIds: Uint32Array.from(ids),
        materials: [material, diffuse, { ...material, metallicity: 0, transmission: 1 }],
      };
      const scene = packScene(geometry);
      const bounds = refit(scene, [IDENTITY]);
      const targets = buildPhotonTargets(scene, geometry, [IDENTITY], 0.2, 1);
      const state = new Float32Array(72);
      const u = new Uint32Array(state.buffer);
      u.set([1, 1, scene.packed.length / 36, 0], 24);
      u.set([8, 1, 17, 3 | (scene.bvh.nodeCount << 2)], 28);
      state.set([-1, 0, 0, 0], 32);
      state.set([2, 3, 4], 48);
      state[67] = 1;
      u.set([Math.max(1, scene.attributes.length / 4), 1], 68);
      const cache = await mapper.start(
        targets,
        [
          scene.packed,
          bounds,
          scene.bvh.indices,
          attributeBoneTable(scene.attributes, { viewProjection: IDENTITY }, 1),
          scene.shading,
        ],
        state,
        0.2,
        () => true,
      ).promise;
      const expected = mirrors <= 4 && !unsupported ? 1 : 0;
      if (cache.deposits !== expected)
        throw Error(`Mirror chain${mirrors}/unsupported${unsupported} deposits${cache.deposits}`);
      if (expected) {
        if (cache.depthDeposits[mirrors - 1] !== 1) throw Error('Wrong photon depth bank');
        const at = cache.data[4] * 4;
        const area = targets.data[6];
        const probability = targets.data[7] / targets.data[1];
        for (let k = 0; k < 3; k++) {
          const f0 = material.baseColor[k];
          const fresnel = f0 + (1 - f0) * (1 - Math.SQRT1_2) ** 5;
          const predicted =
            (([2, 3, 4][k] * area * Math.SQRT1_2) / probability) * fresnel ** mirrors;
          if (Math.abs(cache.data[at + 8 + k] / predicted - 1) > 2e-4)
            throw Error(`Chain flux/Fresnel${mirrors}: ${cache.data[at + 8 + k]}/${predicted}`);
        }
      }
    }
    if (mapper.scratch.size) throw Error('Chain fixture scratch leaked');
  } finally {
    mapper.dispose();
  }
  return '1..4 chains/depth5 cutoff/unsupported chain/Fresnel PASS';
}
