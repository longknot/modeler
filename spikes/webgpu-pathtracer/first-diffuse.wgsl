// Camera-side delta prefix is independent of the illumination solver and render budget.
struct DiffuseReceiver {surface:Surface,found:bool,depth:u32}
fn firstDiffuse(ray:CameraRay)->DiffuseReceiver{
 var result:DiffuseReceiver;var origin=ray.origin;var direction=ray.direction;var limit=ray.limit;
 var previousMirror=false;
 for(var depth=0u;depth<8u;depth++){
  let hit=closest(origin,direction,limit);
  if(previousMirror&&reflectedEmitter(origin,direction,hit.distance).w>0.0){return result;}
  if(hit.triangle==0xffffffffu){return result;}
  let surface=surfaceAt(hit,origin,direction);
  if(surface.material==0u){result.surface=surface;result.found=true;result.depth=depth;return result;}
  direction=normalize(reflect(direction,surface.geometricNormal));origin=offsetOrigin(surface,direction);limit=1e20;previousMirror=true;
 }
 return result;
}
