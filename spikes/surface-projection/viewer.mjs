// Inputs are the exact Float32 position buffers from the Node experiment.
const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
if (!gl) throw Error('This preview requires WebGL2');
const program = gl.createProgram();
function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program, s);
  gl.deleteShader(s);
}
shader(
  gl.VERTEX_SHADER,
  `#version 300 es
layout(location=0) in vec4 p;
uniform vec4 view;
uniform vec2 scale;
uniform float size;
out vec3 world;
void main(){
  world=p.xyz;
  float x=p.x*view.x-p.z*view.y;
  float z=p.z*view.x+p.x*view.y;
  gl_Position=vec4(vec2(x,p.y*view.z-z*view.w)*scale,-(z*view.z+p.y*view.w)*.1,1.);
  gl_PointSize=size;
}`,
);
shader(
  gl.FRAGMENT_SHADER,
  `#version 300 es
precision highp float;
in vec3 world;
uniform int kind;
out vec4 color;
void main(){
  if(kind<=1){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    float light=.48+.53*max(0.,dot(n,normalize(vec3(-.4,.85,.25))));
    vec3 base=world.y>1.?vec3(.46,.61,.8):vec3(.36,.54,.67);
    if(world.y> -1.29 && world.y<1.)base=vec3(.52,.63,.89);
    color=vec4(kind==0?base*light:vec3(.40,1.,.84)*(.7+.4*light),1.);
  }else if(kind==2)color=vec4(.55,.89,.86,.75);
  else{
    vec2 p=abs(gl_PointCoord-.5);
    float r=length(p);
    if(kind==3 && (r>.47||r<.31))discard;
    if(kind==5){if(r>.30)discard;color=vec4(.44,1.,.86,1.);return;}
    if(kind==4 && (abs(p.x-p.y)>.12 || r>.49))discard;
    color=kind==3?vec4(.95,.98,1.,1.):vec4(1.,.56,.42,1.);
  }
}`,
);
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
const uniform = (name) => gl.getUniformLocation(program, name);
function upload(values, dim = 4) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  return { buffer, dim, count: values.length / dim };
}
gl.enableVertexAttribArray(0);
const unpack = (text) =>
  new Float32Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
const target = upload(unpack(data.target));
const modes = new Map();
let yaw;
let pitch;
let scene;
const guides = document.querySelector('#guides');
function render() {
  const density = Math.min(2, devicePixelRatio);
  const w = Math.round(canvas.clientWidth * density);
  const h = Math.round(canvas.clientHeight * density);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const vertical = Math.max(5.6, 4.2 + 9 * Math.abs(Math.sin(pitch) * Math.sin(yaw)));
  const fit = Math.min(w / 10.6, h / vertical);
  gl.uniform2f(uniform('scale'), (2 * fit) / w, (2 * fit) / h);
  gl.uniform4f(uniform('view'), Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
  gl.uniform1f(uniform('size'), 11 * density);
  function draw(kind, { buffer, count, dim }, primitive = gl.TRIANGLES) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(0, dim, gl.FLOAT, false, 0, 0);
    gl.uniform1i(uniform('kind'), kind);
    gl.drawArrays(primitive, 0, count);
  }
  gl.enable(gl.DEPTH_TEST);
  draw(0, target);
  draw(1, scene.markers);
  gl.disable(gl.DEPTH_TEST);
  if (guides.checked) {
    draw(2, scene.lines, gl.LINES);
    draw(3, scene.origins, gl.POINTS);
    draw(4, scene.misses, gl.POINTS);
    draw(5, scene.hits, gl.POINTS);
  }
}
function select(id) {
  const { markers, sites, clause } = data[id];
  const hits = sites.filter(([, hit]) => hit);
  if (!modes.has(id))
    modes.set(id, {
      id,
      markers: upload(unpack(markers)),
      hits: upload(new Float32Array(hits.flatMap(([, p]) => p)), 3),
      lines: upload(new Float32Array(hits.flat(2)), 3),
      origins: upload(new Float32Array(hits.flatMap(([p]) => p)), 3),
      misses: upload(new Float32Array(sites.flatMap(([p, hit]) => (hit ? [] : p))), 3),
    });
  scene = modes.get(id);
  reset();
  document.querySelector('output').textContent = `${hits.length} / ${sites.length} hits`;
  document.querySelector('code').textContent = clause;
  document.querySelector('p').textContent = {
    down: 'Downward rays reach the dome and the lower shelf. Four candidates fall outside the lower shelf.',
    up: 'Upward rays hit the undersides of the two upper shelves. The center rays pass through the opening.',
    nearest:
      'Each candidate moves to the closest triangle in any direction. The outermost candidates move sideways to the shelf edges.',
  }[id];
  for (const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-pressed', String(button.id === id));
  render();
}
for (const button of document.querySelectorAll('nav button'))
  button.onclick = () => select(button.id);
function reset() {
  yaw = -0.29;
  pitch = { down: 0.27, up: -0.23, nearest: -0.09 }[scene.id];
}
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  yaw -= e.movementX * 0.01;
  pitch = Math.max(-1.5, Math.min(1.5, pitch + e.movementY * 0.01));
  render();
};
guides.onchange = render;
document.querySelector('#reset').onclick = () => {
  reset();
  render();
};
select('down');
new ResizeObserver(render).observe(canvas);
