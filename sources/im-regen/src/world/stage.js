import * as T from 'three';
import { makeLea } from './lea.js';
import { makeBus } from './bus.js';
import { makeCity, rainfall } from './street.js';
import { buildStop } from './stop.js';
import {glow,shade,node,solid,obj} from './tools.js';

const V=(...a)=>new T.Vector3(...a);
const clamp=T.MathUtils.clamp;
const lerp=T.MathUtils.lerp;
const eyeModes=['pov','test'];
function shot(id,s) {
 const standing=id!=='test'||!s.sitting;
 const exterior=id==='pov'&&s.outside;
 if(eyeModes.includes(id)){
  return [[-.37,standing?1.58:1.13,exterior?2.02:standing?.19:-.35],[-13.8,1.37,4.43],id==='test'?28:exterior?34:49,.68];
 }
 switch(id){
 case 'hero':return [[-4.1,2.24,9.57],[.08,1.38,.83],35.5,.69];
 case 'guess':return [[4.05,3.83,7.74],[.06,1.31,1.11],37,.676];
 case 'interview':return [[-2.27,1.545,3.58],[-.3,1.293,2.04],27,.694];
 case 'method':return [[3.79,12.05,3.54],[-1.22,.63,1.45],43,.687];
 case 'design':return [[-5.67,4.5,7.35],[-.38,1.45,.64],40,.68];
 case 'pilot':return [[1.15,1.61,6.37],[-.09,1.41,-.25],37,.68];
 case 'transfer':return [ [[-3.1,1.55,4.75],[-.3,1.13,2.02],32,.692], [[-3.75,2.33,6.47],[.13,1.4,-.17],38,.69], [[4.7,4.76,8.43],[-.81,1.15,1.13],34,.688] ][s.transfer];
 case 'finale':return s.closing?[[11.4,2.1,7.3],[-.6,1.33,3.0],28,.709]:[[7.67,3.1,8.3],[-1.92,1.39,1.28],33,.71];
 }
}
function makeSight(scene){
 const group=node(scene);
 const light=solid(0xffdf53,{depthTest:false,transparent:true,opacity:.94});
 const red=solid(0xff7c54,{depthTest:false,transparent:true,opacity:.87});
 const blue=solid(0x84f8f2,{depthTest:false,transparent:true,opacity:.98});
 const point=(m,x,z,sz)=>{const a=obj(group,new T.SphereGeometry(sz,12,10),m,x,1.5,z);a.renderOrder=12;return a};
 const ring=(m,x,z,sz)=>{const a=obj(group,new T.RingGeometry(sz-.026,sz,40),m,x,1.5,z);a.renderOrder=13;a.rotation.x=-Math.PI*.5};
 const path=(m,x,z,toX,toZ)=>{for(let i=0;i<20;i++){const a=i/20;point(m,lerp(x,toX,a),lerp(z,toZ,a),.044)}};
 ring(blue,-.37,.19,.205);point(blue,-.37,.19,.087);path(red,-.42,.19,-2.16,.78);point(red,-2.16,.78,.135);
 ring(light,-.37,2.02,.216);point(light,-.37,2.02,.087);path(light,-.37,2.02,-4.88,2.85);
 return group;
}
export function makeStage(canvas,{lecture=false}={}){
 const small=innerWidth<800;
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:lecture,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,small?1.65:1.45));
 renderer.setClearColor(0x1b425b,1);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.038,108);
 scene.fog=new T.FogExp2(0x16455a,.046);
 const hemi=new T.HemisphereLight(0xc8e8ff,0xa5bed6,1.06);
 const moon=new T.DirectionalLight(0x94dfff,1.89);moon.position.set(6,10,-7);
 const front=new T.DirectionalLight(0xffecd4,1.64);front.position.set(-5,5,4);
 scene.add(hemi,moon,front);
 const road=makeCity(scene,small),rain=rainfall(scene,small),stop=buildStop(scene);
 const lea=makeLea(),bus=makeBus();scene.add(lea,bus);
 const head=lea.userData.head;
 const shadow=shade(scene,0,.014,0,.98,.621,.95), feet=shade(scene,0,.016,0,.58,.34,.91);
 const bounce=new T.PointLight(0xffd469,2.6,2.9,1.7);scene.add(bounce);
 for(const side of [-.862,.862]) {
  glow(bus,4.425,.665,side,2.22,2.21,0xffe6a1,.54);
  glow(bus,4.43,.665,side,.75,.66,0xffefd7,.88);
  shade(bus,6.56,.022,side,7,1.69,.184,0xffe2a2,true);
 }
 const sight=makeSight(scene);
 const busy=()=>document.hidden||document.body.classList.contains('notes-open');
 let state={},id='',yaw=0,pitch=0,base,px=0,py=0,startAngle=0,startTilt=0,drag=false,paused=false;
 let destBus=-18.2,last=0,needs=true,portrait=false,targetWidth=0,targetHeight=0,stamp=0,dt=0,animTime=0;
 const calcSize=()=>{
  const w=Math.max(canvas.clientWidth,1),h=Math.max(canvas.clientHeight,1);
  portrait=!lecture&&matchMedia('(max-aspect-ratio: 1/1)').matches;
  if(w!==targetWidth||h!==targetHeight){renderer.setSize(w,h,false);targetWidth=w;targetHeight=h}
 };
 function pointCamera(){
  if(!base)return;
  const [a,b,f,at]=base,look=V(...b),offset=V(...a).sub(look),pov=eyeModes.includes(id);
  const w=targetWidth,h=targetHeight,r=w/h;
  const dx=portrait?.5:at;
  let fov=f;
  if(!pov) {
   const k=portrait?((id==="interview"?1.05:1.55)/r):1.68/r;
   fov=2*Math.atan(Math.tan(f*Math.PI/360)*Math.max(1,k))*180/Math.PI;
   const spherical=new T.Spherical().setFromVector3(offset);
   spherical.theta+=yaw;spherical.phi=clamp(spherical.phi+pitch,.07,Math.PI*.49);
   camera.position.copy(offset.setFromSpherical(spherical).add(look));
  } else {
   camera.position.set(...a);
   if(lecture)camera.position.z+=yaw*.74;
   if(portrait)fov*=1.08;
  }
  camera.fov=fov;camera.aspect=r;
  camera.setViewOffset(w,h,(.5-dx)*w,(.5-(portrait?.53:.487))*h,w,h);
  camera.lookAt(look);camera.updateProjectionMatrix();needs=true;
 }
 function draw(){
  if(!id)return;
  if(needs)road.forceUpdate=true;
  renderer.render(scene,camera);needs=false;
  canvas.dataset.ready=id;
 }
 function resize(){calcSize();pointCamera();draw()}
 const resizeObs=new ResizeObserver(resize);resizeObs.observe(canvas);
 const tick=now=>{
  if(canvas.hidden)return;
  requestAnimationFrame(tick);
  if(busy()||(!needs&&paused)||!id||now-last<32)return;
  dt=Math.min(.09,(now-last)/1000);last=now;
  animTime+=dt;
  if(Math.abs(destBus-bus.position.x)>.015){
   const f=clamp((now-stamp)/2650,0,1);
   bus.position.x=lerp(-18.2,destBus,1-(1-f)**2.1);needs=true;
  }
  head.rotation.y=-.24+Math.sin(animTime*.86)*.067;
  head.rotation.x=Math.sin(animTime*1.27)*.017;
  rain(animTime);draw();
 };
 function sync(next,s){
  const fresh=id!==next||state.closing!==s.closing||state.transfer!==s.transfer;
  state={...s};id=next;
  const pov=eyeModes.includes(id);
  if(fresh){yaw=pitch=0;stamp=performance.now()}
  destBus=id==='finale'&&s.closing?-3.62:-18.2;
  if(destBus===-18.2||paused)bus.position.x=destBus;
  bus.position.y=-.12;bus.position.z=4.43;
  sight.visible=id==='method';
  stop.roof.visible=!sight.visible;
  const after=['pilot','transfer','finale'].includes(id);
  let mode=after?'back':['design','test'].includes(id)?s.proto:'original';
  if(id==='transfer'&&s.transfer===0)mode='original';
  if(id==='method'&&s.phase===5)mode='window';
  stop.show(mode);
  const inside=after&&!(id==='transfer'&&s.transfer===0);
  lea.position.set(inside?-1.03:-.37,0,inside?.42:2.02);
  lea.rotation.y=inside?-1.08:-.92;
  lea.visible=shadow.visible=feet.visible=!pov&&id!=='method'&&id!=='design';
  shadow.position.set(lea.position.x+.06,.014,lea.position.z-.08);
  feet.position.set(lea.position.x,.016,lea.position.z);
  bounce.position.set(lea.position.x-.64,1.84,lea.position.z+.61);bounce.intensity=lea.visible?2.62:0;
  canvas.classList.toggle('no-drag',pov||id==='method');
  base=shot(id,state);if(lecture&&id==='pov')base=[[1.78,1.52,-.30],[-5,1.33,.84],46,.70];calcSize();pointCamera();rain(animTime);draw();
 }
 canvas.onpointerdown=e=>{
  if(lecture||eyeModes.includes(id)||id==='method')return;
  drag=true;px=e.clientX;py=e.clientY;startAngle=yaw;startTilt=pitch;
  canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!drag)return;
  const x=e.clientX-px,y=e.clientY-py;
  yaw=clamp(startAngle-4.5*x/targetWidth,-1.6,1.60);
  pitch=clamp(startTilt-y*2.7/targetHeight,-.81,.68);pointCamera();draw();
 };
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=false};
 canvas.ondblclick=()=>{if(lecture)return;yaw=pitch=0;pointCamera();draw()};
 requestAnimationFrame(tick);
 return {sync,turn(x){yaw=-x*.17;pointCamera();draw()},reset:()=>{yaw=pitch=0;pointCamera();draw()},pause(value){paused=value;if(paused){bus.position.x=destBus;draw()}}};
}
