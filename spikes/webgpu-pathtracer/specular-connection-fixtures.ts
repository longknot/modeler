import { normalMapSource } from './normal-map-source.js';
import normal from './normal-map.wgsl?raw';
import trace from './trace.wgsl?raw';
export async function checkSpecularConnectionMath() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('GPU required');
  const device = await adapter.requestDevice();
  const output = device.createBuffer({
    size: 64,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size: 64,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const module = device.createShaderModule({
      code: `${normalMapSource(trace, normal)}
@group(1) @binding(0) var<storage,read_write> result:array<vec4<f32>>;
@compute @workgroup_size(1) fn mathProbe(){
 let x=vec3<f32>(0,0,3);let z=vec3<f32>(0,0,4);let c=vec3<f32>(0);
 let axial=sphereConnection(x,z,c,1);result[0]=vec4<f32>(axial.position,f32(axial.valid));
 result[1].x=sphereJacobian(x,z,axial.position,axial.normal,1,vec3<f32>(1,0,0),vec3<f32>(0,1,0));
 let off=vec3<f32>(2,0,4);let solved=sphereConnection(x,off,c,1);
 let e1=vec3<f32>(1,0,0);let e2=vec3<f32>(0,1,0);let h=.01;
 let a=sphereConnection(x,off+h*e1,c,1);let b=sphereConnection(x,off-h*e1,c,1);
 let d=sphereConnection(x,off+h*e2,c,1);let e=sphereConnection(x,off-h*e2,c,1);
 let w1=(normalize(a.position-x)-normalize(b.position-x))/(2*h);
 let w2=(normalize(d.position-x)-normalize(e.position-x))/(2*h);
 result[1].y=sphereJacobian(x,off,solved.position,solved.normal,1,e1,e2);
 result[1].z=abs(dot(normalize(solved.position-x),cross(w1,w2)));
 result[1].w=length(reflect(normalize(solved.position-x),solved.normal)-normalize(off-solved.position));
 result[2]=vec4<f32>(solved.position,f32(solved.valid));
 result[3]=vec4<f32>(f32(sphereConnection(x,vec3<f32>(0,0,-4),c,1).valid),f32(sphereConnection(c,z,c,1).valid),0,0);
}`,
    });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === 'error'))
      throw Error(info.messages.map((m) => m.message).join('\n'));
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'mathProbe' },
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(1),
      entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const empty = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [] });
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, empty);
    pass.setBindGroup(1, group);
    pass.dispatchWorkgroups(1);
    pass.end();
    enc.copyBufferToBuffer(output, 0, read, 0, 64);
    device.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = Array.from(new Float32Array(read.getMappedRange().slice(0)));
    read.unmap();
    if (
      values[3] !== 1 ||
      Math.abs((values[2] ?? 0) - 1) > 1e-5 ||
      Math.abs((values[4] ?? 0) - 1 / 289) > 1e-6 ||
      values[11] !== 1 ||
      Math.abs((values[5] ?? 0) / (values[6] ?? 1) - 1) > 0.02 ||
      (values[7] ?? 1) > 2e-4 ||
      values[12] !== 0 ||
      values[13] !== 0
    )
      throw Error(`Sphere connection/Jacobian probes: ${JSON.stringify(values)}`);
    return values;
  } finally {
    output.destroy();
    read.destroy();
    device.destroy();
  }
}
