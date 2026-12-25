import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 600));
  });
  await page.route('**/__effects__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__effects__', url).href);
  await page.evaluate(async () => {
    const { createWebGPUBackend, createWebGL2Backend } = await import('/src/render/index.ts');
    const check = (v, m) => {
      if (!v) throw Error(m);
    };
    const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const frame = {
      viewProjection: Float32Array.of(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1),
      bones: [identity, identity],
      cameraPosition: [0, 3, 0],
      lights: [{ position: [0.8, 1, 0], color: [0.65, 0.65, 0.65], radius: 0.12 }],
    };
    function panel(w, y, bone) {
      const positions = new Float32Array(
        [
          [-w, -w],
          [w, -w],
          [w, w],
          [-w, -w],
          [w, w],
          [-w, w],
        ].flatMap(([x, z]) => [x, y, z, 1]),
      );
      return {
        positions,
        normals: Float32Array.from({ length: 18 }, (_, i) => +(i % 3 === 1)),
        weights: new Float32Array(24),
        colors: new Float32Array(24).fill(0.8),
        bones: new Uint16Array(6).fill(bone),
      };
    }
    frame.viewProjection[5] = 0.6;
    frame.time = 0.25;
    const material = {
      model: 'surface-v1',
      baseColor: [1, 1, 1],
      glossiness: 0.5,
      metallicity: 0.25,
      transmission: 0,
      ior: 1.5,
      emission: [0, 0, 0],
      reflectivity: 0.2,
    };
    function tile(w, y, x = 0) {
      const shape = panel(w, y, 0);
      for (let i = 0; i < shape.positions.length; i += 4) shape.positions[i] += x;
      return { ...shape, materials: [material], materialIds: new Uint32Array(2) };
    }
    const parts = [tile(1, 0), tile(0.16, 0.6), tile(0.16, -0.6, 0.6)];
    for (const [name, create] of [
      ['gl', createWebGL2Backend],
      ['gpu', createWebGPUBackend],
    ]) {
      const gl = name === 'gl';
      const canvas = document.createElement('canvas');
      const surfaceShader = gl
        ? `vec4 shadeSurface(vec4 shaded,vec3 base,vec3 normal,vec3 eye){
        if(reflectionPass())return vec4(aux_mask(vec2(.5,.25)).r,0.,0.,1.);
        if(abs(vWorldPosition.y)>.001)return vec4(0.,1.,0.,1.);
        return vec4(planarReflection(vWorldPosition,vec2(0.)).rgb,1.);
      }`
        : `fn shadeSurface(v:Vertex,shaded:vec4<f32>,base:vec3<f32>,normal:vec3<f32>,eye:vec3<f32>)->vec4<f32>{
        if(reflectionPass()){return vec4<f32>(aux_mask(vec2<f32>(.5,.25)).r,0.,0.,1.);}
        if(abs(v.world.y)>.001){return vec4<f32>(0.,1.,0.,1.);}
        return vec4<f32>(planarReflection(v.world,vec2<f32>(0.)).rgb,1.);
      }`;
      const postShader = gl
        ? `vec4 postProcess(vec2 uv,vec2 size,float time){
        vec4 c=sceneColor(uv,0.);
        return vec4(c.r,c.g+aux_mask(vec2(.5,.75)).r,sceneDepth(uv)*.5+time+size.x/1024.,1.);
      }`
        : `fn postProcess(uv:vec2<f32>,size:vec2<f32>,time:f32)->vec4<f32>{
        let c=sceneColor(uv,0.);
        return vec4<f32>(c.r,c.g+aux_mask(vec2<f32>(.5,.75)).r,sceneDepth(uv)*.5+time+size.x/1024.,1.);
      }`;
      const mask = { width: 1, height: 2, data: Uint8Array.of(180, 0, 0, 255, 42, 0, 0, 255) };
      const backend = await Promise.resolve(
        create(canvas, {
          planarReflection: { roughness: 0 },
          surfaceShader,
          postShader,
          auxiliaryImages: { mask },
          shadows: { mode: 'contact', resolution: 128 },
        }),
      ).catch((error) => {
        throw Error(error.log ?? error.message);
      });
      mask.data.fill(0);
      backend.resize(128, 96, 1);
      backend.uploadParts(parts);
      backend.render(frame);
      for (const size of [64, 128, 64]) {
        const pixels = await backend.capturePixels(size, size);
        const sample = (x, y) =>
          pixels.slice(
            4 * (Math.floor(y * size) * size + Math.floor(x * size)),
            4 * (Math.floor(y * size) * size + Math.floor(x * size)) + 4,
          );
        const floor = sample(0.5, 0.68);
        const object = sample(0.5, 0.32);
        const clipped = sample(0.8, 0.32);
        check(
          Math.abs(floor[0] - 180) < 3 &&
            Math.abs(floor[1] - 42) < 3 &&
            Math.abs(floor[2] - 255 * (0.5 + size / 1024)) < 3,
          `${name} floor ${floor}`,
        );
        check(
          object[0] < 3 && object[1] > 250 && object[2] < floor[2] - 30,
          `${name} object ${object}`,
        );
        check(clipped[0] < 3, `${name} clipped ${clipped}`);
      }
      backend.resize(80, 80, 1);
      backend.render(frame);
      check(backend.isAvailable(), `${name} unavailable`);
      backend.dispose();
      const direct = await create(document.createElement('canvas'), {
        planarReflection: { roughness: 0, strength: 1 },
      });
      direct.resize(64, 64, 1);
      direct.uploadParts([panel(1, 0, 0), ...parts.slice(1)]);
      direct.render(frame);
      const automatic = await direct.capturePixels(64, 64);
      check(
        automatic[4 * (43 * 64 + 32)] > 20 && automatic[4 * (43 * 64 + 12)] < 3,
        `${name} automatic receiver`,
      );
      direct.dispose();
      const standalone = await create(document.createElement('canvas'), {
        ...(gl ? {} : { sampleCount: 1 }),
        postShader: gl
          ? 'vec4 postProcess(vec2 uv, vec2 size, float time){return vec4(sceneDepth(uv),time,sceneColor(uv,2.).r,1.);}'
          : 'fn postProcess(uv:vec2<f32>,size:vec2<f32>,time:f32)->vec4<f32>{return vec4<f32>(sceneDepth(uv),time,sceneColor(uv,2.).r,1.);}',
      });
      standalone.resize(75, 63, 1);
      const before = await standalone.capturePixels(19, 17);
      check(before[0] === 0 && before[1] === 0, `${name} expected clear before first frame`);
      standalone.render(frame);
      const empty = await standalone.capturePixels(19, 17);
      check(
        empty[0] === 255 && Math.abs(empty[1] - 64) < 2 && empty[2] === 0,
        `${name} post on empty scene`,
      );
      standalone.dispose();
      const auxiliaryOnly = await create(document.createElement('canvas'), {
        auxiliaryImages: {
          dataMap: { width: 1, height: 1, data: Uint8Array.of(16, 123, 25, 255) },
        },
        surfaceShader: gl
          ? 'vec4 shadeSurface(vec4 shaded,vec3 base,vec3 normal,vec3 eye){return aux_dataMap(vec2(.5));}'
          : 'fn shadeSurface(v:Vertex,shaded:vec4<f32>,base:vec3<f32>,normal:vec3<f32>,eye:vec3<f32>)->vec4<f32>{return aux_dataMap(vec2<f32>(.5));}',
        shadows: { mode: 'pcss', resolution: 128 },
      });
      auxiliaryOnly.resize(64, 64, 1);
      auxiliaryOnly.upload(tile(1, 0));
      auxiliaryOnly.render(frame);
      const data = await auxiliaryOnly.capturePixels(32, 32);
      check(data[4 * (16 * 32 + 16) + 1] === 123, `${name} auxiliary-only sample`);
      auxiliaryOnly.dispose();
    }
  });
  console.log('PASS raster effects');
});
