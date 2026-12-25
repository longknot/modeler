export const DEFAULT_ANGLE_MODE = 'degrees';

export const ANGLE_UNITS: ReadonlySet<string> = new Set([
  'd',
  'degrees',
  'a',
  'arcdegrees',
  'r',
  'radians',
  'i',
  'inverse',
  'o',
  'orbits',
  'periods',
  'revolutions',
  'f',
  'frequency',
  't',
  'tangent',
  'c',
  's',
]);

export function isAngleUnit(name: string): boolean {
  return ANGLE_UNITS.has(name);
}

// These units are defined and monotone over every finite interval.
export function validLiveAngle(mode: string, min: number, max: number): boolean {
  return (
    [
      'd',
      'degrees',
      'a',
      'arcdegrees',
      'r',
      'radians',
      'o',
      'orbits',
      'periods',
      'revolutions',
      't',
      'tangent',
    ].includes(mode) &&
    Number.isFinite(toRadians(min, null, mode)) &&
    Number.isFinite(toRadians(max, null, mode))
  );
}

export function toRadians(value: number, unit: string | null, angleMode: string): number {
  const mode = unit ?? angleMode;
  switch (mode) {
    case 'd':
    case 'degrees':
      return (value * Math.PI) / 180;
    case 'a':
    case 'arcdegrees':
      return (value / 100) * (Math.PI / 180);
    case 'r':
    case 'radians':
      return value;
    case 'i':
    case 'inverse':
      return 1 / value;
    case 'o':
    case 'orbits':
    case 'periods':
    case 'revolutions':
      return value * 2 * Math.PI;
    case 'f':
    case 'frequency':
      return (2 * Math.PI) / value;
    case 't':
    case 'tangent':
      return Math.atan(value);
    case 'c':
      return Math.acos(1 / value);
    case 's':
      return Math.asin(1 / value);
    default:
      return value;
  }
}
