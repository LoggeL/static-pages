import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {node,paint,solid,brick,rod,texture,face,glow,shade,batch,randgen,obj} from './tools.js';

function wetRoad(scene,small) {
 const ground=new Reflector(new T.PlaneGeometry(130,12.5),{textureWidth:small?480:880,textureHeight:small?340:500,multisample:0,clipBias:.001});
 ground.rotation.x=-Math.PI*.5; ground.position.set(0,-.121,8.88);scene.add(ground);
 const r=randgen(337);
 const noise=texture(512,512,c=>{
  const px=c.createImageData(512,512);
  for(let i=0;i<px.data.length;i+=4){px.data[i]=r()*255;px.data[i+1]=r()*255;px.data[i+2]=r()*255;px.data[i+3]=255}c.putImageData(px,0,0)
 });
 noise.colorSpace=T.NoColorSpace;noise.wrapS=noise.wrapT=T.RepeatWrapping;
 const m=ground.material;m.uniforms.ripple={value:noise};
 m.vertexShader=m.vertexShader.replace('void main()', 'varying vec2 world; void main()').replace('vUv =','world = position.xy; vUv =');
 m.fragmentShader=`
 uniform sampler2D tDiffuse, ripple;
 varying vec2 world;
 varying vec4 vUv;
 void main(){
  vec2 uv=vUv.xy/vUv.w;
  vec3 n=texture2D(ripple,world*vec2(.055,.18)).rgb-.5;
  float rag=texture2D(ripple,world*.003).x;
  vec2 d=vec2(n.x*.010,n.y*(.048+rag*.093));
  vec3 mirrored=texture2D(tDiffuse,uv+d).rgb*.45+texture2D(tDiffuse,uv-d*.47).rgb*.31+texture2D(tDiffuse,uv+d*.3).rgb*.24;
  float crack=smoothstep(.355,.64,rag)*.4;
  vec3 bed=vec3(.009,.028,.044)*(1.+n.z*.65);
  gl_FragColor=vec4(bed+mirrored*(.115+crack),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
 return ground;
}
export function makeCity(scene,small) {
 const r=randgen(42173);
 const group=node(scene);
 const metal=paint(0x285062,.38,.56),asphalt=paint(0x1d3948,.73),gravel=paint(0x4c6a73,.48);
 const ash=solid(0x718992), gold=solid(0xf4bc53),teal=solid(0x8ddcd7);
 const trees=[0x0b282b,0x1b4950,0x245756,0x10363d].map(v=>paint(v,.9,0));
 const concrete=texture(512,512,c=>{
  c.fillStyle='#809499';c.fillRect(0,0,512,512);
  for(let i=0;i<37000;i++){c.fillStyle=r()<.5?'#bce3d938':'#16323949';c.fillRect(r()*512,r()*512,r()*3,1)}
  c.lineWidth=2;c.strokeStyle='#24384199';
  for(let i=0;i<2;i++)for(let j=0;j<4;j++)c.strokeRect(i*256+(j%2?128:0),j*128,256,128);
  c.beginPath();c.moveTo(0,256);c.lineTo(512,256);c.stroke();
 });
 concrete.wrapS=concrete.wrapT=T.RepeatWrapping;concrete.repeat.set(28,2.4);
 const pavement=paint(0xc5d5dc,.43,.28,{map:concrete,bumpMap:concrete,bumpScale:.013});
 brick(group,asphalt,0,-.23,-4.88,100,.18,21);
 const slab=face(group,pavement,0,0,-1.62,100,8.57);slab.rotation.x=-Math.PI/2;
 brick(group,gravel,0,-.083,2.62,100,.148,.1);
 brick(group,asphalt,0,-.25,8,121,.07,17);
 const road=wetRoad(scene,small);
 for(let i=-38;i<39;i++) {
  brick(group,gravel,i*1.35,-.054,2.68,1.34,.116,.15);
  if(i>=-4&&i<6)brick(group,gold,i*1.35,.007,2.28,1.255,.008,.102);
  if(i%3===0)brick(group,ash,i*1.35,-.113,6.51,2.08,.007,.12);
 }
 brick(group,ash,0,-.111,3,111,.006,.049);
 brick(group,gravel,0,-.08,14.62,120,.2,.7);
 const shadow=solid(0x071723);
 const poleMat=paint(0x163746,.49,.5);
 const amber=solid(0xffdfa1);const cool=solid(0xa6edfb);
 function lamp(x,z,sign,distant=false) {
  const height=distant?5:5.7;
  rod(group,poleMat,x,height/2,z,.074,height);
  rod(group,metal,x,.32,z,.159,.64);
  rod(group,metal,x,height-.03,z+sign*.725,.055,1.56).rotation.x=1.57;
  const z1=z+sign*1.69;
  brick(group,metal,x,height,z1,.41,.13,.94);
  brick(group,distant?cool:amber,x,height-.086,z1,.35,.042,.82);
  glow(scene,x,height-.14,z1,4,3.8,distant?0x83dcff:0xffb351,.78);
  glow(scene,x,height-.23,z1,1.1,.68,0xfff1d1,.94);
  if(!distant)shade(scene,x,-.106,5,2.8,11,.106,0xffbd63,true);
 }
 for(let x of [-47,-31,-19,-10.65,9,21,34,48])lamp(x,2,1);
 for(let x=-32;x<42;x+=9.9)lamp(x,14,-1,true);
 // Repeating factory bays, pipe runs, tall windows and a rail fence behind the stop.
 const siding=[0x193b50,0x122b44,0x133846,0x244256,0x2d4758].map(v=>paint(v,.72,.26));
 const win=[0x15465a,0x214052,0x234956,0x457786,0x639a9d,0xffc583,0xffde9d,0x89cacd,0x1a4657].map(v=>solid(v));
 const red=solid(0xff6548);
 for(const side of [-1,1]) {
  const z=side===1?22:-14;
  for(let i=-9;i<10;i++) {
   let x=i*7.6, floors=1+Math.floor(r()*3.2),h=floors*2.7+1.4;
   if(i===0) {h=4.2;floors=1}
   const d=z+side*r()*5;
   brick(group,siding[~~(r()*5)],x,h/2,d,7.56,h,5.4);
   const f=d-2.75*side;
   brick(group,metal,x,h,f,7.63,.18,.28);
   for(let j=0;j<6;j++){
    brick(group,metal,x-3.63+j*1.46,h*.5,f, .076,h,.11);
    if(j>=5) continue;
    for(let k=0;k<floors;k++){
     const y=k*2.7+1.84;
     brick(group,win[~~(r()*9)],x-2.92+j*1.46,y,f,1.25,1.32,.081);
     brick(group,metal,x-2.92+j*1.46,y,f-.08*side,1.25,.04,.05);
    }
   }
   if(r()<.7)brick(group,metal,x,h+.51,d,2.7,1.02,2);
   if(r()<.24){rod(group,metal,x+1,h+1.72,d,.071,3.44);rod(group,red,x+1,h+3.46,d,.084,.165);glow(scene,x+1,h+3.46,d,.97,1,0xff3d13,.63)}
  }
 }
 for(const x of [-12.8,-10.85,9.25,27.1]){
  const h=12+r()*5,z=-19;
  rod(group,metal,x,h/2,z,.655,h,24);
  for(let i=1;i<=5;i++)rod(group,i%2===0?red:ash,x,h-i*.68,z,.662,.69,24);
  rod(group,red,x,h+.18,z,.09,.16);glow(scene,x,h+.2,z,1.8,1.5,0xff4b2d,.6);
 }
 for(const y of [.23,1.78])brick(group,metal,0,y,-5.7,101,.055,.07);
 for(let i=-188;i<188;i++)brick(group,metal,i*.24,.94,-5.7,i%10===0?.077:.022,1.88,.038);
 for(let i=0;i<2;i++)rod(group,metal,0,3.5+i*.42,-8,.14,110).rotation.z=1.57;
 for(let i=-8;i<9;i++)brick(group,metal,i*6,1.9,-8,.14,3.8,.17);
 const wallSign=texture(1024,180,c=>{c.fillStyle='#10374b';c.fillRect(0,0,1024,180);c.fillStyle='#88cdcd';c.font='800 120px Bricolage';c.fillText('03    WERK',46,130);c.fillStyle='#edbe50';c.fillRect(855,26,125,124);});
 face(group,solid(0x91becb,{map:wallSign}),-4,4.2,-9.6,4.7,.826);
 function tree(x,z,h){
  brick(group,gravel,x,.24,z,1.64,.48,1.43);
  brick(group,shadow,x,.5,z,1.52,.04,1.32);
  rod(group,asphalt,x,h*.36,z,.145,h*.72,9);
  for(let j=0;j<18;j++){
   const k=r()*6.28,rr=r()*1.34;
   const o=obj(group,new T.IcosahedronGeometry(.66+r()*.65,0),trees[~~(r()*4)],x+Math.sin(k)*rr,h-.96+r()*2.2-rr*.61,z+Math.cos(k)*rr);o.rotation.set(k,r()*3,r()*4);
  }
  for(let j=0;j<9;j++)obj(group,new T.IcosahedronGeometry(.22+r()*.2,0),trees[~~(r()*4)],x+r()*1.24-.62,.6+r()*.16,z+r()*.94-.46)
 }
 for(let [x,z,h] of [[-5.7,-3.14,4.4],[5.3,-2.62,4.37],[12,-1,5.2],[-16,-3.65,5.6],[-8,16,5.4],[-25,16,6.2],[11,16,4.65]])tree(x,z,h);
 for(let x of [-4.3,4.48,5.65,6.82,7.99]){
  rod(group,poleMat,x,.43,1.87,.092,.86);rod(group,metal,x,.088,1.87,.126,.176);
  for(const y of [.621,.729])rod(group,gold,x,y,1.87,.094,.069);
 }
 for(let x of [-52,58])for(let i=0;i<23;i++){
  const h=r()*10+6;
  brick(group,siding[i%5],x,h*.5,i*2.31-21,6,h,2.34)
 }
 batch(group);
 // Reflections are reused when only rain is moving.
 const updateMirror=road.onBeforeRender;
 let primed=false;
 road.onBeforeRender=function(...a){if(!primed||this.forceUpdate){updateMirror.apply(this,a);primed=true;}};
 return road;
}
export function rainfall(scene,small){
 const r=randgen(42869);
 const amount=small?1600:4300;
 const coords=new Float32Array(amount*6),motes=[];
 for(let i=0;i<amount;i++) {
  let x=r()*28-15,z=r()*19-6;if(x>-2.73&&x<2.64&&z>-1.21&&z<1.6){z-=3.9}
  motes.push({x,y:r()*10,z,h:.08+r()*.26,v:7+r()*4});
 }
 const geo=new T.BufferGeometry(),attr=new T.BufferAttribute(coords,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr);
 const lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xc2ecfa,transparent:true,opacity:.216,depthWrite:false,blending:T.AdditiveBlending}));
 lines.frustumCulled=false;scene.add(lines);
 const rings=new T.InstancedMesh(new T.RingGeometry(.96,1,20),solid(0xabdcff,{transparent:true,opacity:.345,depthWrite:false}),small?42:112);
 const ringpos=[];const o=new T.Object3D();
 for(let i=0;i<rings.count;i++)ringpos.push([r()*14-7,1.76+r()*6.37,r()]);
 scene.add(rings);
 return t=>{
  for(let i=0;i<amount;i++){
   const f=motes[i],j=i*6;
   const y=((f.y-t*f.v)%10+10)%10, x=f.x+.118*y;
   coords[j]=x;coords[j+1]=y;coords[j+2]=f.z;
   coords[j+3]=x-.118*f.h;coords[j+4]=y-f.h;coords[j+5]=f.z;
  }
  attr.needsUpdate=true;
  for(let i=0;i<rings.count;i++){
   const [x,z,start]=ringpos[i],u=(t*1.39+start)%1;
   o.position.set(x,z>2.76?-.104:.012,z);o.rotation.x=-Math.PI*.5;
   o.scale.setScalar(u*.185+.016);o.updateMatrix();rings.setMatrixAt(i,o.matrix)
  }
  rings.instanceMatrix.needsUpdate=true;
 };
}
