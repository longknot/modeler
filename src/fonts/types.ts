export interface FontResource {
  outline(text: string, tolerance: number): readonly (readonly (readonly [number, number])[])[];
}
export type FontResources = Readonly<Record<string, FontResource>>;
