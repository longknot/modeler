import { transformWithEsbuild } from 'vite';
import { browsers, runBrowserPage, startServer } from './browser-harness.js';

const executable = browsers()[0];
if (!executable) throw Error('Chromium is required; set CHROME_PATH');
const fixture = await transformWithEsbuild(
  `
const source = \`startshape S
duration 2
linerule P
rule S {HARD {x -.6} SOFT {x .6}}
rule HARD : TURN {BALL {s .25 R 1}}
rule SOFT dynamic {MOVETO {} LINETO(P) {z .5 B 1}}
rule P : BREATHE {6*{rz 60} VERTEX {x .1} CLOSE CAP}
rule TURN fps 1 {FRAME {} FRAME {rz 30}}
rule BREATHE fps 1 {FRAME {} FRAME {s 2}}\`;
async function check(create) {
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;document.body.append(canvas);
 const backend=await create(canvas);const states=[];const submit=backend.uploadParts.bind(backend);
 backend.uploadParts=parts=>{submit(parts);states.push(parts)};
 const view=createModeler({backend});
 try {
  view.resize(128,128,1);const result=view.compile(source);if(!result.ok)throw Error(JSON.stringify(result));
  const first=states[0];if(first.length<2)throw Error('Missing mixed partitions');
  for(const time of [0,.5,.1,.5]){
   view.seek(time);const parts=states.at(-1);if(parts[0]!==first[0])throw Error('Rigid part was replaced');
   const pixels=await backend.capturePixels(128,128);let red=0,blue=0;
   for(let i=0;i<pixels.length;i+=4){if(pixels[i]>30&&pixels[i]>pixels[i+2]*2)red++;if(pixels[i+2]>30&&pixels[i+2]>pixels[i]*2)blue++}
   if(red<5||blue<5)throw Error('Mixed capture lost a part: '+JSON.stringify({time,red,blue}));
  }
  const a=view.exportSTL();view.seek(.1);view.seek(.5);const b=view.exportSTL();
  if(a.length!==b.length||a.some((v,i)=>v!==b[i]))throw Error('Nondeterministic mixed export');
  const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const triangle=(z,color)=>({positions:new Float32Array([-.6,-.6,z,1,.6,-.6,z,1,0,.6,z,1]),normals:new Float32Array([0,0,1,0,0,1,0,0,1]),colors:new Float32Array([...color,...color,...color]),weights:new Float32Array(12),bones:new Uint16Array(3)});
  const near=triangle(.25,[1,0,0,1]),far=triangle(.75,[0,0,1,1]),equal=triangle(.25,[0,0,1,1]);
  const center=async(parts,red)=>{
   backend.uploadParts(parts);backend.render({viewProjection:identity,bones:[identity],cameraPosition:[0,0,2]});
   const pixels=await backend.capturePixels(128,128);const i=(64*128+64)*4;
   if(red ? !(pixels[i]>30&&pixels[i]>pixels[i+2]*2) : !(pixels[i+2]>30&&pixels[i+2]>pixels[i]*2))throw Error('Partition depth/order failed '+JSON.stringify({red,pixel:[...pixels.slice(i,i+4)]}));
  };
  await center([near,far],true);await center([far,near],true);
  await center([near,equal],false);await center([equal,near],true);
  return {parts:first.length,capture:'red rigid + blue dynamic',depth:'shared across reordered parts',order:'equal-depth order preserved',exportBytes:b.length};
 }finally{view.dispose();canvas.remove()}
}
const gl=await check(canvas=>createWebGL2Backend(canvas));
if(!navigator.gpu)throw Error('WebGPU required for strict mixed conformance');
const gpu=await check(canvas=>createWebGPUBackend(canvas));
document.querySelector('#out').textContent=JSON.stringify({gl,gpu});
`,
  'strict-browser.ts',
  { loader: 'ts', target: 'es2022' },
);
const html = `<!doctype html><html><body><pre id="out">running</pre><script type="module">
import {createModeler} from '/modeler.es.js';
import {createWebGL2Backend,createWebGPUBackend} from '/render.js';
try { ${fixture.code} } catch(error) { document.querySelector('#out').textContent=JSON.stringify({error:String(error)}); }
</script></body></html>`;
const server = await startServer(html);
try {
  const output = await runBrowserPage(executable, server.url, [
    '--enable-unsafe-webgpu',
    '--use-vulkan=swiftshader',
    '--enable-features=Vulkan',
    '--disable-vulkan-surface',
  ]);
  const result = JSON.parse(output) as { error?: string; gl?: unknown; gpu?: unknown };
  if (result.error || !result.gl || !result.gpu) throw Error(JSON.stringify(result));
  process.stdout.write(`[ANIM-R048] [ANIM-R049] [RND-R175] PASS ${output}\n`);
} finally {
  await server.close();
}
