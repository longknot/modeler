// [RND-R235] Native surface and post input bindings, including capture.
import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') console.log(message.text().slice(0, 800));
  });
  await page.route('**/__interactive__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__interactive__', url).href);
  for (const backend of ['sync', 'webgl2', 'webgpu']) {
    const result = await page.evaluate(async (technology) => {
      const { createModeler, createModelerAsync } = await import('/src/index.ts');
      const element = document.createElement('canvas');
      element.style.cssText = 'width:320px;height:160px';
      document.body.append(element);
      const surfaceShader = {
        webgl2: `vec4 shadeSurface(vec4 src,vec3 base,vec3 normal,vec3 eye){
 return vec4(app_color().rg,app_dark()?1.:0.,1.);}`,
        webgpu: `fn shadeSurface(vertex:Vertex,src:vec4<f32>,base:vec3<f32>,normal:vec3<f32>,eye:vec3<f32>)->vec4<f32>{
 return vec4<f32>(app_color().rg,select(0.,1.,app_dark()),1.);}`,
      };
      const postShader = {
        webgl2:
          'vec4 postProcess(vec2 uv,vec2 size,float time){vec4 c=sceneColor(uv,0.);return vec4(c.r,app_clock(),c.b,1.);}',
        webgpu:
          'fn postProcess(uv:vec2<f32>,size:vec2<f32>,time:f32)->vec4<f32>{let c=sceneColor(uv,0.);return vec4<f32>(c.r,app_clock(),c.b,1.);}',
      };
      const uniforms = { clock: 0.5, color: [0.25, 0.25, 0], dark: true };
      const options = { element, uniforms, planarReflection: { resolutionScale: 0.5 } };
      const pending =
        technology === 'sync'
          ? createModeler({
              ...options,
              surfaceShader: surfaceShader.webgl2,
              postShader: postShader.webgl2,
            })
          : createModelerAsync({ ...options, backend: technology, surfaceShader, postShader });
      uniforms.color[0] = 1;
      const view = await pending;
      view.resize(128, 64, 2);
      const status = view.compile(`startshape S
 camerarule CAM
 rule CAM { FRAME { y 1 z -4 } }
 material PAINT {basecolor 1 1 1}
 rule S { TRI {material PAINT} }
 rule TRI { VERTEX {x -2} VERTEX {x 2} VERTEX {y 3} }`);
      if (!status.ok) throw Error(JSON.stringify(status.diagnostics));
      const point = view.project([0, 1, 0]);
      if (!point?.visible || point.x !== 160 || point.y !== 80)
        throw Error('CSS viewport mismatch');
      const read = async (expected) => {
        const blob = await view.exportPNG(64, 64);
        const image = await createImageBitmap(blob);
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        const pixel = Array.from(ctx.getImageData(32, 32, 1, 1).data);
        if (expected.some((n, i) => Math.abs(n - pixel[i]) > 2))
          throw Error(`Expected ${expected}, got ${pixel}`);
        return pixel;
      };
      const before = await read([64, 128, 255]);
      view.batch(() => {
        view.setUniforms({ color: [0.75, 0, 1] });
        view.setUniforms({ clock: 0.25, dark: false });
      });
      const after = await read([191, 64, 0]);
      // [CAM-R051] Aim away, then recover the authored framing from an offset eye.
      view.setCamera({ position: [0, 1, -4], orientation: [0, 1, 0, 0] });
      if (view.project([0, 1, 0]) !== null) throw Error('Point behind eye projected');
      view.setCamera({ position: [2, 1, -4], target: [0, 1, 0] });
      const ray = view.screenRay(160, 80);
      if (ray.origin[0] !== 2 || Math.abs(ray.direction[0] + 1 / Math.sqrt(5)) > 1e-6)
        throw Error('Override ray mismatch');
      await read([191, 64, 0]);
      view.clearCamera();
      if (view.getCameraPose().position[0] !== 0) throw Error('Camera override persisted');
      // [CAM-R055] The triangle is four world units in front of the authored eye.
      view.setProjection({ near: 0.1, far: 3 });
      if (view.project([0, 1, 0])?.visible !== false) throw Error('Far plane did not clip');
      const clipped = await read([]);
      if (Math.abs(clipped[0] - after[0]) < 10)
        throw Error('Far plane missed the captured triangle');
      view.setProjection({ near: 5, far: 600 });
      await read(clipped);
      view.setProjection({ near: 0.1 });
      await read(after);
      view.dispose();
      element.remove();
      return { before, after };
    }, backend);
    console.log(backend, result);
  }
});
