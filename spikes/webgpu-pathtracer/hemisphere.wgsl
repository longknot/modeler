// Temporary batched raster maps; only irradiance survives the bake.
override HEMI_PHOTONS:bool=false;
// Specialized in both graphics stages; legacy pipelines omit all coverage work.
override HEMI_COVERAGE:bool=false;
struct HemiPatch {
 a:vec4<f32>,b:vec4<f32>,c:vec4<f32>,normal:vec4<f32>,albedo:vec4<f32>,
 direct:array<vec4<f32>,2>,photons:array<vec4<f32>,8>,
}
struct HemiReceiver {position:vec4<f32>,normal:vec4<f32>,geometric:vec4<f32>}
struct HemiParameters {batch:vec4<u32>,atlas:vec4<u32>,extra:vec4<u32>}
@group(1) @binding(0) var<storage,read_write> hemiPatches:array<HemiPatch>;
@group(1) @binding(1) var<storage,read_write> hemiReceivers:array<HemiReceiver>;
@group(1) @binding(2) var hemiAtlas:texture_2d<f32>;
@group(1) @binding(3) var<uniform> hemiParameters:HemiParameters;
@group(1) @binding(4) var<storage,read> hemiTree:array<vec4<u32>>;
struct HemiQuery {distance:f32,index:u32}
fn hemiTriangleDistance(p:HemiPatch,origin:vec3<f32>,direction:vec3<f32>,edgeTolerance:f32)->f32{
 let e1=p.b.xyz-p.a.xyz;let e2=p.c.xyz-p.a.xyz;let crossD=cross(direction,e2);let det=dot(e1,crossD);
 if(abs(det)<1e-8){return -1.0;}let t=origin-p.a.xyz;let u=dot(t,crossD)/det;if(u < -edgeTolerance||u>1.0+edgeTolerance){return -1.0;}
 let q=cross(t,e1);let v=dot(direction,q)/det;if(v < -edgeTolerance||u+v>1.0+edgeTolerance){return -1.0;}
 return dot(e2,q)/det;
}
fn hemiClosest(origin:vec3<f32>,direction:vec3<f32>)->HemiQuery{
 var result=HemiQuery(1e20,0xffffffffu);var node=0u;
 for(var step=0u;step<hemiTree[0].x;step++){
  if(node>=hemiTree[0].x){break;}
  let lower=hemiTree[1u+node*2u];let upper=hemiTree[2u+node*2u];
  let bounds=BvhNode(bitcast<vec3<f32>>(lower.xyz),lower.w,bitcast<vec3<f32>>(upper.xyz),upper.w);
  if(!intersectsBox(bounds,origin,direction,result.distance)){node=lower.w;continue;}
  let count=upper.w&7u;if(count==0u){node++;continue;}
  for(var j=0u;j<count;j++){
   let ordinal=(upper.w>>3u)+j;let index=hemiTree[hemiTree[0].y+ordinal/4u][ordinal%4u];let p=hemiPatches[index];
   let distance=hemiTriangleDistance(p,origin,direction,0.0);if(distance>EPSILON&&distance<result.distance){result=HemiQuery(distance,index);}
  }
  node=lower.w;
 }
 return result;
}
fn hemiSecondary(hit:HemiReceiver,direction:vec3<f32>)->vec3<f32>{
 let depth=u32(hit.normal.w);if(state.options.x<depth+3u){return vec3<f32>(0);}
 let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,direction)>=0.0)*4.0*EPSILON;
 let first=hemiClosest(origin,direction);if(first.index==0xffffffffu){return vec3<f32>(0);}
 let mirror=hemiPatches[first.index];if(mirror.a.w!=1.0||mirror.normal.w!=1.0){return vec3<f32>(0);}
 let reflected=normalize(reflect(direction,mirror.normal.xyz));
 let point=origin+direction*first.distance+mirror.normal.xyz*select(-1.0,1.0,dot(mirror.normal.xyz,reflected)>=0.0)*4.0*EPSILON;
 let second=hemiClosest(point,reflected);
 // This emitter class is already supplied by receiver photons, including empty estimates.
 if(reflectedEmitter(point,reflected,second.distance).w>0.0){return vec3<f32>(0);}
 if(second.index==0xffffffffu){return mirror.albedo.xyz*ENVIRONMENT;}
 let p=hemiPatches[second.index];if(p.a.w!=0.0){return vec3<f32>(0);}
 let side=select(1u,0u,dot(p.normal.xyz,-reflected)>=0.0);var color=p.direct[side].xyz;
 let maximum=select(0u,min(4u,state.options.x-depth-4u),state.options.x>depth+4u);
 for(var k=0u;k<maximum;k++){color+=p.photons[side*4u+k].xyz;}
 return mirror.albedo.xyz*color;
}

