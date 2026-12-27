// Unit rotation is implicit. Each integer quaternion (x,y,z,w) gives
// three rational basis vectors without approximating a trigonometric angle.
export const box = (centre = [0, 0, 0], half = [3, 3, 3], q = [0, 0, 0, 1]) => ({
  centre,
  half,
  q,
});
const cube = box();
const tilt = box([0, 0, 0], [3, 3, 3], [1, 2, 0, 5]);
const shift = 2 ** 25;
export const cases = [
  {
    name: 'Two tilted cubes',
    a: tilt,
    b: box([0, 0, 0], [3, 3, 3], [-2, 1, 2, 6]),
    note: 'All six planes trim the solid. Reverse their order or swap the boxes to compare the final shape.',
  },
  {
    name: 'Octagonal prism',
    a: cube,
    b: box([0, 0, 0], [3, 3, 3], [0, 0, 1, 2]),
    expected: 180,
    note: 'Four equal corner cuts leave an octagon of area 30. Its height is 6.',
  },
  {
    name: 'Offset beams',
    a: box([0, 0, 0], [5, 2, 2], [0, 1, 2, 7]),
    b: box([1, 1, 0], [2, 5, 2], [2, 1, 0, 7]),
    note: 'Two long boxes meet at different angles. The intersection has faces from both.',
  },
  {
    name: 'Parallel faces',
    a: cube,
    b: box([2, 1, 0]),
    expected: 120,
    note: 'A 4 × 5 × 6 overlap. The top and bottom planes coincide.',
  },
  {
    name: 'Nested box',
    a: box([0, 0, 0], [4, 4, 4]),
    b: box([0, 0, 0], [1, 2, 1], [1, 2, 3, 5]),
    expected: 16,
    note: 'The inner box survives intact. Swap the boxes to see all six cuts leave it unchanged.',
  },
  {
    name: 'Identical boxes',
    a: tilt,
    b: tilt,
    expected: 216,
    note: 'Coincident planes must leave the solid intact without duplicate faces.',
  },
  {
    name: 'Face contact',
    a: cube,
    b: box([6, 0, 0]),
    expected: 0,
    note: 'The boxes share a square. A contact alone has no solid volume.',
  },
  {
    name: 'Separated boxes',
    a: cube,
    b: box([8, 1, 0]),
    expected: 0,
    note: 'One half-space removes the entire solid. Subsequent cuts keep the result empty.',
  },
  {
    name: 'Large coordinates',
    a: box([shift, 0, 0], [4, 3, 3]),
    b: box([shift + 6, 0, 0]),
    expected: 36,
    note: 'A one-unit overlap at 2²⁵ tests conversion to Float32. The drawing uses the exact construction.',
  },
];
