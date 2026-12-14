const $=s=>document.getElementById(s);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const no=n=>('0'+n).slice(-2);
const groups=[...new Set(sheets.map(s=>s.group))];
const codes={
 ro:['Rot','#bc322c'],sw:['Schwarz','#202c34'],ws:['Weiß','#fff'],gn:['Grün','#419056'],ge:['Gelb','#f4c51d'],gr:['Grau','#a2adb1'],br:['Braun','#885034'],bl:['Blau','#2772b4'],li:['Lila','#8e5c9b']
};
function swatch(c){
 if(c==='var.')return '<div class="wirechip">Farbe variantenabhängig</div>';
 const [a,b,d]=c.split('/').map(k=>codes[k][1]);
 const bg=d?`linear-gradient(180deg,${a} 36%,${b} 36% 66%,${d} 66%)`:b?`linear-gradient(180deg,${a} 62%,${b} 62%)`:a;
 return `<span class="wirechip"><i class="sample" style="background:${bg}"></i><span>${c.split('/').map(k=>codes[k][0]).join('/')}</span></span>`;
}
const boxes={
 A1:[8,2,'Front links','gelb'],A2:[8,2,'Front rechts','gelb'],B:[6,2,'Scheinwerferwaschanlage','grün'],C:[8,2,'Front, weitere Verbraucher','grün'],
 D:[12,2,'Zusatzausstattung','grün'],E:[5,1,'Schalttafel','grün'],F:[9,2,'Motorraum','weiß'],G1:[12,2,'Motorleitungssatz','weiß'],G2:[12,2,'Motor und Geber','weiß'],
 H1:[10,2,'Zündschloss und Lenkstock','rot'],H2:[8,2,'Lenkstock','rot'],J:[10,2,'Lenkstock','rot'],
 K:[12,2,'Heckleuchten','schwarz'],L:[7,2,'Innenraum und Heck','schwarz'],M:[6,2,'Tank und Pumpe','schwarz'],N:[6,1,'Zusatzfunktionen','grün'],
 P:[9,2,'Heckscheibe und Nebellicht','blau'],Q:[6,1,'Schalttafel','blau'],R:[10,2,'Lichtschalter','blau'],S:[5,1,'Wischermotor','weiß'],
 T:[2,1,'Zusatzfunktionen','grün'],U1:[14,2,'Kombiinstrument','blau'],U2:[14,2,'Kombiinstrument','blau'],V:[4,2,'MFA','grün'],W:[6,2,'Zusatzfunktionen','grün'],X:[8,2,'Warnleuchten','grün'],
 Y:[4,4,'Einzelkontakte 30',''],Z2:[1,1,'Massekontakt 31','']
};
const pos=id=>id.split('/')[0];
const boxPins=plug=>Object.keys(wires).filter(id=>pos(id)===plug).sort((a,b)=>a.localeCompare(b,'de',{numeric:true}));
let current='low',sel='A1/1',view='plan',plug='A1';
const active=()=>findSheet(current);
const stateKey='g1-155-akr-ce2-kontakte-v1';
let checked=new Set(),persist=true;
try{checked=new Set(JSON.parse(localStorage.getItem(stateKey)||'[]').filter(id=>wires[id]))}catch{persist=false}
function save(){
 try{localStorage.setItem(stateKey,JSON.stringify([...checked]))}catch{persist=false}
 $('save').textContent=persist?'Häkchen bleiben in diesem Browser. CSV sichert alle Zeilen.':'Häkchen nur in dieser Sitzung. CSV zum Sichern nutzen.';
}
function flag(how){
 const label=how==='prüfen'?'Prüfpunkt':how;
 return `<span class="status ${how==='prüfen'?'check':how==='Spender'?'original':''}">${label}</span>`;
}
function socket(k,id='',mini=false){
 const [n,cols,name,color]=boxes[k],rows=Math.ceil(n/cols),unit=mini?8:24,xgap=mini?4:8,ygap=mini?5:10;
 const w=xgap*2+cols*unit,h=ygap*2+rows*unit;
 const fill=({gelb:'#f5d875',weiß:'#fafbfe',blau:'#b7d9ed',grün:'#bedebd',rot:'#f0b5b0',schwarz:'#a7bcc3'})[color]||'#e3eaed';
 let str=`<svg role="img" aria-label="Steckplatz ${k} an der Rückseite der CE2${id?', '+id+' markiert':''}" viewBox="0 0 ${w} ${h}" width="${mini?(cols===1?20:32):Math.max(52,w+4)}"><path d="M1 4H${w*.31}V1H${w*.69}V4H${w-1}V${h-1}H1Z" stroke="#516876" stroke-width="1" fill="${fill}"/>`;
 for(let i=0;i<n;i++){
   const j=k==='Y'?n-i:i+1,x=xgap+(i%cols+.5)*unit,y=ygap+(Math.floor(i/cols)+.5)*unit;
   const hit=id===k+'/'+j||k==='Z2'&&id===k;
   if(mini){
    str+=`<rect x="${x-1.6}" y="${y-2.6}" width="3.2" height="5.2" rx=".45" fill="#435764"/>`;
   }else{
    str+=`<rect x="${x-10}" y="${y-10}" width="20" height="20" rx="3" fill="${hit?'#004f61':'#ffffff'}" stroke="${hit?'#004f61':'#8095a0'}"/><text x="${x}" y="${y+4.4}" text-anchor="middle" fill="${hit?'#fff':'#203d49'}" font-size="12" font-family="var(--mono)" font-weight="600">${k==='Z2'?'−':j}</text>`;
   }
 }
 return str+'</svg>';
}
const seq=(s,trigger)=>s.split(' ').map(k=>`<button class="pill" data-${trigger}="${k}">${k}</button>`).join('');
function inspector(id,where){
 if(!id)return '<div class="label">Funktionsübersicht</div><h3>Kein Pin zugewiesen</h3><div class="detail">Die vorliegenden Unterlagen belegen die Funktion. Die konkrete Kontaktbelegung bleibt bis zum Abgleich mit dem AKR-Kabelbaum offen.</div>';
 const r=wires[id],k=pos(id),[n,cols,name,color]=boxes[k];
 const label=r.old?esc(r.old):'offen';
 const near=forPin(id).filter(s=>s.key!==current||where!=='plan');
 const ti=tacho.findIndex(row=>row[1]===id);
 return `<div class="leadtitle"><div class="label">Kontakt ${id}</div>${flag(r.how)}</div>
 <h3>${esc(r.name)}</h3>
 <div class="pinpair"><div><small>Golf 1 · CE1</small><b>${r.old?label:'<span style="font-size:15px">ohne Angabe</span>'}</b></div><div><small>Cabrio · CE2</small><b>${id}</b></div></div>
 ${ti>=0?`<div class="meter"><span>Golf-1-Instrument</span><strong class="mono">T14/${ti+1}</strong></div>`:''}
 ${swatch(r.col)}
 <p class="detail">${esc(r.tip)}</p>
 <div class="sock">${k==='Y'?'':socket(k,id)}<div><b>${k==='Y'||k==='Z2'?k:'Stecker '+k}</b>${color?' · '+color:''}<small>${name}${color?' · '+n+'-fach':''}</small><small>ZE-Rückseite, schematisch</small>
 ${where==='plan'?`<button class="link" data-socket="${id}">Steckplatz ansehen →</button>`:''}</div></div>
 ${near.length?'<div style="margin-top:11px" class="pillrow">'+near.map(p=>`<button class="link" data-jump="${p.key}" data-pin="${id}">${p.title} →</button>`).join('')+'</div>':''}`;
}
const statusText='Werte am Fahrzeug prüfen';
const displayName=(n)=>n.k==='@'?n.t+' · '+wires[n.id].name:n.t;
function picture(section,width){
 const {caption,stem,legs}=section;
 const W=Math.max(266,Math.floor(width)),units=legs.length;
 const step=W<390?58:60,top=31;
 const maxLen=Math.max(...legs.map(l=>l.length)),fork=stem.length&&units>1?20:0;
 const baseY=top+stem.length*step+fork;
 const h=baseY+(maxLen-1)*step+37;
 const sig=leg=>leg.some(n=>n.id===sel),contains=sig(stem)||legs.some(sig);
 const line='#5a7280',hi='#00728a',warn='#9c5407',ink='#193742',soft='#536c78',paper='#fbfdfd';
 let out=[],nodes=[];
 const xy=(i,n)=>Math.round((i+.5)*W/n-Math.min(74,W/n*.5-(W<420?19:31)));
 const mid=xy(0,1),first=xy(0,units),last=xy(units-1,units);
 function path(d,on,gap=false){out.push(`<path d="${d}" fill="none" stroke="${gap?warn:on?hi:line}" stroke-width="${on?2.45:1.75}" stroke-linecap="round" stroke-linejoin="round" ${gap?'stroke-dasharray="4.5 5"':''}/>`)}
 const textItem=(x,y,t,size,fill,weight=500,extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" ${extra}>${esc(t)}</text>`;
 function draw(n,x,y,on,space){
  const k=n.k,hit=n.id===sel&&k==='@',isPin=k==='@',isGap=k==='!',c=isGap?warn:on?hi:line,tx=x+(W<400?18:22);
  const a=space-(tx-x)-6;
  let icon='',label='';
  const ellipse=(r,fill=paper)=>`<circle r="${r}" fill="${fill}"/>`;
  const trace=d=>`<path fill="none" d="${d}"/>`;
  const dot=(cy)=>`<circle cy="${cy}" r="2.6" fill="${paper}"/>`;
  switch(k){
   case '+':icon=ellipse(10)+trace('M-5 0H5 M0 -5V5');break;
   case '_':icon='<rect x="-3" y="-4" width="6" height="10" stroke="none" fill="'+paper+'"/>'+trace('M0 -12V-3M-11 -3H11 M-7 1H7 M-3 5H3');break;
   case '~':icon='<rect x="-5.5" y="-13" width="11" height="26" fill="'+paper+'"/>'+trace('M0 -13V13');break;
   case '>':icon='<rect x="-2.5" y="-10" width="5" height="20" stroke="none" fill="'+paper+'"/>'+dot(-10)+dot(10)+trace('M0 7.4 L9 -8');break;
   case 'o':icon=ellipse(11)+trace('M-7.5 -7.5L7.5 7.5 M-7.5 7.5L7.5 -7.5');break;
   case '=':icon='<rect x="-8" y="-11" width="16" height="22" fill="'+paper+'"/>'+trace('M-8 11L8 -11');break;
   case '^':icon='<rect x="-10" y="-9" width="20" height="18" rx="2" fill="'+paper+'"/>'+trace('M-5 -3H5 M-5 2H5 M-13 -4H-10 M-13 4H-10 M13 4H10 M13 -4H10');break;
   case '*':icon=ellipse(11)+textItem(0,4,'M',12,c,600,'stroke="none" text-anchor="middle"');break;
   case '%':icon='<rect x="-5" y="-12" width="10" height="24" fill="'+paper+'"/>'+trace('M-10 9L10 -9 M4 -9H10V-3');break;
   case '!':icon=ellipse(10,'#fff2d6')+textItem(0,4.4,'?',14,warn,700,'stroke="none" text-anchor="middle"');break;
   case ':':icon=ellipse(5);break;
   case '@':{
     const code=n.t,old=wires[code].old;
     icon=ellipse(6,hit?hi:paper)+(hit?'<circle r="2.4" fill="white" stroke="none"/>':'');
     const ww=Math.min(a+4,Math.max(63,code.length*10+19));
     label=`<rect class="pin" x="${tx-3}" y="${y-(old?21:14)}" width="${ww}" height="27" rx="5" stroke="${hit?hi:'#779ba7'}" fill="${hit?hi:'#edf7f8'}"/>`+
     textItem(tx-3+ww/2,y+(old?-2.5:5),code,15,hit?'white':'#054e5f',650,'text-anchor="middle" font-family="var(--mono)"');
     if(old)label+=textItem(tx-2,y+21,'CE1 '+old,12,soft,500,'font-family="var(--mono)"');
    }break;
  }
  if(!isPin){
    const lsize=W<425?13:14,ssize=W<425?11.8:12.4;
    const fit=(t,z)=>Math.max(11.1,Math.min(z,a/(Math.max(1,t.length)*.54)));
    const paint=(txt,dy,z,fc,bold)=>{
      let fs=fit(txt,z);const measure=document.createElement('canvas').getContext('2d');measure.font=bold+' '+fs+'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      let tw=measure.measureText(txt).width;
      const fl=tw>a?' textLength="'+Math.max(30,a)+'" lengthAdjust="spacingAndGlyphs"':'';
      return textItem(tx,y+dy,txt,fs,fc,bold,fl);
    };
    label=paint(n.t,n.sub?-2:5,lsize,isGap?warn:ink,600);
    if(n.sub)label+=paint(n.sub,15,ssize,isGap?warn:soft,450);
  }
  nodes.push(`<g ${isPin?`role="button" class="tap" tabindex="0" aria-label="${esc(displayName(n))}" aria-pressed="${!!hit}" data-node="${n.id}"`:''}>
  ${isPin?`<title>${esc(displayName(n))}</title><rect x="${x-14}" y="${y-25}" width="${Math.min(180,space+12)}" height="52" fill="transparent"/>`:''}
  <g transform="translate(${x} ${y})" stroke="${c}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icon}</g>${label}</g>`);
 }
 function chain(list,x,start,on,space){
  for(let i=0;i<list.length;i++){
    const n=list[i],y=start+i*step;
    if(i>0)path(`M${x} ${y-step}V${y}`,on,n.k==='!'||list[i-1].k==='!');
    draw(n,x,y,on,space);
  }
 }
 if(stem.length){
  chain(stem,mid,top,contains,W-mid);
  const branch=baseY-38;
  if(units>1){
   path(`M${mid} ${baseY-step-fork}V${branch}`,contains);
   legs.forEach((leg,i)=>path(`M${mid} ${branch}H${xy(i,units)}V${baseY}`,sig(stem)||sig(leg),leg[0].k==='!'));
   out.push(`<circle cx="${mid}" cy="${branch}" r="3.3" fill="${contains?hi:line}"/>`);
  }else path(`M${mid} ${baseY-step}V${baseY}`,contains);
 }
 legs.forEach((leg,i)=>{let x=xy(i,units);chain(leg,x,baseY,sig(stem)||sig(leg),W/units*(i+1)-x)});
 return `<svg class="graphic" viewBox="0 0 ${W} ${h}" role="group" aria-label="${esc(caption)}"><desc>${esc([stem,...legs].map(l=>l.map(displayName).join(' → ')).join('. '))}</desc>${out.join('')}${nodes.join('')}</svg>`;
}
function renderDiagram(){
 const host=$('diagram');if(view!=='plan')return;
 const width=host.clientWidth||(in3?707:0);if(!width)return;
 host.innerHTML=active().tracks.map((s,i)=>`<div class="ds"><div class="svtitle">${active().tracks.length>1?'<i>'+String.fromCharCode(65+i)+'</i>':''}${esc(s.caption)}</div>${picture(s,width)}</div>`).join('');
}
function norm(s){return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ß','ss').replace(/[\s.:-]/g,'')}
function match(id,q){
 const r=wires[id];
 if(!q)return true;
 const check=q.match(/^(ce1|ce2)?([a-z][12]?|t14)\/0*(\d+)$/);
 if(check){
  const pin=check[2].toUpperCase()+'/'+Number(check[3]);
  if(check[2]==='t14')return tacho[Number(check[3])-1]?.[1]===id;
  return check[1]==='ce1'?r.old===pin:check[1]==='ce2'?id===pin:r.old===pin||id===pin;
 }
 return norm([r.id,r.old,r.name,r.col,r.tip].join(' ')).includes(q);
}
function matching(s,q){
 return !q||norm(s.title+' '+s.group).includes(q)||s.pins.some(id=>match(id,q))||s.tracks.some(t=>[...t.stem,...t.legs.flat()].some(n=>n.k!=='@'&&norm(n.t).includes(q)));
}
function menu(){
 const q=norm($('search').value);
 const visible=sheets.filter(s=>matching(s,q));
 $('menulist').innerHTML=groups.map(g=>{
  const items=visible.filter(s=>s.group===g);if(!items.length)return '';
  return '<div class="label sidegroup">'+g+'</div>'+items.map(p=>`<button class="item" data-jump="${p.key}" data-pin="${q?p.pins.find(i=>match(i,q))||'':''}" aria-pressed="${current===p.key}"><span>${no(sheets.indexOf(p)+1)}</span>${esc(p.title)}</button>`).join('');
 }).join('')||'<div class="none">Kein passender Stromkreis. Suche nach A1/1, T14/5 oder einem Bauteil.</div>';
}
const col=(t,html)=>`<td><span class="label">${t}</span>${html}</td>`;
function table(ids,mode='plan'){
 if(!ids.length)return '<p class="none">Für diese Auswahl sind keine Einzelkontakte hinterlegt.</p>';
 const list=mode==='list', ck=list?'Eigene Prüfung':'';
 return `<table class="tbl"><thead><tr><th>Leitung</th><th>CE1 · bisher</th><th>CE2 · Spender</th><th>Einordnung</th>${list?'<th>'+ck+'</th>':''}</tr></thead><tbody>`+ids.map(id=>{
 const r=wires[id],ti=tacho.findIndex(row=>row[1]===id);
 return `<tr class="${sel===id&&!list?'now':''}"><td>${esc(r.name)}${ti!==-1?' <span class="tdsmall mono">T14/'+(ti+1)+'</span>':''}${list?'<div class="tdsmall">'+r.col+' · '+forPin(id).map(s=>s.title).join(', ')+'</div>':''}</td>${col('CE1 · bisher','<code>'+(r.old||'k. A.')+'</code>')}${col('CE2 · Spender',`<button class="go" data-choose="${id}" aria-label="${id} · ${esc(r.name)} anzeigen">${id}</button>`)}${col('Einordnung',flag(r.how))}
 ${list?col(ck,`<label><input type="checkbox" data-mark="${id}" ${checked.has(id)?'checked':''} aria-label="${id} geprüft">geprüft</label>`):''}</tr>`;
 }).join('')+'</tbody></table>';
}
function setView(v,scroll=true){
 view=v;
 for(const id of ['plan','plugs','list','notes'])$(id).hidden=v!==id;
 for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===v));
 sync3();if(v==='plan')drawPage();
 if(v==='plugs')showPlugs();
 if(v==='list')renderRows();
 if(v==='notes')notes();
 if(scroll)window.scrollTo(0,0);
}
function choosePage(key,id='',scroll=true){
 const newSheet=current!==key;current=key;
 sel=active().pins.includes(id)?id:active().pins.find(k=>wires[k].how==='Vergleich')||active().pins[0]||'';
 if(current==='low'&&!id)sel='A1/1';
 if(in3&&newSheet){model.detail=false;if(model.part==='front'&&(!model.front||!frontItem(model.front).slice(2).some(x=>x.split(' ')[0]===key)))model.front=frontForSheet()}
 setView('plan',scroll);
 if(!scroll&&window.scrollY>150)$('plan').scrollIntoView({block:'start'});
 const it=document.querySelector('.aside [aria-pressed=true]'),bar=document.querySelector('.aside');
 if(it&&bar.clientHeight&& (it.offsetTop<bar.scrollTop+40||it.offsetTop>bar.scrollTop+bar.clientHeight-45))bar.scrollTop=it.offsetTop-bar.clientHeight/2;
}
function showPin(id,scroll){
 sel=id;renderDiagram();
 $('inspector').innerHTML=inspector(id,'plan');
 $('pinlist').hidden=!active().pins.length;
 $('pinlist').innerHTML=`<div class="subheader spaced"><h3>Anschlüsse im Schaltbild</h3><small>CE1 und CE2 im Vergleich</small></div>`+table(active().pins);
 render3();if(!in3&&scroll&&($('inspector').getBoundingClientRect().bottom>innerHeight+40||$('inspector').getBoundingClientRect().top<0))$('inspector').scrollIntoView({block:'nearest'});
}
function drawPage(){
 const s=active();
 $('pagetitle').textContent=s.title;
 $('pagenum').innerHTML=`<strong>Blatt ${no(sheets.indexOf(s)+1)}/${sheets.length}</strong> · CE2-Referenz`;
 $('mobile').value=s.key;
 $('summary').innerHTML=`<h3>${s.flag?'Am Fahrzeug klären':'Zum Umbau'}</h3><p>${esc(s.info)}</p><div class="refs"><strong>VW-Pläne zum Abgleich</strong>${esc(s.ref)}<br><button data-view="notes" class="link" style="margin-top:7px">Belege und Grenzen →</button></div>`;
 showPin(sel,false);menu();
}
function renderRows(){
 const q=norm($('filter').value),kind=$('kind').value;
 const ids=Object.keys(wires).sort((a,b)=>a.localeCompare(b,'de',{numeric:true})).filter(id=>(!kind||kind===wires[id].how||(kind==='open'&&!checked.has(id)))&&match(id,q));
 $('rows').innerHTML=table(ids,'list');
 $('count').innerHTML=`<small>${ids.length} von ${Object.keys(wires).length} Kontakten · ${checked.size} abgehakt</small>`;
 $('save').textContent=persist?'Häkchen bleiben in diesem Browser. CSV sichert alle Zeilen.':'Häkchen nur in dieser Sitzung. CSV zum Sichern nutzen.';
}
function exportCsv(){
 let data=[['Golf 1 Typ 155 RE / 1E AKR','CE1 bisher','CE2 Vergleich','KI Golf 1','Farbe (Richtwert)','Einordnung','Schaltbild','Hinweis zur Prüfung, ungeprüfter Arbeitsentwurf','Selbst geprüft']];
 for(const r of Object.values(wires)){
  const n=tacho.findIndex(row=>row[1]===r.id);
  data.push([r.name,r.old||'ohne Angabe',r.id,n<0?'':'T14/'+(n+1),r.col,r.how,forPin(r.id).map(p=>p.title).join(', '),r.tip,checked.has(r.id)?'ja':'offen']);
 }
 const body=data.map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(';')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+body],{type:'text/csv;charset=utf-8'}));a.download='Golf-1-AKR-Leitungen.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
