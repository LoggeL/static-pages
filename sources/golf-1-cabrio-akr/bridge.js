let in3=false,room=null,roomError=false;
const model={part:'loom',detail:false,solo:false,xray:true,front:'S1'};
const modelLabels={loom:'Kabelbaum',back:'Rückseite',front:'Vorderseite',car:'Golf 1',dash:'Tacho · T14'};
function openPin(id){
 return active().tracks.some(t=>[t.stem,...t.legs].some(seq=>seq.some((n,i)=>n.id===id&&(seq[i-1]?.k==='!'||seq[i+1]?.k==='!'))));
}
function pick3(id,kind){
 if(kind==='front'){
   model.part='front';model.detail=false;model.front=id;
   const targets=frontItem(id).slice(2);
   if(targets.length){
    const [key,pin]= (targets.find(a=>a.split(' ')[0]===current)||targets[0]).split(' ');
    if(key!==current||pin&&pin!==sel){$('search').value='';choosePage(key,pin||'',false);return}
   }
   render3();return;
 }
 if(!wires[id])return;
 if(model.part==='front')model.part='back';
 if(!active().pins.includes(id)){$('search').value='';choosePage(forPin(id)[0].key,id,false)}
 else showPin(id,false);
}
function warn3(lost){
 $('bounds3').hidden=!lost;
 $('bounds3').innerHTML=lost?'Die 3D-Ansicht braucht WebGL 2. Öffne den Plan in einem Browser mit aktivierter Hardwarebeschleunigung. <br><br><button data-dim="flat" class="btn" style="color:#12444e">Zum 2D-Plan</button>':'';
}
const api3={tacho,wires,boxes,codes,boxPins,openPin,tachoId:id=>{const i=tacho.findIndex(row=>row[1]===id);return i>=0?'T14/'+(i+1):''},frontItem,frontTitle,frontMap,pick:pick3,lost:warn3};
const pin3=id=>'<button data-3pin="'+id+'" aria-pressed="'+(id===sel)+'" title="'+esc(wires[id].name)+'">'+id+'</button>';
const act3=(key,label,b)=>'<button data-act="'+key+'"'+(typeof b==='boolean'?' aria-pressed="'+b+'"':'')+'>'+label+'</button>';
const jumps3=()=>'<div class="pinstrip">'+active().pins.map(pin3).join('')+'</div>';
function frontForSheet(){
 const choices=Object.keys(frontMap).flatMap(k=>frontMap[k].map((e,i)=>k+(i+1))).filter(id=>frontItem(id).slice(2).some(t=>t.split(' ')[0]===current));
 return choices.find(id=>frontItem(id).slice(2).some(t=>t===current+' '+sel))||choices[0]||'';
}
function render3(){
 if(!in3||view!=='plan')return;
 if(!room&&!roomError){
    try{room=window.createGolfViewer(api3)}catch(err){roomError=true;console.error(err);warn3(true)}
 }
 if(model.part==='dash'&&!active().pins.some(id=>tacho.some(t=>t[1]===id)))model.part='loom';
 const {part,front,detail,xray,solo}=model,w=wires[sel],has=!!w,fr=part==='front',car=part==='car',back=part==='back',loom=part==='loom';
 for(const b of document.querySelectorAll('[data-part]'))b.setAttribute('aria-pressed',String(part===b.dataset.part));
 $('scaletitle').textContent=detail&&sel?'KONTAKT '+sel:modelLabels[part].toUpperCase();
 let opts='';
 if((loom||car)&&active().pins.length>1)opts+=act3('solo','Nur Auswahl',solo);
 if(back&&has)opts+=act3('detail',detail?'Gesamte ZE':'Pin vergrößern',detail);
 if(loom&&has)opts+=act3('focus','Pin vergrößern');
 if(car)opts+=act3('xray','Durchsicht',xray);
 if(fr||back)opts+=act3('flip',fr?'Rückseite':'Vorderseite');
 opts+=act3('flat','2D-Plan');
 $('modelActions').innerHTML=opts;
 if(fr){
   $('selected3').innerHTML=front?frontDetail(front):'<div><h3>Relais und Sicherungen</h3><small>Wähle eine Position am Modell oder in der Liste.</small></div>';
   $('route3').innerHTML='<div class="pinstrip">'+['R','S'].map(k=>frontMap[k].map(([label],i)=>'<button data-3front="'+k+(i+1)+'" title="'+esc(label)+'" aria-label="'+frontTitle(k+(i+1))+' '+esc(label)+'" aria-pressed="'+(front===k+(i+1))+'">'+k+(i+1)+'</button>').join('')).join('')+'</div>';
 }else{
   const ti=tacho.findIndex(v=>v[1]===sel);
   const name=has?'<h3>'+esc(w.name)+' '+flag(w.how)+'</h3><small>CE2 <b>'+sel+'</b>'+(w.old?' · bisher CE1 '+esc(w.old):'')+(ti>=0?' · Golf 1 T14/'+(ti+1):'')+(w.col==='var.'?' · Farbe offen':' · '+w.col.split('/').map(k=>codes[k][0]).join('/'))+'</small>':'<h3>Funktionsübersicht</h3><small>Die Pinbelegung ist für diesen Stromkreis noch offen.</small>';
   $('selected3').innerHTML='<div>'+name+'</div>'+jumps3();
   if(part==='dash'){
     $('route3').innerHTML='<div class="pinstrip">'+tacho.map(([name,id],i)=>'<button data-3pin="'+id+'" '+(id?'':'disabled')+' title="'+esc(name)+'" aria-label="T14/'+(i+1)+' '+esc(name)+'" aria-pressed="'+(id===sel)+'">T14/'+(i+1)+'</button>').join('')+'</div>';
   }else if(back&&has){
     const key=pos(sel);$('route3').innerHTML='<div class="pinstrip"><b class="small">Weitere Kontakte · '+key+'</b>'+boxPins(key).map(pin3).join('')+'</div>';
   }else{
     const ways=[];
     for(const t of active().tracks)for(const leg of t.legs){
       const chain=[...t.stem,...leg];
       if(sel&&!chain.some(n=>n.id===sel))continue;
       ways.push('<div class="path3">'+chain.map(n=>'<span>'+(n.id?pin3(n.id):n.k==='!'?'<em>'+esc(n.t)+' ?</em>':esc(n.t))+'</span>').join('')+'</div>');
     }
     $('route3').innerHTML=ways.join('');
   }
 }
 $('modelnote').textContent=part==='dash'?'Beispiel eines Golf-1-Instruments. Die T14-Kontakte unter den Anzeigen sind numerisch sortiert. Die Reihe zeigt keine Steckrichtung. 8 und 10 sind ausstattungsabhängig.':fr?'R = Relaisplatz, S = Sicherung. Bestückung schematisch. Aus den Farben lässt sich kein Sicherungswert ableiten.':back?'Die eingeprägten Kammernummern an der ZE sind maßgeblich. Die Kabelseite des Gegensteckers kann spiegelverkehrt erscheinen. Y ist als Gruppe dargestellt. Eine leere Kammer kann im Fahrzeug belegt sein.':car?'Schematische Lage im Golf 1. Die Linien zeigen Funktionsgruppen. Leitungsführung, Einbauorte und Längen am Fahrzeug bestimmen. Orange gestrichelt bedeutet Prüfbedarf.':'Schematische Leitungswege. Die Farben stammen aus Vergleichsplänen. Orange gestrichelte Enden zeigen Prüfbedarf. Die Markierung zeigt die Auswahl, keinen gemessenen Stromfluss.';
 if(room)room.update({...model,active:active(),sel});
 write3Hash();
}
function write3Hash(){
 const hash=in3?'#3d/'+current+'/'+model.part+'/'+(sel?sel.replace('/','-'):'')+(model.part==='front'&&model.front?'/'+model.front:''):'';
 if(location.hash===hash||!hash&&!location.hash.startsWith('#3d'))return;
 try{history.replaceState(null,'',location.pathname+location.search+hash)}catch{}
}
function wide3(on){
 $('room').classList.toggle('wide',on);document.body.classList.toggle('zoom3',on);
 let b=document.querySelector('[data-cam=full]');b.setAttribute('aria-pressed',String(on));b.title=on?'Vergrößerung schließen':'Ansicht vergrößern';b.setAttribute('aria-label',b.title);
}
function mode3(on,scroll=false){
 in3=on;
 if(!on)wide3(false);
 if(view!=='plan')setView('plan',scroll);
 else{sync3();render3();if(!on)renderDiagram()}
 write3Hash();
}
function sync3(){
 const live=in3&&view==='plan';
 $('plan').classList.toggle('show3',live);
 $('threeMode').setAttribute('aria-pressed',String(live));
 document.querySelector('nav [data-view="plan"]').setAttribute('aria-pressed',String(!in3&&view==='plan'));
 if(view!=='plan')wide3(false);
}
function open3Link(){
 if(!/^#3d(?:\/|$)/.test(location.hash)){if(in3)mode3(false);return}
 const [_,page,side,id,face]=location.hash.split('/');
 model.part=Object.hasOwn(modelLabels,side)?side:'loom';model.detail=false;model.solo=false;
 const pin=id?.replace('-','/')||'';
 if(model.part==='dash'&&!findSheet(page))choosePage('rpm','U1/6',false);
 else if(findSheet(page))choosePage(page,pin,false);
 model.front=face&&/^[SR]\d+$/.test(face)&&frontItem(face)?face:frontForSheet();
 mode3(true);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')wide3(false)});
window.addEventListener('hashchange',open3Link);
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.dim){mode3(d.dim==='3',true);return}
 if(d['3pin']){pick3(d['3pin']);return}
 if(d['3front']){pick3(d['3front'],'front');return}
 if(d.cam){
   if(d.cam==='full')wide3(!$('room').classList.contains('wide'));
   else if(d.cam==='home'&&model.detail){model.detail=false;render3()}
   else room?.action(d.cam);
   return;
 }
 if(d.part||d.act){
   if(d.act==='flat'){mode3(false);return}
   if(d.part){model.part=d.part;model.detail=false;
     if(model.part==='dash'){
       const f=tacho.find(t=>t[1]===sel&&sel)||tacho.find(t=>active().pins.includes(t[1]))||tacho[4];
       $('search').value='';choosePage(f[2],f[1],false);return;
     }
     if(model.part==='front')model.front=frontForSheet()}
   if(d.act==='solo'||d.act==='xray'||d.act==='detail')model[d.act]=!model[d.act];
   if(d.act==='focus'){model.part='back';model.detail=true}
   if(d.act==='flip'){model.detail=false;model.part=model.part==='front'?'back':'front';model.front=frontForSheet()}
   render3();return;
 }
});
