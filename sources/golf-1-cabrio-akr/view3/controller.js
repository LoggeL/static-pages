import {dashboard} from './dash.js';
import {T,V,Kit,clear,cyan,ivory,warning} from './kit.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {board,showBoard} from './board.js';
import {harness,destinations} from './parts.js';
import {cabrio,carCables} from './car.js';

window.createGolfViewer=function(api){
 const arena=document.getElementById('space'),markers=document.getElementById('markers'),tip=document.getElementById('hoverpin');
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-12,12,6,-6,.05,160);
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power',preserveDrawingBuffer:true});
 renderer.outputColorSpace=T.SRGBColorSpace;
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','3D-Modell. Pfeiltasten drehen, Plus und Minus zoomen, 0 setzt die Ansicht zurück.');
 arena.appendChild(canvas);
 const orbit=new OrbitControls(camera,canvas);
 orbit.enableDamping=false;orbit.zoomSpeed=1;orbit.rotateSpeed=.68;orbit.screenSpacePanning=true;
 orbit.minZoom=.59;orbit.maxZoom=13;
 orbit.touches.TWO=T.TOUCH.DOLLY_PAN;
 scene.add(new T.HemisphereLight(0xfffcf5,0xaac6e8,1.58));
 for(const [x,y,z,lum,col] of [[-6,9,7,1.89,0xfffcf2],[7,2,1,.62,0xaccfff],[1,5,-7,1.75,0xe5f2ff],[-3,-4,-1,.29,0x7dabc7]]){
   const l=new T.DirectionalLight(col,lum);l.position.set(x,y,z);scene.add(l)
 }
 const base=board(api),loc=base.userData.where;scene.add(base);
 let car,layer,state=null,currentTags=[],raf=0,W=0,H=0,ratio=1,queued=false,prevHit=null;
 let ray=new T.Raycaster(),start=null,isDragging=false,ids=new Set(),moved=false,origin=null;
 const small=()=>ratio<1.17;
 function schedule(){
   if(raf||!state||!arena.clientWidth)return;raf=requestAnimationFrame(draw);
 }
 function draw(){
   raf=0;if(!state||!arena.clientWidth)return;
   renderer.render(scene,camera);
   const spots=[];
   for(const {p,el} of currentTags){
     const n=p.clone().project(camera),w=el.offsetWidth,h=el.offsetHeight;
     let x=Math.max(4,Math.min(W-w-4,(1+n.x)*W*.5-w*.5)),y=Math.max(8,Math.min(H-h-5,(1-n.y)*H*.5-h*.5));
     const onscreen=Math.abs(n.x)<1.02&&Math.abs(n.y)<1.04;
     const overlap=(x,y)=>spots.some(s=>x<s.x+s.w+4&&x+w>s.x-4&&y<s.y+s.h+4&&y+h>s.y-4);
     for(const shift of [0,h+5,-(h+5),2*(h+5),-2*(h+5)]){
       if(!overlap(x,y+shift)&&y+shift>4&&y+shift<H-h-3){y+=shift;break}
     }
     if(onscreen&&(!overlap(x,y)||el.classList.contains('active'))&&!(y<49&&x+w>W-173)){
       el.style.visibility='visible';el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
       spots.push({x,y,w,h});
     }else el.style.visibility='hidden';
   }
 }
 orbit.addEventListener('change',schedule);
 function reset(zoomFocus=false){
   const carmode=state.part==='car',loom=state.part==='loom',front=state.part==='front';
   let focus=carmode?V([0,2.1,0]):V([0,0,.26]);
   let v=carmode?(small()?[-33,24,17]:[-15,17,32]):front?[-4.5,6.2,-34]:loom?[3.5,6,36]:[4.45,7,36];
   if(zoomFocus&&state.sel&&!carmode&&!front){
     focus=loc[state.sel.split('/')[0]]?.clone()||loc[state.sel].clone();v=[.3,1.2,38];
   }
   if(state.part==='dash'){v=[.6,3.8,37];focus=V([0,-.213,0])}
   const w=carmode?(small()?16.95:19.1):loom?(small()?15.3:23.8):15.23;
   let h=state.part==='dash'?10.96:carmode?(small()?19.4:10.47):loom?(small()?19.35:12.9):front?9.73:9.53;
   if(loom&&destinations(state).length>=5)h=small()?20.06:13.88;
   const tall=Math.max(h,w/ratio);
   camera.top=tall*.5;camera.bottom=-tall*.5;camera.left=-tall*ratio*.5;camera.right=tall*ratio*.5;
   camera.zoom=zoomFocus?Math.min(11,Math.max(3.2,tall/(state.sel==='Y/3'&&ratio<1?4.6:2.96))):1;
   camera.position.copy(focus).add(V(v));camera.up.set(0,1,0);
   orbit.target.copy(focus);camera.updateProjectionMatrix();orbit.update();
   schedule();
 }
 function rebuild(reframe){
   if(!state||!W||!H)return;
   tip.hidden=true;
   if(layer)clear(layer);
   state.narrow=small();
   const dash=state.part==='dash';base.visible=!dash&&state.part!=='car';
   if(!dash&&!base.visible&&(!car||state.xray!==car.userData.xray)){
     if(car)clear(car);car=cabrio(state.xray);car.userData.xray=state.xray;scene.add(car);
   }
   if(car)car.visible=!dash&&!base.visible;
   const q=new Kit();let tags=[];
   if(base.visible){
     showBoard(q,loc,api,state);
     if(state.part==='loom')tags=harness(q,loc,api,state);
   }else if(!dash)tags=carCables(q,api,state);
   if(dash){const d=dashboard(api,state);layer=d.root;tags=d.tags}else layer=q.finish();scene.add(layer);
   currentTags=[];markers.replaceChildren();
   tags.sort((a,b)=>Number(b.active)-Number(a.active));
   for(const t of tags){
     const b=document.createElement('button');b.className='tag3'+(t.active?' active':'');
     if(t.id){
       const code=document.createElement('b');code.textContent=t.id;b.appendChild(code);
       b.onclick=()=>api.pick(t.ids?.length>1&&t.active?t.ids[(t.ids.indexOf(t.id)+1)%t.ids.length]:t.id);
     }else b.disabled=true;
     b.appendChild(document.createTextNode(t.title));markers.appendChild(b);
     currentTags.push({el:b,p:t.p});
   }
   if(reframe||state.detail)reset(state.detail);else schedule();
 }
 function resize(){
   const w=arena.clientWidth,h=arena.clientHeight;
   if(w<1||h<1||!state)return;
   if(w===W&&h===H){schedule();return}
   const wasSmall=small();W=w;H=h;ratio=W/H;
   renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));renderer.setSize(W,H,false);
   if(wasSmall!==small()||!layer)rebuild(true);else reset(state.detail);
 }
 new ResizeObserver(resize).observe(arena);
 function locate(e){
   if(!state)return null;
   const r=canvas.getBoundingClientRect();
   const pt=new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
   ray.setFromCamera(pt,camera);
   const candidates=layer.userData.picks.concat(base.visible?base.userData.picks:[]);
   const ff=camera.position.z<-.42;
   for(const hit of ray.intersectObjects(candidates,false)){
     const d=hit.object.userData;
     if(!base.visible||d.kind==='part'||d.kind==='wire'&&!ff||(d.kind==='front')===ff)return d;
   }
 }
 canvas.addEventListener('pointermove',ev=>{
   if(start&&Math.hypot(ev.clientX-start.x,ev.clientY-start.y)>5)moved=true;
   if(ev.pointerType!=='mouse'||ev.buttons||!layer){tip.hidden=true;return}
   const d=locate(ev);canvas.style.cursor=d?'pointer':'grab';tip.hidden=!d;
   if(d){
     const rect=canvas.getBoundingClientRect();
     tip.textContent=(d.kind==='front'?api.frontTitle(d.id):d.id)+' · '+d.name;
     tip.style.left=Math.max(6,Math.min(W-tip.offsetWidth-6,ev.clientX-rect.left+8))+'px';
     tip.style.top=Math.max(tip.offsetHeight+6,ev.clientY-rect.top-13)+'px';
   }
 });
 canvas.addEventListener('pointerleave',()=>tip.hidden=true);
 canvas.addEventListener('pointerdown',e=>{
   ids.add(e.pointerId);tip.hidden=true;
   if(ids.size===1){start={x:e.clientX,y:e.clientY};moved=false}
   else moved=true;
 });
 canvas.addEventListener('pointercancel',e=>{ids.delete(e.pointerId);moved=true;start=null});
 canvas.addEventListener('pointerup',e=>{
   ids.delete(e.pointerId);
   if(e.button===0&&!moved&&start&&ids.size===0&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<6){
     const d=locate(e);if(d)api.pick(d.id,d.kind);
   }
   start=null;
 });
 function action(k){
   if(k==='home'){reset(false);return}
   if(k==='closer'||k==='farther'){
    camera.zoom=T.MathUtils.clamp(camera.zoom*(k==='closer'?1.35:1/1.35),orbit.minZoom,orbit.maxZoom);
    camera.updateProjectionMatrix();
   }else if(k.startsWith('Arrow')){
     const s=new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
     s.theta+=k==='ArrowLeft'?-.21:k==='ArrowRight'?.21:0;
     s.phi=T.MathUtils.clamp(s.phi+(k==='ArrowUp'?-.21:k==='ArrowDown'?.21:0),.02,Math.PI-.02);
     camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(s));orbit.update();
   }schedule();
 }
 canvas.addEventListener('keydown',e=>{
   let key=({'+':'closer','=':'closer','-':'farther','0':'home'})[e.key]||e.key;
   if(['closer','farther','home'].includes(key)||key.startsWith('Arrow')){e.preventDefault();action(key)}
 });
 canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();api.lost(true)});
 canvas.addEventListener('webglcontextrestored',()=>{api.lost(false);schedule()});
 return {action,update(next){
   const old=state;
   const reframe=!old||old.part!==next.part||old.detail!==next.detail||old.active.key!==next.active.key;
   state={...next};
   if(!W){resize();return}
   if(W!==arena.clientWidth||H!==arena.clientHeight){W=arena.clientWidth;H=arena.clientHeight;ratio=W/H;renderer.setSize(W,H,false)}
   rebuild(reframe);
 }};
};
