// Exercise the actual production trace loop with a directed diffuse sample.
export async function photonTransportProbe(create) {
  const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
  const { buildPhotonIndex } = await import('/src/render/pathtracer/photon-data.ts');
  const { IDENTITY } = await import('/src/render/pathtracer/scene.ts');
  const b = await create(document.createElement('canvas'), {
    captureSamples: 1,
    maxSurfaceInteractions: 8,
    indirectLighting: { mode: 'stochastic', isolate: true },
    photonMapping: { mode: 'caustics', photons: 1 },
  });
  try {
    const start = TRACE_SHADER.indexOf('fn sampleDiffuse(');
    const end = TRACE_SHADER.indexOf('// Ideal diffuse/mirror mixture.', start);
    const source = `${TRACE_SHADER.slice(0, start)}fn sampleDiffuse(surface:Surface,u:f32,v:f32)->Scatter{return Scatter(vec3<f32>(-1,0,0),surface.albedo,1.0,0u);}\n${TRACE_SHADER.slice(end)}
@compute @workgroup_size(1) fn transportProbe(@builtin(global_invocation_id) id:vec3<u32>){
 if(any(id!=vec3<u32>(0))){return;}
 var origin=vec3<f32>(.5,1,0);var direction=vec3<f32>(1,0,0);
 if((state.options.z&1u)>0u){direction=vec3<f32>(-1,0,0);}
 if((state.options.z&2u)>0u){origin=vec3<f32>(.75,1,0);}
 accumulation[0]=vec4<f32>(trace(origin,direction,1e20,0u),1);
}`;
    const module = b.device.createShaderModule({ code: source });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === 'error')) throw Error(JSON.stringify(info.messages));
    const pipelines = [];
    for (const isolated of [0, 1])
      for (const on of [0, 1])
        pipelines.push(
          await b.device.createComputePipelineAsync({
            layout: 'auto',
            compute: {
              module,
              entryPoint: 'transportProbe',
              constants: { PHOTON_MAPPING: on, PHOTON_DEPTH: 4, ISOLATE_INDIRECT: isolated },
            },
          }),
        );
    const material = {
      model: 'surface-v1',
      baseColor: [1, 1, 1],
      reflectivity: 1,
      metallicity: 0,
      transmission: 0,
      glossiness: 1,
      ior: 1.5,
      emission: [0, 0, 0],
    };
    for (const kind of ['covered', 'unsupported', 'later', 'prefix']) {
      const positions = [];
      const ids = [];
      const facet = (x, y, id) => {
        const t = 0.1 / Math.sqrt(2);
        for (const [dt, z] of [
          [-t, -0.1],
          [t, -0.1],
          [0, 0.2],
        ])
          positions.push(x + dt, y + dt, z, 1);
        ids.push(id);
      };
      facet(0, 0, 0);
      facet(0, 1, kind === 'unsupported' ? 1 : 0);
      facet(1, 1, 0xffffffff);
      if (kind === 'later') facet(0.5, 1, 0xffffffff);
      const n = positions.length / 4;
      const geometry = {
        positions: Float32Array.from(positions),
        normals: new Float32Array(n * 3),
        colors: new Float32Array(n * 4).fill(1),
        weights: new Float32Array(n * 4),
        bones: new Uint16Array(n),
        materials:
          kind === 'unsupported' ? [material, { ...material, transmission: 1 }] : [material],
        materialIds: Uint32Array.from(ids),
      };
      if (kind === 'unsupported') {
        // SPEC0370 RND-R101 supersedes the older glass-in-photon fallback probe.
        let rejected = false;
        try {
          b.upload(geometry);
        } catch (error) {
          rejected = error.code === 'RND-E006';
        }
        if (!rejected) throw Error('Photon backend accepted unsupported glass');
        continue;
      }
      b.upload(geometry);
      // Seed bit selects only the diagnostic camera ray; the production trace is unchanged.
      b.options.seed = kind === 'prefix' ? 1 : kind === 'later' ? 2 : 0;
      const frame = {
        viewProjection: IDENTITY,
        lights: [{ position: [-1, 0, 0], color: [1, 1, 1], radius: 0.1 }],
      };
      b.render(frame);
      await b.photonJob.promise;
      await b.device.queue.onSubmittedWorkDone();
      const lookup = b.accepted.emission.lookup;
      const empty = buildPhotonIndex(new Float32Array(0), 0.2, lookup, 4);
      b.photonCache = empty;
      b.photonJob = { promise: Promise.resolve(empty), pending: false, readers: 0 };
      const results = [];
      for (const pipeline of pipelines.slice(
        kind === 'prefix' ? 0 : 2,
        kind === 'prefix' ? 2 : 4,
      )) {
        b.trace = pipeline;
        results.push(await b.capturePixels(1, 1));
      }
      const baseline = results[0][0];
      const mapped = results[1][0];
      if (baseline <= 0) throw Error(`No ordinary signal in ${kind}`);
      if (kind === 'covered' && mapped !== 0)
        throw Error('Empty photon cache allowed rare-hit fallback');
      if (kind !== 'covered' && baseline !== mapped)
        throw Error(`Photon mode removed ${kind} LIGHT path: ${baseline}/${mapped}`);
    }
  } finally {
    b.dispose();
  }
  return 'covered zero replacement/unsupported glass rejection/later diffuse/pure-mirror prefix PASS';
}
