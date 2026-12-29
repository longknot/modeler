// Fixed 720p. The landscape pass stores scene-linear RGB and axial depth
// in metres. Only the last pass applies the Modeler display curve.
struct Lens {
  eye: vec3f, time: f32,
  forward: vec3f, focus: f32,
  right: vec3f, mist: f32,
  up: vec3f, radius: f32,
  compare: f32,
}
@group(0) @binding(0) var<uniform> lens: Lens;
@group(0) @binding(1) var source: texture_2d<f32>;
@group(0) @binding(2) var original: texture_2d<f32>;

@vertex fn screen(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[i],0,1);
}

// Integrate an exponential density along the sightline. Dense cool air
// settles on the water. Higher haze picks up the colour of the low sun.
@fragment fn atmosphere(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let pixel = textureLoad(source,vec2i(p.xy),0);
  if (lens.mist == 0) { return pixel; }
  let uv = p.xy / vec2f(textureDimensions(source));
  let ray = lens.forward + (2*uv.x-1)*lens.right + (1-2*uv.y)*lens.up;
  let dir = normalize(ray);
  let d = min(55.0, pixel.a * length(ray));
  let h0 = max(lens.eye.y,0.0);
  let h1 = max(lens.eye.y + d*dir.y,0.0);
  let delta = abs(h1-h0)*1.48;
  let average = exp(-min(h0,h1)*1.48) *
    select((1-exp(-delta))/max(delta,0.0001),1.0,delta < 0.0001);
  // Slow spatial modulation with no frame-to-frame random sampling.
  let q = lens.eye.xz + dir.xz * min(6.0,d*0.68) - vec2f(0.095,0.031)*lens.time;
  let drift = 1.0 + 0.21*sin(q.x*1.3+sin(q.y)) + 0.13*sin(q.y*1.8-q.x);
  let path = max(d - 0.42, 0.0);
  let opticalDepth = lens.mist * path * (0.016 + 0.083*average*drift);
  let glow = pow(max(0.0,dot(dir,normalize(vec3f(-0.51,0.393,-0.86)))),5.0);
  let haze = mix(vec3f(0.63,0.83,0.91),vec3f(1.48,1.12,0.68),glow);
  return vec4f(mix(pixel.rgb,haze,1-exp(-opticalDepth)),pixel.a);
}

// Thin-lens approximation. A small dead band keeps details close to
// the subject sharp. Reduce the aperture for the wide oak flyby.
fn blurRadius(z: f32) -> f32 {
  let error = abs(1.0-lens.focus/max(z,0.01));
  let aperture = lens.radius * clamp(1.3/lens.focus,0.37,1.0);
  return aperture*clamp((error-0.045)*1.56,0.0,1.0);
}
fn gather(p: vec2i, axis: vec2i) -> vec4f {
  let center = textureLoad(source,p,0);
  let radius = blurRadius(center.a);
  if (radius < 0.5) { return center; }
  let hi = vec2i(textureDimensions(source))-1;
  var sum = center.rgb;
  var weights = 1.0;
  // Separable Gaussian. Reject sharp neighbours to limit edge bleeding.
  for (var i = 1; i <= 16; i++) {
    let r = f32(i)/radius;
    if (r > 1.0) { break; }
    let kernel = exp(-3.2*r*r)*(1-smoothstep(0.84,1.0,r));
    for (var side = -1; side <= 1; side += 2) {
      let tap = textureLoad(source,clamp(p+side*i*axis,vec2i(0),hi),0);
      let weight = kernel*smoothstep(0.0,f32(i),blurRadius(tap.a));
      sum += weight*tap.rgb;
      weights += weight;
    }
  }
  return vec4f(sum/weights,center.a);
}
@fragment fn horizontal(@builtin(position) p: vec4f) -> @location(0) vec4f {
  return gather(vec2i(p.xy),vec2i(1,0));
}
@fragment fn composite(@builtin(position) p: vec4f) -> @location(0) vec4f {
  var rgb = gather(vec2i(p.xy),vec2i(0,1)).rgb;
  if (p.x < lens.compare * f32(textureDimensions(original).x)) {
    rgb = textureLoad(original,vec2i(p.xy),0).rgb;
  }
  return vec4f(displayEnvironment(rgb),1.0);
}
