export const MIRROR_VIEWS = ['render', 'frequency', 'overlay', 'isolated'] as const;
export const MIRROR_SOURCES = ['both', 'ordinary', 'targeted'] as const;
export type MirrorView = (typeof MIRROR_VIEWS)[number];
export type MirrorSource = (typeof MIRROR_SOURCES)[number];
export function validateMirrorDiagnostic(view: unknown, source: unknown) {
  if (!MIRROR_VIEWS.includes(view as MirrorView)) throw Error('Unknown mirror diagnostic view');
  if (!MIRROR_SOURCES.includes(source as MirrorSource))
    throw Error('Unknown mirror diagnostic source');
}
