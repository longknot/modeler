// No polygon clipping or expanded vertices: one 8-byte ID pair per candidate.
@group(2) @binding(1) var<storage, read_write> drawPairs: array<vec2<u32>>;
@compute @workgroup_size(64)
fn atlasEmit(@builtin(global_invocation_id) id: vec3<u32>) {
  let listIndex=id.x/atlasInfo.w; let item=id.x%atlasInfo.w;
  if (listIndex>=atlasCount()) { return; }
  let slot=atlasSlot(listIndex);
  if (item>=atlasState.cursors[slot].emitted) { return; }
  let triangle=atlasState.pairs[slot*ATLAS_QUOTA+item];
  let first=atomicAdd(&atlasState.vertices,3u); let pair=first/3u;
  if (pair>=arrayLength(&drawPairs)) { atomicStore(&atlasState.overflow,1u); return; }
  drawPairs[pair]=vec2<u32>(triangle,slot);
}
