import {mount} from 'scene-source';

const data=__DATA__,model=document.createElement('canvas'),el=id=>document.getElementById(id);
const pages=[...document.querySelectorAll('.page')],panel=el('notes'),controls=el('controls'),frame=el('frame');
const params=new URLSearchParams(location.search);
const first=()=>Math.min(9,Math.max(0,(parseInt(location.hash.replace(/^#s?/,''),10)||1)-1));
const two=i=>String(i+1).padStart(2,'0');
let world,index=first(),presenter=null,hand=false,hideTimer;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches||params.has('standbild');
model.id='art';model.width=1920;model.height=1080;
function resize(){
 const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
 const portrait=vw<vh*0.94;
 document.body.classList.toggle('portrait',portrait);
 const w=portrait?990:1920,h=portrait?Math.min(2180,Math.max(1660,990*vh/vw)):1080;
 frame.style.setProperty('--height',h+'px');frame.style.setProperty('--extra',Math.max(0,h-1660)+'px');
 const k=Math.min(vw/w,vh/h);
 frame.style.transform='translate('+((vw-w*k)/2)+'px,'+((vh-h*k)/2)+'px) scale('+k+')';
}
window.addEventListener('resize',resize);
window.addEventListener('beforeprint',()=>document.body.classList.remove('portrait'));
window.addEventListener('afterprint',resize);
function failure(){
 model.hidden=true;world?.pause(true);world=null;
 document.body.dataset.render='standbild';
}
function paint(){
 if(!world)return;
 const host=pages[index].querySelector('.visual');
 world.pause(true);
 if(!host)return;
 try{
  host.append(model);
  world.pause(paused);
  world.show(index+1);
  model.dataset.scene=index+1;
 }catch(error){console.warn(error);failure()}
}
function updateNotes(){
 const d=data[index];
 const fields={
  'label':'Folie '+two(index)+' / 10   ·   '+d.topic,'heading':d.title,'voice':d.notes,
  'coming':index<9?'Danach  ·  '+data[index+1].title:'Ende des Vortrags',
  'question':d.cue?'Optionales Gespräch im Anschluss. '+d.cue:''
 };
 for(const doc of [document,presenter&&!presenter.closed?presenter.document:null]){
  if(!doc)continue;
  for(const [id,s] of Object.entries(fields)){
    const target=doc.getElementById(id);
    if(target){target.textContent=s;target.hidden=!s}
  }
 }
 const list=el('refs');
 list.replaceChildren(...d.refs.map(([name,url])=>{
   const li=document.createElement('li');
   if(url){const a=document.createElement('a');a.textContent=name;a.href=url;a.target='_blank';a.rel='noopener noreferrer';li.append(a)}
   else li.textContent=name;
   return li;
 }));
 if(presenter&&!presenter.closed)presenter.scrollTo(0,0);
}
function show(to,init=false){
 if(to<0||to>9||(!init&&to===index))return;
 pages.forEach((p,i)=>{p.hidden=i!==to});
 index=to;
 el('previous').disabled=index===0;el('next').disabled=index===9;
 document.body.dataset.page=index+1;
 if(!init)history.replaceState(null,'','#'+(index+1));
 paint();updateNotes();panel.scrollTop=0;
}
function toggleNotes(){
 if(panel.open){panel.close();return}
 hide();updateNotes();panel.showModal();panel.scrollTop=0;
}
function speaker(){
 if(panel.open)panel.close();
 if(presenter&&!presenter.closed){presenter.focus();return}
 presenter=window.open('','_blank','popup=1,width=850,height=760');
 if(!presenter){
  const btn=el('speak');
  btn.textContent='Pop-ups erlauben';
  reveal();
  setTimeout(()=>{btn.textContent='Referent'},2700);
  return;
 }
 const doc=presenter.document;
 doc.open();
 doc.write('<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Referentenansicht</title><style>html{background:#101820;color:#f8f6f2;font:normal 20px/1.53 -apple-system,system-ui,sans-serif}body{margin:0 auto;padding:32px 5%;max-width:49em}header,nav{display:flex;align-items:center;justify-content:space-between;gap:12px}#label,#time{color:#ffd676;font-variant-numeric:tabular-nums}h1{font-size:clamp(25px,4vw,36px);line-height:1.16;letter-spacing:-.03em}#voice{font-size:clamp(20px,3.05vw,30px)}#question{color:#f5dc9e}#coming{padding-top:18px;border-top:1px solid #71808e;color:#b9cddd}button{font:inherit;padding:9px 23px;border:1px solid #9db4c4;border-radius:9px;color:white;background:#182c3d;cursor:pointer}nav{justify-content:flex-end;position:sticky;bottom:0;background:#101820;padding:10px 0}</style></head><body><header><span id="label"></span><span id="time">00:00</span></header><h1 id="heading"></h1><p id="voice"></p><p id="question"></p><p id="coming"></p><nav><button id="prev">← Zurück</button><button id="forward">Weiter →</button></nav></body></html>');
 doc.close();
 const p=presenter;
 doc.getElementById('prev').onclick=()=>show(index-1);
 doc.getElementById('forward').onclick=()=>show(index+1);
 const start=Date.now();
 const tick=()=>{const t=Math.floor((Date.now()-start)/1000);doc.getElementById('time').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
 p.setInterval(tick,1000);p.addEventListener('keydown',handleKey);updateNotes();
}
async function full(){
 try{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
 }catch{}
 hide();
}
function handleKey(e){
 if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey)return;
 const key=e.key.toLowerCase();
 if(key==='n'||key==='?'){e.preventDefault();if(e.currentTarget===window)toggleNotes();return}
 if(key==='s'){e.preventDefault();speaker();return}
 if(panel.open)return;
 if((key===' '||key==='enter')&&e.target.matches?.('button:focus-visible, a:focus-visible'))return;
 const prev=()=>show(index-1),next=()=>show(index+1);
 const map={arrowleft:prev,arrowup:prev,pageup:prev,backspace:prev,arrowright:next,arrowdown:next,pagedown:next,enter:next,' ':next,home:()=>show(0),end:()=>show(9),f:full,p:()=>{paused=!paused;world?.pause(paused||!data[index].model)}};
 if(key in map){e.preventDefault();hide();map[key]()}
 if(/^[0-9]$/.test(key)){e.preventDefault();hide();show(key==='0'?9:Number(key)-1)}
}
function hide(){if(controls.contains(document.activeElement))document.activeElement.blur();controls.classList.remove('on');clearTimeout(hideTimer);document.body.classList.add('still-pointer')}
function reveal(){document.body.classList.remove('still-pointer');controls.classList.add('on');clearTimeout(hideTimer);hideTimer=setTimeout(hide,2600)}
window.addEventListener('keydown',handleKey);
window.addEventListener('hashchange',()=>show(first()));
window.addEventListener('pagehide',()=>{if(presenter&&!presenter.closed)presenter.close()});
window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!panel.open&&e.clientY>innerHeight*.83)reveal()});
el('previous').onclick=()=>{show(index-1);reveal()};
el('next').onclick=()=>{show(index+1);reveal()};
el('speak').onclick=speaker;el('fullscreen').onclick=full;el('memo').onclick=toggleNotes;el('close').onclick=toggleNotes;
if(!document.fullscreenEnabled)el('fullscreen').hidden=true;
panel.addEventListener('click',e=>{if(e.target===panel)panel.close()});
panel.onclose=()=>{el('memo').blur();hide()};
frame.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 const b=frame.getBoundingClientRect();
 hand=[e.clientX,e.clientY];
 hand.orbit=e.pointerType==='mouse'&&!!world&&data[index].model&&e.clientX-b.left>b.width*.43;
 if(hand.orbit)frame.setPointerCapture(e.pointerId);
});
frame.addEventListener('pointermove',e=>{
 if(!e.isPrimary||!hand?.orbit||!world)return;
 const dx=e.clientX-hand[0];
 if(!hand.drag&&Math.abs(dx)<9)return;
 hand.drag=true;
 world.turn(Math.min(1,Math.max(-1,dx/(innerWidth*.22))));
});
frame.addEventListener('pointercancel',()=>{if(hand?.drag)world?.turn(0);hand=false});
frame.addEventListener('pointerup',e=>{
 if(!e.isPrimary||!hand||e.button!==0)return;
 if(hand.drag){hand=false;world?.turn(0);return}
 const dx=e.clientX-hand[0],dy=e.clientY-hand[1];hand=false;
 if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){show(index+(dx<0?1:-1));return}
 if(Math.abs(dx)+Math.abs(dy)>26)return;
 const b=frame.getBoundingClientRect(),rx=(e.clientX-b.left)/b.width,ry=(e.clientY-b.top)/b.height;
 if(rx>.79&&ry>.88){reveal();return}
 hide();show(index+(rx<.22?-1:1));
});
document.addEventListener('visibilitychange',()=>{world?.pause(document.hidden||paused||!data[index].model)});
resize();show(index,true);
document.fonts.ready.then(()=>{
 try{
  if(params.has('nogl')){failure();return}
  world=mount(model);
  model.addEventListener('webglcontextlost',failure,{once:true});
  document.body.dataset.render='webgl';
  paint();
 }catch(e){console.warn('3D',e);failure()}
}).finally(()=>document.body.dataset.ready='true');
