import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function randgen(seed) {
 return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
}
export function node(parent,x=0,y=0,z=0) {
 const g=new T.Group(); g.position.set(x,y,z); parent.add(g); return g;
}
export const paint=(color,roughness=.54,metalness=.1,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
export const solid=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});
export function obj(parent,geo,mat,x=0,y=0,z=0) {
 const m=new T.Mesh(geo,mat); m.position.set(x,y,z); parent.add(m); return m;
}
export function brick(p,m,x,y,z,w,h,d,r=0) {
 return obj(p,r?new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)):new T.BoxGeometry(w,h,d),m,x,y,z);
}
export function rod(p,m,x,y,z,r,h,n=12) {
 return obj(p,new T.CylinderGeometry(r,r,h,n),m,x,y,z);
}
export function face(p,m,x,y,z,w,h,ang=0) {
 const o=obj(p,new T.PlaneGeometry(w,h),m,x,y,z); o.rotation.y=ang; return o;
}
export function texture(w,h,draw) {
 const c=document.createElement('canvas'); c.width=w;c.height=h;
 const ctx=c.getContext('2d');draw(ctx,w,h);
 const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
const halos=new Map();
export function glow(parent,x,y,z,w,h,color,amount=.5) {
 let base=halos.get('light');
 if(!base) {
  base=texture(128,128,c=>{const g=c.createRadialGradient(64,64,0,64,64,64);for (let [a,b] of [[0,1],[.09,.77],[.23,.33],[.47,.10],[.8,.02],[1,0]])g.addColorStop(a,'rgba(255,255,255,'+b+')');c.fillStyle=g;c.fillRect(0,0,128,128)});
  halos.set('light',base);
 }
 const mesh=new T.Sprite(new T.SpriteMaterial({map:base,color,transparent:true,opacity:amount,depthWrite:false,blending:T.AdditiveBlending,fog:false}));
 mesh.position.set(x,y,z);mesh.scale.set(w,h,1);parent.add(mesh);return mesh;
}
export function shade(g,x,y,z,w,d,a=.9,col=0x010b13,lit=false) {
 let map=halos.get('shade');
 if(!map) {
 map=texture(256,256,c=>{const g=c.createRadialGradient(128,128,0,128,128,128);for(let [n,v] of [[0,1],[.42,.78],[.72,.24],[1,0]])g.addColorStop(n,'rgba(255,255,255,'+v+')'); c.fillStyle=g;c.fillRect(0,0,256,256)});halos.set('shade',map)}
 const m=solid(col,{map,transparent:true,opacity:a,depthWrite:false,blending:lit?T.AdditiveBlending:T.NormalBlending});
 const o=face(g,m,x,y,z,w,d);o.rotation.x=-Math.PI/2;return o;
}
export function batch(g) {
 // Only collapse static, opaque meshes. Keep signs, alpha and moving parts independent.
 const partitions=new Map();g.updateWorldMatrix(true,true);
 const inv=g.matrixWorld.clone().invert();
 g.traverse(o=>{if(!o.isMesh||o.material.transparent||Array.isArray(o.material)||o.isInstancedMesh||o.isReflector)return;
  if(!partitions.has(o.material)) partitions.set(o.material,[]);
  partitions.get(o.material).push(o);
 });
 for(const [m,meshes] of partitions) {
  if(meshes.length<2)continue;
  const list=meshes.map(o=>{
    const ge=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    ge.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    return ge;
  });
  const result=mergeGeometries(list,false);
  if(result){ meshes.forEach(o=>{o.removeFromParent();o.geometry.dispose()});obj(g,result,m) }
  list.forEach(geo=>geo.dispose());
 }
 return g;
}