fn hemiSurface(p:HemiPatch,side:u32)->Surface{
 let front=side==0u;let n=select(-p.normal.xyz,p.normal.xyz,front);
 return Surface((p.a.xyz+p.b.xyz+p.c.xyz)/3.0,n,p.normal.xyz,p.albedo.xyz,front,0u);
}
fn hemiDirect(surface:Surface)->vec3<f32>{
 var value=vec3<f32>(0);
 for(var sample=0u;sample<16u;sample++){
  let uv=(vec2<f32>(f32(sample%4u),f32(sample/4u))+0.5)/4.0;
  let light=sampleLight(surface.position,uv.x,uv.y);let cosine=max(0.0,dot(surface.normal,light.direction));
  if(cosine<=0.0 || light.distance<=2.0*EPSILON){continue;}
  if(state.options.y!=0u && occluded(offsetOrigin(surface,light.direction),light.direction,light.distance-2.0*EPSILON)){continue;}
  value+=surface.albedo/PI*light.radianceOverPdf*cosine/16.0;
 }
 return value;
}
@compute @workgroup_size(64) fn lightHemiPatches(@builtin(global_invocation_id) id:vec3<u32>){
 let index=hemiParameters.extra.x+id.x;if(index>=hemiParameters.batch.w || id.x>=256u){return;}
 let piece=hemiPatches[index];if(piece.a.w!=0.0){return;}
 for(var side=0u;side<2u;side++){
  var direct=vec3<f32>(0);var banks:array<vec3<f32>,4>;
  let count=select(1u,4u,hemiParameters.extra.w!=0u);
  for(var sample=0u;sample<count;sample++){
   var surface=hemiSurface(piece,side);
   if(hemiParameters.extra.w!=0u){
    let point=hemiReceivers[index*4u+sample];
    let sign=select(-1.0,1.0,dot(point.geometric.xyz,surface.normal)>=0.0);
    surface=Surface(point.position.xyz,point.normal.xyz*sign,point.geometric.xyz,piece.albedo.xyz,sign>0.0,0u);
   }
   direct+=hemiDirect(surface)/f32(count);
   for(var depth=0u;depth<4u;depth++){
    if(HEMI_PHOTONS && photonCache[0].w<0.0){banks[depth]+=surface.albedo/PI*photonBank(surface,u32(photonCache[1][depth]))/f32(count);}
   }
  }
  hemiPatches[index].direct[side]=vec4<f32>(direct,0);
  for(var depth=0u;depth<4u;depth++){hemiPatches[index].photons[side*4u+depth]=vec4<f32>(banks[depth],0);}
 }
}
@compute @workgroup_size(8,8) fn captureHemiReceivers(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=state.size.x || id.y>=state.size.y){return;}
 let pixel=id.y*state.size.x+id.x;let at=pixel;
 var entry:HemiReceiver;let found=firstDiffuse(cameraRay(id.xy,pixel,0u));
 if(found.found && found.depth<state.options.x){
  entry.position=vec4<f32>(found.surface.position,1);
  entry.normal=vec4<f32>(found.surface.normal,f32(found.depth));
  entry.geometric=vec4<f32>(found.surface.geometricNormal,0);
 }
 hemiReceivers[at]=entry;
}
fn hemiBasis(n:vec3<f32>)->mat3x3<f32>{
 let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(n.y)>0.9);
 let t=normalize(cross(helper,n));return mat3x3<f32>(t,cross(n,t),n);
}
fn hemiFaceCoordinates(d:vec3<f32>,face:u32)->vec3<f32>{
 if(face==1u){return vec3<f32>(-d.z,d.y,d.x);}
 if(face==2u){return vec3<f32>(d.z,d.y,-d.x);}
 if(face==3u){return vec3<f32>(d.x,-d.z,d.y);}
 if(face==4u){return vec3<f32>(d.x,d.z,-d.y);}
 return d;
}
struct HemiVertex { @builtin(position) clip:vec4<f32>,@location(0) @interpolate(flat) tile:u32,
 @location(1) @interpolate(flat) piece:u32,@location(2) @interpolate(flat) receiver:u32,@builtin(clip_distances) clipDistances:array<f32,6> }
