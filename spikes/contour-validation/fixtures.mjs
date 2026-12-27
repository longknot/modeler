// All inputs are in profile-local XY. A path is implicitly closed.
export const circle = (n, r = 1, cx = 0, cy = 0) =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });

export const box = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export function flange() {
  return [
    circle(96, 1.6),
    circle(64, 0.68).reverse(),
    ...circle(6, 1.18).map(([x, y]) => circle(24, 0.14, x, y).reverse()),
  ];
}

export function slats(angle, n = 96) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return Array.from({ length: n }, (_, i) =>
    box(-1, -0.8 + (i * 1.6) / n, 2, 0.8 / n).map(([x, y]) => [x * c - y * s, x * s + y * c]),
  );
}

export function profiles() {
  return [
    ...[8, 32, 96, 512, 1024, 4096, 8192].map((n) => ({ name: `Circle ${n}`, rings: [circle(n)] })),
    { name: 'Flange', rings: flange() },
    {
      name: 'Perforated plate',
      rings: [
        box(-0.5, -0.5, 10, 10),
        ...Array.from({ length: 100 }, (_, i) =>
          circle(12, 0.32, i % 10, Math.floor(i / 10)).reverse(),
        ),
      ],
    },
    {
      name: 'Nested rings',
      rings: Array.from({ length: 12 }, (_, i) => {
        const p = circle(64, 1 - i * 0.07);
        return i % 2 ? p.reverse() : p;
      }),
    },
    {
      name: 'Gear',
      rings: [circle(512).map(([x, y], i) => (i % 4 < 2 ? [0.85 * x, 0.85 * y] : [x, y]))],
    },
    { name: 'Horizontal slats', rings: slats(0) },
    { name: 'Vertical slats', rings: slats(Math.PI / 2) },
    { name: 'Diagonal slats', rings: slats(Math.PI / 4) },
  ];
}

export const contours = (rings) =>
  rings.map((path) => ({
    closed: true,
    points: path.map(([x, y]) => ({
      position: [x, y, 0],
      normal: [0, 0, 1],
      color: [0, 0, 0, 0],
      weight: [0, 0, 0, 0],
    })),
  }));

// Recreate the flange and lens benchmarks without a sibling checkout.
const sweep = `startshape DISPLAY
rule DISPLAY { MOVETO {} LINETO(SECTION) {z .28} }`;
const disk = (n, r, direction = 1) => `${n}*{rz ${(direction * 360) / n}} VERTEX {x ${r}} CLOSE`;
export const models = [
  {
    name: 'Flange difference',
    source: `${sweep}
rule SECTION = difference(profile(DISK),profile(BORE),profile(BOLTS))
rule DISK {${disk(96, 1.6)} CAP}
rule BORE {${disk(64, 0.68)}}
rule BOLTS {6*{rz 60} HOLE {x 1.18}}
rule HOLE {CONTOUR {${disk(24, 0.14)}}}`,
  },
  ...[96, 512, 1024].map((n) => ({
    name: `Lens ${2 * n}`,
    source: `${sweep}
rule SECTION = intersect(profile(A),profile(B))
rule A {${disk(n, 1)} CAP}
rule B {x .73 y .12 ${disk(n, 1)}}`,
  })),
  {
    name: 'Tube, 12 spans',
    source: `startshape S
rule S { MOVETO {} 12*{} LINETO(TUBE) {z .1} }
rule TUBE { CONTOUR {${disk(256, 1)}} CONTOUR {${disk(256, 0.8, -1)}} CAP }`,
  },
];
