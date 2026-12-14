import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const PI=Math.PI,X=[PI/2,0,0],Z=[0,0,PI/2],V=p=>new T.Vector3(...p);
export const rubber=0x17212b,ink=0x263540,metal=0x9eaeb7,steel=0x5c7583,ivory=0xe5e8e2,brass=0xc89752,cyan=0x40f3e7,warning=0xffac43;
export const pose=(p=[0,0,0],a=[0,0,0],s=[1,1,1])=>new T.Matrix4().compose(V(p),new T.Quaternion().setFromEuler(new T.Euler(...a)),V(s));
export function clear(root){
 root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){o.material.map?.dispose();o.material.dispose()}});
 root.clear();root.removeFromParent();
}
export class Kit {
 constructor(){
  this.layers={};this.loc=new T.Matrix4();this.map=null;this.picks=[];this.stickers=[];this.where={};
 }
 at(p,ang,fn,scale){
   const old=this.loc;this.loc=old.clone().multiply(pose(p,ang,scale));fn();this.loc=old;
 }
 pt(p){return V(p).applyMatrix4(this.loc)}
 hit(id,p,size,kind='pin',name='',angles){
   const m=this.loc.clone().multiply(pose(p,angles,size));
   const obj=new T.Mesh(hitgeo,hitmat);obj.matrixAutoUpdate=false;obj.matrixWorld.copy(m);obj.matrix.copy(m);
   obj.userData={id,kind,name,point:this.pt(p)};
   this.picks.push(obj);this.where[id]=this.pt(p);
 }
 add(geo,c,p=[0,0,0],a=[0,0,0],style='base',scale){
   let g=geo.index?geo.toNonIndexed():geo;g.applyMatrix4(this.loc.clone().multiply(pose(p,a,scale)));
   if(style!=='label'){
     g.deleteAttribute('uv');
     const color=new T.Color(c),n=g.attributes.position.count;
     if(!g.attributes.color){const arr=new Float32Array(3*n);for(let i=0;i<n;i++)color.toArray(arr,i*3);
     g.setAttribute('color',new T.BufferAttribute(arr,3));}
   }
   (this.layers[style]??=[]).push(g);
 }
 box(p,size,c,r=0,a,style){
   this.add(r?new RoundedBoxGeometry(...size,1,r):new T.BoxGeometry(...size),c,p,a,style);
 }
 cyl(p,r,h,c,a,style,n=24,r2=r){this.add(new T.CylinderGeometry(r,r2,h,n),c,p,a,style)}
 tor(p,r,w,c,a,style){this.add(new T.TorusGeometry(r,w,8,36),c,p,a,style)}
 ball(p,size,c,style){this.add(new T.SphereGeometry(1,18,12),c,p,undefined,style,size)}
 tube(points,r,c,style='base',smooth=true,side=null,dash=false){
   const v=points.map(p=>p.isVector3?p:V(p));
   const curve=v.length>2?new T.CatmullRomCurve3(v,false,'catmullrom',smooth?.43:0):new T.LineCurve3(v[0],v[1]);
   const build=(path,len)=>{
     let g=new T.TubeGeometry(path,len, r,side?12:8,false);
     if(side){
       const cc=new T.Color(c),cs=new T.Color(side),buf=[];
       for(let i=0;i<g.attributes.position.count;i++){const j=i%13;buf.push(...(j===2||j===3||j===8||j===9?cs:cc).toArray())}
       g.setAttribute('color',new T.Float32BufferAttribute(buf,3));
     }
     this.add(g,c,undefined,undefined,style);
   };
   if(dash){
     const n=Math.max(2,Math.ceil(curve.getLength()/.28));
     for(let i=0;i<n;i++)build(new T.LineCurve3(curve.getPointAt(i/n),curve.getPointAt((i+.61)/n)),1);
   }else build(curve,v.length>2?Math.max(14,v.length*5):1);
 }
 panel(points,depth,c,p=[0,0,0],ang,style,bevel=.024){
   let sh=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
   let g=new T.ExtrudeGeometry(sh,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2});
   g.translate(0,0,-depth/2);this.add(g,c,p,ang,style)
 }
 label(t,p,w,h,fg='#eef6fa',bg='',a){
   if(!this.map){
    const c=document.createElement('canvas');c.width=2048;c.height=1024;
    this.map=c;this.ctx=c.getContext('2d');this.ox=0;this.oy=0;
   }
   const ctx=this.ctx,bw=Math.max(36,Math.min(448,Math.ceil(44*w/h))),bh=48;
   if(this.ox+bw+4>2048){this.ox=0;this.oy+=52}
   const x=this.ox,y=this.oy;this.ox+=bw+4;
   if(y+48>1024)throw Error('Beschriftungsfläche voll.');
   if(bg){ctx.fillStyle=bg;ctx.fillRect(x,y,bw,bh)}
   ctx.fillStyle=fg;ctx.font='bold 38px Menlo, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(t,x+bw*.5,y+bh*.52,bw-3);
   let g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;
   for(let i=0;i<4;i++){uv.setXY(i,(x+.5+uv.getX(i)*(bw-1))/2048,1-(y+.5+(1-uv.getY(i))*(bh-1))/1024)}
   this.add(g,0,p,a,'label');
 }
 finish(){
   const root=new T.Group();
   for(const [style,gs] of Object.entries(this.layers)){
     const geo=mergeGeometries(gs,false);
     if(!geo)throw Error('Geometrie konnte nicht verbunden werden');
     const opt={vertexColors:true};
     let m;
     if(style==='label'){
       const tex=new T.CanvasTexture(this.map);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
       m=new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.16,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
     }else if(style==='light'||style==='line'||style==='overlay'){
       m=new T.MeshBasicMaterial({...opt,depthWrite:style!=='overlay',depthTest:style!=='overlay'});
     }else if(style==='glass'||style==='xray'){
       m=new T.MeshPhongMaterial({...opt,transparent:true,opacity:style==='glass'?.24:.21,side:T.DoubleSide,depthWrite:false,shininess:30});
     }else m=new T.MeshPhongMaterial({...opt,specular:style==='metal'?0x777777:style==='paint'?0x373737:0x151515,shininess:style==='paint'?66:style==='metal'?43:22,flatShading:false});
     const mesh=new T.Mesh(geo,m);mesh.name=style;mesh.renderOrder=style==='overlay'?6:style==='label'?3:1;
     root.add(mesh);
   }
   this.layers={};this.ctx=null;this.map=null;
   root.userData={where:this.where,picks:this.picks};return root;
 }
}
const hitgeo=new T.BoxGeometry(),hitmat=new T.MeshBasicMaterial({side:T.DoubleSide});
export {T};
