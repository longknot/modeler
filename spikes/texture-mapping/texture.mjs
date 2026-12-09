export function validateImage(image) {
  const { width, height, data } = image ?? {};
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 4096 ||
    height > 4096 ||
    width * height > 16_000_000 ||
    !(data instanceof Uint8Array || data instanceof Uint8ClampedArray) ||
    data.length !== width * height * 4
  )
    throw Error('Expected RGBA image up to 4096px / 16 million pixels');
  return { width, height, data: Uint8Array.from(data) };
}
export function validateSettings(input) {
  const value = {
    enabled: true,
    hue: false,
    wrap: 'repeat',
    filter: 'nearest',
    scale: [1, 1],
    offset: [0, 0],
    ...input,
  };
  if (
    typeof value.enabled !== 'boolean' ||
    typeof value.hue !== 'boolean' ||
    !['repeat', 'clamp'].includes(value.wrap) ||
    !['nearest', 'linear'].includes(value.filter)
  )
    throw Error('Invalid texture settings');
  for (const key of ['scale', 'offset']) {
    if (
      !Array.isArray(value[key]) ||
      value[key].length !== 2 ||
      value[key].some((v) => !Number.isFinite(v) || !Number.isFinite(Math.fround(v))) ||
      (key === 'scale' && value[key].some((v) => v <= 0))
    )
      throw Error(`Invalid ${key}`);
    value[key] = [...value[key]];
  }
  return value;
}
export function checker() {
  // Original asymmetric four-color reference: top red/green, bottom blue/yellow.
  return {
    width: 2,
    height: 2,
    data: new Uint8Array([230, 45, 40, 255, 30, 210, 70, 255, 35, 75, 230, 255, 240, 210, 35, 255]),
  };
}
export function shaderSources(defaults) {
  const fragment = defaults.fragment
    .replace(
      'out vec4 outColor;',
      `
    uniform sampler2D uImage;
    uniform bool uTextureEnabled;
    uniform bool uTextureHue;
    uniform vec2 uUVScale;
    uniform vec2 uUVOffset;
    vec3 encodeSRGB(vec3 c) {
      c=max(c,vec3(0));
      return mix(12.92*c,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));
    }
    out vec4 outColor;`,
    )
    .replace(
      'vec3 base = nativeTint(vColor.rgb, vWeight.zw);',
      `
      vec3 hue = clamp(abs(fract(vec3(fract(vWeight.x))+vec3(0,2.0/3.0,1.0/3.0))*6.0-3.0)-1.0,0.0,1.0)*.65+.35;
      vec3 base = nativeTint(vColor.rgb, vWeight.zw);
      if(uTextureEnabled) {
        base=vColor.rgb*texture(uImage,vWeight.xy*uUVScale+uUVOffset).rgb;
        if(uTextureHue) base*=hue;
      }`,
    )
    .replace('vec4(color, clamp', 'vec4(uTextureEnabled ? encodeSRGB(color) : color, clamp');
  return { vertex: defaults.vertex, fragment };
}
export async function decodeFile(file) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 16 * 1024 * 1024)
    throw Error('Choose a PNG/JPEG file no larger than 16 MiB');
  const bitmap = await createImageBitmap(file, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'default',
  });
  try {
    if (bitmap.width > 4096 || bitmap.height > 4096 || bitmap.width * bitmap.height > 16_000_000)
      throw Error('Image exceeds 4096px / 16 million pixels');
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { colorSpace: 'srgb' });
    context.drawImage(bitmap, 0, 0);
    const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return validateImage({ width: bitmap.width, height: bitmap.height, data: rgba.data });
  } finally {
    bitmap.close();
  }
}
export function latestLoader(decode, accept) {
  let generation = 0;
  let disposed = false;
  return {
    async load(file) {
      const request = ++generation;
      try {
        const image = await decode(file);
        if (disposed || request !== generation) return false;
        accept(image);
        return true;
      } catch (error) {
        if (disposed || request !== generation) return false;
        throw error;
      }
    },
    cancel() {
      generation++;
    },
    dispose() {
      disposed = true;
      generation++;
    },
  };
}
