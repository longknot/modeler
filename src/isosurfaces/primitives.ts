import type { IsoResult, PrimitiveName, ScalarField, Vec3 } from './types.js';

const G = (1 + Math.sqrt(5)) / 2;

type Definition = {
  readonly valueAt: (x: number, y: number, z: number) => number;
  readonly gradientAt: (x: number, y: number, z: number) => Vec3;
  readonly min: Vec3;
  readonly max: Vec3;
  readonly resolution: readonly [number, number, number];
};

const PRIMITIVES: Readonly<Record<PrimitiveName, Definition>> = {
  sphere: {
    valueAt: (x, y, z) => 1 - (x * x + y * y + z * z),
    gradientAt: (x, y, z) => [-2 * x, -2 * y, -2 * z],
    min: [-1.5, -1.5, -1.5],
    max: [1.5, 1.5, 1.5],
    resolution: [12, 12, 12],
  },
  torus: {
    valueAt: (x, y, z) => {
      const rho = Math.sqrt(x * x + y * y);
      return 1 - ((rho - 2) * (rho - 2) + z * z);
    },
    gradientAt: (x, y, z) => {
      const rho = Math.sqrt(x * x + y * y);
      if (rho <= 1e-12) return [0, 0, -2 * z];
      const factor = (2 * (2 - rho)) / rho;
      return [factor * x, factor * y, -2 * z];
    },
    min: [-3.5, -3.5, -3.5],
    max: [3.5, 3.5, 3.5],
    resolution: [12, 12, 12],
  },
  roundcube: {
    valueAt: (x, y, z) => x * x + y * y + z * z - (x ** 4 + y ** 4 + z ** 4),
    gradientAt: (x, y, z) => [2 * x - 4 * x ** 3, 2 * y - 4 * y ** 3, 2 * z - 4 * z ** 3],
    min: [-1.5, -1.5, -1.5],
    max: [1.5, 1.5, 1.5],
    resolution: [12, 12, 12],
  },
  icosahedron: {
    valueAt: (x, y, z) => {
      if (x * x + y * y + z * z >= 35) return -1;
      return (
        Math.cos(x + G * y) +
        Math.cos(x - G * y) +
        Math.cos(y + G * z) +
        Math.cos(y - G * z) +
        Math.cos(z - G * x) +
        Math.cos(z + G * x) -
        2
      );
    },
    gradientAt: (x, y, z) => {
      if (x * x + y * y + z * z >= 35) return [0, 0, 0];
      return [
        -Math.sin(x + G * y) -
          Math.sin(x - G * y) +
          G * Math.sin(z - G * x) -
          G * Math.sin(z + G * x),
        -G * Math.sin(x + G * y) +
          G * Math.sin(x - G * y) -
          Math.sin(y + G * z) -
          Math.sin(y - G * z),
        -Math.sin(z - G * x) -
          Math.sin(z + G * x) -
          G * Math.sin(y + G * z) +
          G * Math.sin(y - G * z),
      ];
    },
    min: [-5.1, -5.1, -5.1],
    max: [5.1, 5.1, 5.1],
    resolution: [12, 12, 12],
  },
  virus: {
    valueAt: (x, y, z) =>
      -(x * x + y * y + z * z) + Math.cos(5 * x) * Math.cos(5 * y) * Math.cos(5 * z) + 0.245,
    gradientAt: (x, y, z) => [
      -2 * x - 5 * Math.sin(5 * x) * Math.cos(5 * y) * Math.cos(5 * z),
      -2 * y - 5 * Math.cos(5 * x) * Math.sin(5 * y) * Math.cos(5 * z),
      -2 * z - 5 * Math.cos(5 * x) * Math.cos(5 * y) * Math.sin(5 * z),
    ],
    min: [-1.2, -1.2, -1.2],
    max: [1.2, 1.2, 1.2],
    resolution: [16, 16, 16],
  },
  doubleGyroid: {
    valueAt: (x, y, z) => {
      const r = Math.sqrt(x * x + y * y + z * z);
      const a = Math.cos(x) * Math.sin(z) + Math.cos(y) * Math.sin(x) + Math.cos(z) * Math.sin(y);
      let value = a * a - 0.85;
      if (r > 7.4) value -= (r - 7.4) * (r - 7.4);
      return value;
    },
    gradientAt: (x, y, z) => {
      const r = Math.sqrt(x * x + y * y + z * z);
      const a = Math.cos(x) * Math.sin(z) + Math.cos(y) * Math.sin(x) + Math.cos(z) * Math.sin(y);
      let gx = 2 * a * (Math.cos(y) * Math.cos(x) - Math.sin(x) * Math.sin(z));
      let gy = 2 * a * (Math.cos(z) * Math.cos(y) - Math.sin(y) * Math.sin(x));
      let gz = 2 * a * (Math.cos(x) * Math.cos(z) - Math.sin(y) * Math.sin(z));
      if (r > 7.4) {
        const factor = (2 * (r - 7.4)) / r;
        gx -= factor * x;
        gy -= factor * y;
        gz -= factor * z;
      }
      return [gx, gy, gz];
    },
    min: [-8.6, -8.6, -8.6],
    max: [8.6, 8.6, 8.6],
    resolution: [16, 16, 16],
  },
};

export function primitiveField(name: PrimitiveName): IsoResult<ScalarField> {
  if (typeof name !== 'string' || !Object.hasOwn(PRIMITIVES, name)) {
    return {
      ok: false,
      value: null,
      diagnostics: [{ code: 'ISO-E001', message: `Unknown primitive "${String(name)}"` }],
    };
  }
  const definition = PRIMITIVES[name];
  return {
    ok: true,
    value: {
      bounds: { min: [...definition.min], max: [...definition.max] },
      resolution: [...definition.resolution],
      valueAt: definition.valueAt,
      gradientAt: definition.gradientAt,
    },
    diagnostics: [],
  };
}
