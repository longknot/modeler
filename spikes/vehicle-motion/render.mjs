import { cross, dot, ground, sub, unit } from './physics.mjs';
import { landscape } from './world.mjs';

const skyVS = `#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(uv,1.,1.);
}`;
const common = `
precision highp float;
uniform mat3 basis;
uniform vec3 eye;
uniform vec2 size;
uniform vec4 car;
uniform float height;
uniform float braking;
const vec3 sun=vec3(.283,.144,-.948);
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 a=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),u.x),u.y);
}
vec3 fogColor(vec3 ray){
 float h=max(0.,dot(ray,sun));
 return mix(vec3(.94,.539,.429),vec3(1.,.836,.548),h*h*h*h);
}
vec4 project(vec3 v){
 vec3 t=v*basis;
 return vec4(t.xy/size,t.z*1.0003-.17,t.z);
}
`;
const skyFS = `#version 300 es
${common}
in vec2 uv;
out vec4 frag;
void main(){
 vec3 dir=normalize(basis*vec3(uv*size,1.));
 float h=max(dir.y,0.);
 vec3 sky=mix(fogColor(dir),vec3(.99,.664,.45),smoothstep(.0,.13,h));
 sky=mix(sky,vec3(.17,.55,.72),smoothstep(.05,.313,h));
 sky=mix(sky,vec3(.05,.225,.408),smoothstep(.45,1.1,h));
 vec2 u=dir.xz/(max(.03,h)+.04);
 float cloud=noise(u*vec2(.63,2.25))+noise(u*vec2(1.7,6.6))*.38;
 sky=mix(sky,vec3(1.,.835,.646),smoothstep(.79,.875,cloud)*.44*smoothstep(.045,.15,h));
 float r=length(dir-sun);
 sky+=vec3(.34,.235,.11)*exp(-r*4.8);
 sky=mix(sky,vec3(1.,1.,.826),1.-smoothstep(.073,.075,r));
 frag=vec4(sky+.012*(hash(gl_FragCoord.xy)-.5),1.);
}`;
const vs = `#version 300 es
${common}
layout(location=0) in vec3 position;
layout(location=1) in vec3 color;
layout(location=2) in float road;
layout(location=3) in float bone;
uniform mat4 bones[16];
out vec3 world;
out vec3 paint;
out float kind;
void main(){
 world=road< -1.5?(bones[int(bone)]*vec4(position,1.)).xyz*100.:position;
 paint=color;
 kind=road;
 gl_Position=project(world-eye);
}`;
const fs = `#version 300 es
${common}
in vec3 world;
in vec3 paint;
in float kind;
out vec4 frag;
void main(){
 vec3 ray=world-eye;
 float dist=length(ray);
 vec3 c=paint;
 if(kind>=0.){
  vec2 p=world.xz;
  float grain=hash(floor(p*32.));
  float s=noise(p*.43),m=noise(p*2.7),g=noise(p*8.);
  float d=kind+.36*(m-.5)+.22*(s-.5);
  vec3 sand=mix(vec3(.708,.286,.166),vec3(.97,.557,.261),s*.44+noise(p*.103)*.56);
  vec3 road=mix(vec3(.784,.382,.246),vec3(.991,.634,.365),.3+.36*s+.34*m);
  float tread=abs(abs(d-2.95)-.94);
  road*=1.-.112*(1.-smoothstep(.13,.5,tread))*(.5+s);
  road*=1.-.055*(1.-smoothstep(.06,.17,abs(tread-.157)));
  road+=.072*smoothstep(4.5,5.5,d);
  c=mix(road,sand,smoothstep(5.36,6.1,d+.51*(g-.5)))*paint.r;
  c+= (.1*(g-.5)+.072*(grain-.5)-.132*step(.864,g))*max(.0,1.-dist*.025);
  vec2 v=p-car.xy;
  vec2 axis=car.zw;
  vec2 local=vec2(dot(v,axis),dot(v,vec2(axis.y,-axis.x)));
  float shadow=length(max(abs(local)-vec2(1.,1.7),vec2(0)));
  float contact=(1.-smoothstep(.0,.72+height,shadow))*exp(-height*.95);
  float tires=length((abs(local)-vec2(.94,1.32))*vec2(1.3,1.));
  contact+=.4*(1.-smoothstep(.15,.55,tires))*exp(-4.*height);
  vec2 shadowOffset=v+vec2(.66,-1.34)*(1.+height);
  float drop=length(max(abs(vec2(dot(shadowOffset,axis),dot(shadowOffset,vec2(axis.y,-axis.x))))-vec2(1.03,1.78),vec2(0)));
  c*=mix(vec3(1.),vec3(.27,.19,.3),max(min(contact,1.2),.55*(1.-smoothstep(.03,.23+.08*height,drop))));
 }else if(kind< -1.5){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 l=normalize(vec3(.7,.95,-.47));
  c=paint*(vec3(.88,.77,.77)+.33*max(dot(n,l),0.)+.19*n.y);
  c+=vec3(.37,.21,.115)*pow(max(0.,dot(reflect(normalize(ray),n),l)),12.);
  if(paint.r>.9 && paint.g<.49)c=paint+braking*vec3(.35,.2,.17);
  if(paint.r<.16 && paint.b>.24)c=mix(c,vec3(.346,.55,.596),.37+.22*n.y);
  c+=vec3(.04,.04,.055)*max(n.y,0.);
 }
 float fog=1.-exp(-.005*max(0.,dist-10.)-.000013*dist*dist);
 c=mix(c,fogColor(ray/dist),fog);
 frag=vec4(c,1.);
}`;
const dustVS = `#version 300 es
${common}
layout(location=0) in vec4 particle;
uniform float pixels;
out float alpha;
void main(){
 gl_Position=project(particle.xyz-eye);
 gl_PointSize=min(160.,pixels*(.15+1.23*particle.w)/gl_Position.w);
 alpha=.33*(1.-particle.w);
}`;
const dustFS = `#version 300 es
precision highp float;
in float alpha;
out vec4 frag;
void main(){frag=vec4(1.,.72,.44,alpha*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));}`;
export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw Error('This drive needs WebGL2. Enable hardware acceleration and reload.');
  const objects = [];
  const program = (a, b) => {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, a],
      [gl.FRAGMENT_SHADER, b],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    objects.push(() => gl.deleteProgram(p));
    return p;
  };
  const sky = program(skyVS, skyFS);
  const surface = program(vs, fs);
  const particles = program(dustVS, dustFS);
  function mesh(data, point = false, tiles = null) {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, point ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    let offset = 0;
    let i = 0;
    for (const size of point ? [4] : [3, 3, 1, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i++, size, gl.FLOAT, false, point ? 16 : 32, offset);
      offset += size * 4;
    }
    gl.bindVertexArray(null);
    objects.push(() => {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
    });
    const count = data.length / 8;
    return (list) => {
      gl.bindVertexArray(vao);
      if (list) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, list);
      }
      if (tiles) {
        const {
          eye,
          r,
          f,
          u,
          size: [sx, sy],
        } = cam;
        const nx = Math.hypot(1, sx);
        const ny = Math.hypot(1, sy);
        for (const t of tiles) {
          const a = sub(t.center, eye);
          const depth = dot(f, a);
          if (
            depth + t.radius <= 0 ||
            Math.abs(dot(a, r)) > depth * sx + t.radius * nx ||
            Math.abs(dot(a, u)) > depth * sy + t.radius * ny
          )
            continue;
          gl.drawArrays(gl.TRIANGLES, t.start, t.count);
        }
      } else gl.drawArrays(point ? gl.POINTS : gl.TRIANGLES, 0, point ? list.length / 4 : count);
      gl.bindVertexArray(null);
    };
  }
  const { data: staticMesh, bounds } = landscape();
  const land = mesh(staticMesh, false, bounds);
  const smoke = mesh(new Float32Array(400), true);
  let body;
  let cam;
  const locations = new Map();
  const active = (program) => {
    gl.useProgram(program);
    if (!locations.has(program)) locations.set(program, new Map());
    const cached = locations.get(program);
    const at = (k) => {
      if (!cached.has(k)) cached.set(k, gl.getUniformLocation(program, k));
      return cached.get(k);
    };
    gl.uniformMatrix3fv(at('basis'), false, cam.basis);
    gl.uniform3fv(at('eye'), cam.eye);
    gl.uniform2fv(at('size'), cam.size);
    return at;
  };
  return {
    camera(eye, target, pos, yaw, braking, dust) {
      const f = unit(sub(target, eye));
      const r = unit(cross(f, [0, 1, 0]));
      const u = cross(r, f);
      const aspect = canvas.width / canvas.height;
      const sy = Math.max(0.48, 0.44 / aspect);
      cam = {
        eye,
        basis: [...r, ...u, ...f],
        r,
        u,
        f,
        size: [sy * aspect, sy],
        pos,
        yaw,
        braking,
        dust,
      };
    },
    project(p) {
      const a = sub(p, cam.eye);
      const d = dot(a, cam.f);
      return [dot(a, cam.r) / cam.size[0] / d, dot(a, cam.u) / cam.size[1] / d, d];
    },
    upload(g) {
      const data = new Float32Array(g.bones.length * 8);
      for (let i = 0; i < g.bones.length; i++) {
        const j = i * 4;
        data.set(
          [
            g.positions[j],
            g.positions[j + 1],
            g.positions[j + 2],
            g.colors[j],
            g.colors[j + 1],
            g.colors[j + 2],
            -2,
            g.bones[i],
          ],
          8 * i,
        );
      }
      body = mesh(data);
    },
    render(frame) {
      if (!cam) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      active(sky);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      const at = active(surface);
      const {
        pos: [x, y, z],
        yaw,
        dust,
      } = cam;
      gl.uniform4f(at('car'), x, z, Math.cos(yaw), Math.sin(yaw));
      gl.uniform1f(at('height'), Math.max(0, y - ground(x, z) - 0.82));
      gl.uniform1f(at('braking'), cam.braking ? 1 : 0);
      frame.bones?.forEach((m, i) => gl.uniformMatrix4fv(at(`bones[${i}]`), false, m));
      land();
      body();
      if (dust.length) {
        const u = active(particles);
        gl.uniform1f(u('pixels'), canvas.height);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        smoke(dust);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    },
    isAvailable: () => !gl.isContextLost(),
    resize() {},
    capturePixels() {
      throw Error('Use the browser screenshot command');
    },
    dispose() {
      for (const release of objects) release();
    },
  };
}