fn hemiFisheyeVertex(vertex:u32,instance:u32)->HemiVertex {
 let pieceIndex=vertex/6u;let hit=hemiReceivers[hemiParameters.batch.x+instance];
 var output=HemiVertex(vec4<f32>(2,2,2,1),instance,pieceIndex,hemiParameters.batch.x+instance,array<f32,6>(-1,-1,-1,-1,-1,-1));
 if(hit.position.w==0.0 || u32(hit.normal.w)+1u>=state.options.x){return output;}
 let piece=hemiPatches[pieceIndex];let basis=transpose(hemiBasis(hit.normal.xyz));
 let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0)*4.0*EPSILON;
 let points=array<vec3<f32>,3>(basis*(piece.a.xyz-origin),basis*(piece.b.xyz-origin),basis*(piece.c.xyz-origin));
 var polygon:array<vec3<f32>,4>;var count=0u;let near=0.0001;
 for(var i=0u;i<3u;i++){
  let a=points[i];let b=points[(i+1u)%3u];let insideA=a.z>=near;let insideB=b.z>=near;
  if(insideA){polygon[count]=a;count++;}
  if(insideA!=insideB){polygon[count]=mix(a,b,(near-a.z)/(b.z-a.z));count++;}
 }
 if(count<3u || (vertex%6u>=3u && count<4u)){return output;}
 let indices=array<u32,6>(0,1,2,0,2,3);let local=polygon[indices[vertex%6u]];
 let distance=length(local);let disk=local.xy/max(distance,near);
 let grid=vec2<f32>(hemiParameters.atlas.xy);let tile=vec2<f32>(f32(instance%hemiParameters.atlas.x),f32(instance/hemiParameters.atlas.x));
 let offset=vec2<f32>(-1.0+2.0*(tile.x+0.5)/grid.x,1.0-2.0*(tile.y+0.5)/grid.y);
 output.clip=vec4<f32>(disk/grid+offset,near/max(distance,near),1);
 output.clipDistances=array<f32,6>(1,1,1,1,1,1);return output;
}
fn hemiBoundVertex(vertex:u32,instance:u32)->HemiVertex{
 let index=vertex/6u;let hit=hemiReceivers[hemiParameters.batch.x+instance];
 var out=HemiVertex(vec4<f32>(2,2,2,1),instance,index,hemiParameters.batch.x+instance,array<f32,6>(-1,-1,-1,-1,-1,-1));
 if(hit.position.w==0.0||u32(hit.normal.w)+1u>=state.options.x){return out;}
 let p=hemiPatches[index];let basis=transpose(hemiBasis(hit.normal.xyz));
 let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0)*4.0*EPSILON;
 let center=(p.a.xyz+p.b.xyz+p.c.xyz)/3.0;
 let c=basis*(center-origin);let radius=max(length(p.a.xyz-center),max(length(p.b.xyz-center),length(p.c.xyz-center)))+0.00001;
 if(c.z+radius<=0.0){return out;}
 var lo=vec2<f32>(-1);var hi=vec2<f32>(1);let distance=length(c);
 if(distance>radius){
  let axis=c/distance;let sine=min(1.0,radius/distance);let cosine=sqrt(max(0.0,1.0-sine*sine));
  let span=sqrt(max(vec2<f32>(0),vec2<f32>(1)-axis.xy*axis.xy))*sine;
  lo=axis.xy*cosine-span;hi=axis.xy*cosine+span;
  if(axis.x<=-cosine){lo.x=-1.0;}if(axis.y<=-cosine){lo.y=-1.0;}
  if(axis.x>=cosine){hi.x=1.0;}if(axis.y>=cosine){hi.y=1.0;}
 }
 let pad=2.0/f32(hemiParameters.batch.z);lo=max(vec2<f32>(-1),lo-pad);hi=min(vec2<f32>(1),hi+pad);
 let corners=array<vec2<f32>,6>(vec2<f32>(0,0),vec2<f32>(1,0),vec2<f32>(1,1),vec2<f32>(0,0),vec2<f32>(1,1),vec2<f32>(0,1));
 let xy=mix(lo,hi,corners[vertex%6u]);let grid=vec2<f32>(hemiParameters.atlas.xy);
 let tile=vec2<f32>(f32(instance%hemiParameters.atlas.x),f32(instance/hemiParameters.atlas.x));
 let offset=vec2<f32>(-1.0+2.0*(tile.x+0.5)/grid.x,1.0-2.0*(tile.y+0.5)/grid.y);
 out.clip=vec4<f32>(xy/grid+offset,0.5,1);out.clipDistances=array<f32,6>(1,1,1,1,1,1);return out;
}
@vertex fn hemiVertex(@builtin(vertex_index) vertex:u32,@builtin(instance_index) instance:u32)->HemiVertex{
 if(HEMI_COVERAGE){return hemiBoundVertex(vertex,instance);}
 if(hemiParameters.extra.y!=0u){return hemiFisheyeVertex(vertex,instance);}
 let receiver=hemiParameters.batch.x+instance/5u;let hit=hemiReceivers[receiver];
 if(hit.position.w==0.0 || u32(hit.normal.w)+1u>=state.options.x){return HemiVertex(vec4<f32>(2,2,2,1),instance,vertex/3u,receiver,array<f32,6>(-1,-1,-1,-1,-1,-1));}
 let piece=hemiPatches[vertex/3u];var world=piece.a.xyz;
 if(vertex%3u==1u){world=piece.b.xyz;}else if(vertex%3u==2u){world=piece.c.xyz;}
 let sign=select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0);
 let origin=hit.position.xyz+hit.geometric.xyz*sign*4.0*EPSILON;
 let local=transpose(hemiBasis(hit.normal.xyz))*(world-origin);
 let face=hemiFaceCoordinates(local,instance%5u);
 let grid=vec2<f32>(hemiParameters.atlas.xy);let tile=vec2<f32>(f32(instance%hemiParameters.atlas.x),f32(instance/hemiParameters.atlas.x));
 let offset=vec2<f32>(-1.0+2.0*(tile.x+0.5)/grid.x,1.0-2.0*(tile.y+0.5)/grid.y);
 let near=0.0001;let far=1000.0;
 return HemiVertex(vec4<f32>(face.xy/grid+offset*face.z,near,face.z),instance,vertex/3u,receiver,array<f32,6>(face.z-near,far-face.z,face.z+face.x,face.z-face.x,face.z+face.y,face.z-face.y));
}
struct HemiFragment { @location(0) color:vec4<f32>, @builtin(frag_depth) depth:f32 }
fn hemiFragmentValue(clip:vec4<f32>,tile:u32,pieceIndex:u32,receiverIndex:u32)->HemiFragment{
 let cell=vec2<u32>(clip.xy)/hemiParameters.batch.z;
 if(cell.x!=tile%hemiParameters.atlas.x || cell.y!=tile/hemiParameters.atlas.x){discard;}
 if(hemiParameters.extra.y!=0u){let xy=fract(clip.xy/f32(hemiParameters.batch.z))*2.0-1.0;if(dot(xy,xy)>1.0){discard;}}
 let piece=hemiPatches[pieceIndex];var depthValue=clip.z;
 if(HEMI_COVERAGE){
  let disk=fract(clip.xy/f32(hemiParameters.batch.z))*2.0-1.0;
  let hit=hemiReceivers[receiverIndex];let direction=hemiBasis(hit.normal.xyz)*vec3<f32>(disk.x,-disk.y,sqrt(max(0.0,1.0-dot(disk,disk))));
  let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0)*4.0*EPSILON;
  let distance=hemiTriangleDistance(piece,origin,direction,1e-6);if(distance<=EPSILON){discard;}
  depthValue=EPSILON/distance;
 }
 if(piece.a.w!=0.0){return HemiFragment(vec4<f32>(0,0,0,select(1.0,-1.0,piece.normal.w==1.0)),depthValue);}
 let receiver=hemiReceivers[receiverIndex];let center=(piece.a.xyz+piece.b.xyz+piece.c.xyz)/3.0;
 let side=select(1u,0u,dot(piece.normal.xyz,receiver.position.xyz-center)>=0.0);
 var value=piece.direct[side].xyz;let depth=u32(receiver.normal.w);
 let maximum=select(0u,min(4u,state.options.x-depth-3u),state.options.x>depth+3u);
 for(var k=0u;k<maximum;k++){value+=piece.photons[side*4u+k].xyz;}
 return HemiFragment(vec4<f32>(value,1),depthValue);
}
@fragment fn hemiFragment(@builtin(position) clip:vec4<f32>,@location(0) @interpolate(flat) tile:u32,@location(1) @interpolate(flat) pieceIndex:u32,@location(2) @interpolate(flat) receiverIndex:u32)->@location(0) vec4<f32>{return hemiFragmentValue(clip,tile,pieceIndex,receiverIndex).color;}
@fragment fn hemiCoverageFragment(@builtin(position) clip:vec4<f32>,@location(0) @interpolate(flat) tile:u32,@location(1) @interpolate(flat) pieceIndex:u32,@location(2) @interpolate(flat) receiverIndex:u32)->HemiFragment{return hemiFragmentValue(clip,tile,pieceIndex,receiverIndex);}
fn hemiReadFace(d:vec3<f32>,local:u32)->vec4<f32>{
 if(hemiParameters.extra.y!=0u){
  let size=hemiParameters.batch.z;let xy=clamp(vec2<u32>((vec2<f32>(0.5)+vec2<f32>(0.5,-0.5)*d.xy)*f32(size)),vec2<u32>(0),vec2<u32>(size-1u));
  let base=vec2<u32>(local%hemiParameters.atlas.x,local/hemiParameters.atlas.x)*size;
  return textureLoad(hemiAtlas,vec2<i32>(base+xy),0);
 }
 var face=0u;
 if(abs(d.x)>d.z && abs(d.x)>=abs(d.y)){face=select(2u,1u,d.x>0.0);}
 else if(abs(d.y)>d.z){face=select(4u,3u,d.y>0.0);}
 let p=hemiFaceCoordinates(d,face);let uv=vec2<f32>(0.5)+vec2<f32>(0.5,-0.5)*p.xy/p.z;
 let size=hemiParameters.batch.z;
 let xy=clamp(vec2<u32>(uv*f32(size)),vec2<u32>(0),vec2<u32>(size-1u));
 let tile=local*5u+face;let base=vec2<u32>(tile%hemiParameters.atlas.x,tile/hemiParameters.atlas.x)*size;
 return textureLoad(hemiAtlas,vec2<i32>(base+xy),0);
}
@compute @workgroup_size(64) fn reduceHemiMaps(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=hemiParameters.batch.y){return;}
 let index=hemiParameters.batch.x+id.x;let hit=hemiReceivers[index];var value=vec3<f32>(0);
 photonViews[state.size.x*state.size.y+index]=vec4<f32>(0);
 if(hit.position.w>0.0 && u32(hit.normal.w)+1u<state.options.x){
  let size=hemiParameters.batch.z;var count=0u;
  for(var y=0u;y<size;y++){for(var x=0u;x<size;x++){
   let xy=(vec2<f32>(f32(x),f32(y))+0.5)*(2.0/f32(size))-1.0;
   let radius=dot(xy,xy);if(radius>1.0){continue;}
   let localDirection=vec3<f32>(xy,sqrt(max(0.0,1.0-radius)));let cell=hemiReadFace(localDirection,id.x);
   value+=cell.rgb;
   if(hemiParameters.extra.z!=0u&&cell.a<0.0){value+=hemiSecondary(hit,hemiBasis(hit.normal.xyz)*localDirection);}
   count++;
  }}
  value*=PI/f32(count);
  photonViews[state.size.x*state.size.y+index]=vec4<f32>(value,0);
  if(HEMI_PHOTONS){
   let surface=Surface(hit.position.xyz,hit.normal.xyz,hit.geometric.xyz,vec3<f32>(1),true,0u);
   value+=photonIrradianceLimited(surface,photonDepthBudget(u32(hit.normal.w)));
  }
 }
 photonViews[index]=vec4<f32>(value,select(0.0,hit.normal.w+1.0,hit.position.w>0.0));
}
