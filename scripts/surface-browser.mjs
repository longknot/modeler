import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 600));
  });
  await page.route('**/__surface__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__surface__', url).href);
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
    const floor = panel(1, 0, 0);
    const box = panel(0.2, 0.4, 1);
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
    const images = { pixel: { width: 1, height: 1, data: Uint8Array.of(128, 0, 0, 255) } };
    for (const [name, create] of [
      ['gl', createWebGL2Backend],
      ['gpu', createWebGPUBackend],
    ]) {
      for (const mode of [null, 'contact', 'pcss']) {
        const gl = name === 'gl';
        const shadow =
          mode === 'contact'
            ? gl
              ? 'contactFactor(vWorldPosition)'
              : 'contactFactor(vertex.world)'
            : gl
              ? 'visibility(0,vWorldPosition,normal)'
              : 'visibility(0u,vertex.world,normal)';
        const surfaceShader = gl
          ? `vec4 shadeSurface(vec4 shaded,vec3 base,vec3 normal,vec3 eye){
          ${
            mode
              ? `float factor=${shadow};
          float r=texture(uMaterialImage,vWeight.xy).r;
          return vec4(.5*(base.r+r),uEmissionMetal.w+uTime,uSurface.x*cameraForward().z*factor,shaded.a);`
              : 'return vec4(1.,0.,1.,1.);'
          }
        }`
          : `fn shadeSurface(vertex:Vertex,shaded:vec4<f32>,base:vec3<f32>,normal:vec3<f32>,eye:vec3<f32>)->vec4<f32>{
          ${
            mode
              ? `let factor=${shadow};
          let r=textureSampleLevel(baseImage,baseSampler,vertex.weight.xy,0.).r;
          return vec4<f32>(.5*(base.r+r),vertex.emission.w+state.time,vertex.surface.x*cameraForward().z*factor,shaded.a);`
              : 'return vec4<f32>(1.,0.,1.,1.);'
          }
        }`;
        const backend = await Promise.resolve(
          create(document.createElement('canvas'), {
            surfaceShader,
            ...(mode ? { images, shadows: { mode, resolution: 256, strength: 1 } } : {}),
          }),
        ).catch((e) => {
          throw Error(e.log ?? e.message);
        });
        backend.resize(64, 64, 1);
        const tile = {
          ...floor,
          materials: [
            mode
              ? {
                  ...material,
                  texture: 'pixel',
                  textureWrap: 'repeat',
                  textureFilter: 'nearest',
                  uvScale: [1, 1],
                  uvOffset: [0, 0],
                }
              : material,
          ],
          materialIds: new Uint32Array(2),
        };
        const pixel = (x) => 4 * (32 * 64 + Math.floor(32 * (x + 1)));
        backend.upload(box);
        backend.render({ ...frame, time: 0.25 });
        const legacy = await backend.capturePixels(64, 64);
        const center = pixel(0);
        if (!mode)
          check(legacy[center + 1] > 0, `${name} constant hook leaked into the legacy draw`);
        const shadowIndex = pixel(mode === 'contact' ? -0.24 : -0.52) + 2;
        let clear;
        for (const mixed of [false, true]) {
          if (mixed) backend.uploadParts([tile, box]);
          else backend.upload(tile);
          backend.render({ ...frame, time: 0.25 });
          const pixels = await backend.capturePixels(64, 64);
          if (!mixed) clear = pixels[shadowIndex];
          else {
            check(
              legacy
                .slice(center, center + 3)
                .every((c, i) => Math.abs(pixels[center + i] - c) < 3),
              `${name} ${mode} legacy draw mismatch`,
            );
            if (mode)
              check(
                clear - pixels[shadowIndex] > 5,
                `${name} ${mode} missing shadow ${clear} vs ${pixels[shadowIndex]}`,
              );
          }
          const rgb = pixels.slice(4 * (32 * 64 + 52), 4 * (32 * 64 + 52) + 3);
          check(
            (mode ? [55, 128, 128] : [255, 0, 255]).every((c, i) => Math.abs(rgb[i] - c) < 3),
            `${name} ${mode} mixed=${mixed} got ${rgb}`,
          );
        }
        backend.dispose();
      }
    }
  });
  console.log('PASS native surface shaders');
});
