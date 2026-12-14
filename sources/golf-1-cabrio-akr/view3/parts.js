import {Kit,T,X,Z,V,PI,cyan,metal,brass,steel,ink,ivory,rubber,warning} from './kit.js';
const groups={};
function define(id,title,part,point,ids){
 groups[id]={id,title,part,point,ids:ids.split(' ')};
}
// Functional destinations, in model coordinates only. These are never cable lengths.
define('batt','Batterie','battery',[-5.58,2.4,1.71],'Y/3');
define('body','Karosserie','earth',[-3.13,1.89,2.45],'Z2');
define('key','Zündschloss','lock',[-1.42,2.83,1.53],'H1/2 H1/4 H1/3 H1/1');
define('start','Anlasser','motor',[-4.45,1.56,1.12],'F/1');
define('alternator','Generator','alternator',[-5.88,2.02,-.26],'F/3');
define('ecu','Simos · J361','ecu',[-3.65,2.69,-.87],'G1/3 G1/4 G1/12');
define('pump','Kraftstoffpumpe','pump',[4.44,1.19,.25],'M/1 M/2');
define('door','Türkontakt','sensor',[-1.58,1.82,2.83],'G2/7');
define('speed','Geber G22','sensor',[-4.6,1.56,1.83],'G1/11');
define('speedout','Tacho Spender','dials',[-2,3.07,1.66],'U1/11 U2/10');
define('oil','Öldruckschalter','sensor',[-4.95,2.51,.07],'G2/10 G2/11');
define('temperature','Geber G2','sensor',[-4.12,2.34,.69],'G2/3');
define('tank','Tankgeber','sensor',[4.67,1.97,-.66],'M/3 M/6');
define('ki','Tacho · Golf 1','dials',[-1.98,3.11,1.48],'U1/3 U1/5 U1/6 U1/10 U1/12 U1/14 U2/1 U2/6 U2/7 U2/9 U2/11 U2/12');
define('stalk','Lenkstock','stalk',[-1.19,2.96,1.93],'J/1 J/2 J/3 J/4 H2/6 H2/4');
define('switch','Lichtschalter','switch',[-1.99,2.96,2.56],'R/2 R/3 R/4 R/5 R/6 R/7 R/9 R/10');
define('left','Vorn links','headlight',[-7.95,2.12,2.34],'A1/1 A1/4 A1/6 A1/2');
define('right','Vorn rechts','headlight',[-7.95,2.12,-2.34],'A2/3 A2/2 A2/7 A2/4');
define('tailL','Hinten links','rear',[7.87,2.08,2.24],'K/3 K/1 K/10');
define('tailR','Hinten rechts','rear',[7.87,2.08,-2.24],'K/2 K/7');
define('plate','Kennzeichen','rear',[7.98,1.85,0],'K/5');
define('brake','Bremsschalter','sensor',[-1.94,1.5,1.21],'E/3 E/4');
define('stop','Bremslichter','rear',[7.87,2.22,2.05],'K/4');
define('reverse','Rückfahrlicht','rear',[7.87,2.08,-1.62],'K/8');
define('gear','Schalter F4','sensor',[-4.81,1.82,1.66],'F/6 F/7');
define('haz','Warnblinker','haz',[-1.78,2.88,.75],'H1/5 J/8 H2/8');
define('fog','Nebelschalter','switch',[-1.91,2.54,2.33],'P/6');
define('wiper','Wischerhebel','stalk',[-1.17,2.87,.95],'J/7 J/5 J/6 J/9 J/10 H1/8');
define('wiperM','Wischermotor','motor',[-3.01,2.68,.37],'S/1 S/2 S/3 S/4 S/5');
define('wash','Waschpumpe','pump',[-6.58,2.09,-2.09],'C/2');
define('horn','Signalhorn','horn',[-7.26,1.41,.84],'A1/7 A1/8');
define('wheel','Hupentaster','wheel',[-1.08,2.87,1.52],'H2/1');
define('heater','Gebläse','fan',[-2.25,2.25,-.47],'Q/2');
define('rearheat','Heizschalter','switch',[-1.8,2.8,.26],'P/2 P/3');
define('rearwin','Heckscheibe','window',[5.64,3.18,0],'K/12');
define('interior','Innenlicht','lamp',[-1.79,4.23,0],'L/7');
define('radio','Radio','radio',[-1.85,2.52,0],'Q/3');
define('fluid','Bremsflüssigkeit','sensor',[-3.52,2.32,1.75],'C/1');
define('hand','Handbremse','lever',[.96,1.9,.26],'L/6');
define('brakelight','Warnleuchte','lamp',[-1.75,2.9,1.05],'E/1');
define('supply','Klemme 15','earth',[-1.72,2.2,2.05],'E/2');
define('fan','Kühlerlüfter','fan',[-6.81,2.11,-.72],'');
define('thermo','Thermoschalter','sensor',[-6.95,2.05,-1.61],'');
export function destinations(state){
 let list=[];
 for(const id of state.active.pins){
    const g=Object.values(groups).find(g=>g.ids.includes(id));
    if(!g)throw Error('Ziel fehlt für '+id);
    let s=list.find(s=>s.id===g.id);
    if(!s){s={...g,pins:[]};list.push(s)}
    s.pins.push(id);
 }
 if(!list.length)list=[{...groups.fan,pins:[]},{...groups.thermo,pins:[]}];
 return list;
}
function item(q,k,selected){
 const body=0x323d46,silver=0xadbdc7,gold=0xfec358;
 const front=(p,r,d,c,s='base',n=32)=>q.cyl(p,r,d,c,X,s,n);
 const tag=(s,w=1.6,y=0,z=.51)=>q.label(s,[0,y,z],w,.312);
 const glow=selected?0xffe6a3:0x9caeb3;
 if(k==='headlight'){
   q.box([0,0,-.335],[1.75,1.67,.24],rubber,.106);
   for(const a of [-1,1])for(const b of [-1,1])front([.728*a,.684*b,-.193],.073,.064,metal,'metal',8);
   front([0,0,-.03],.858,.57,ink);front([0,0,.24],.816,.153,silver,'metal');
   q.tor([0,0,.36],.742,.068,metal,undefined,'metal');
   front([0,0,.34],.71,.12,glow,selected?'light':'metal');
   q.ball([0,0,.392],[.688,.688,.122],0xf3f7fa,'glass');
   for(let i=-6;i<=6;i++){
     let x=i*.101,h=Math.sqrt(.466-x*x);
     q.tube([[x,-h,.433],[x,0,.508-.14*x*x],[x,h,.433]],.014,selected?0xd4b876:steel);
   }
   for(let i=-2;i<=2;i++){let y=i*.21,w=Math.sqrt(.444-y*y);q.tube([[-w,y,.425],[0,y,.517],[w,y,.425]],.009,metal)}
   q.tor([0,0,.54],.128,.021,ivory);
 }else if(k==='stalk'||k==='lever'){
   if(k==='stalk'){
     q.cyl([-.48,0,0],.53,.61,body,X);q.cyl([-.48,0,.35],.45,.14,steel,X);
     front([-.48,0,.442],.31,.073,rubber);q.tor([-.48,0,.49],.333,.027,ivory);
     q.box([-.29,-.478,0],[.865,.297,.53],ink,.049);
   }
   const a=[0,0,.317];
   q.tube([[-.215,-.04,0],[.326,.024,.285],[.749,.222,.33]],.104,rubber);
   q.box([.988,.263,.315],[.957,.329,.401],body,.112,a);
   for(let i=0;i<4;i++)q.box([1.13+i*.074,.314+i*.024,.515],[.034,.23,.041],rubber,.015,a);
   q.label('◀ ▶',[.845,.225,.528],.425,.172,'#f3f5ef','',a);
 }else if(k==='dials'){
   q.box([0,0,-.112],[2.942,1.431,.901],rubber,.124);
   q.box([0,0,.321],[2.843,1.357,.107],0x52636c,.046);
   q.box([0,0,.36],[2.743,1.268,.091],0x111921,.035);
   for(let s of [-1,1]){
     let x=s*.743;
     front([x,0,.42],.569,.086,0x151b20);q.tor([x,0,.456],.559,.033,metal);
     for(let i=0;i<31;i++){
       let a=(-.78+i*.052)*PI;
       q.box([x+.456*Math.sin(a),.456*Math.cos(a),.483],[.022,i%3===0?.104:.059,.022],i>25&&s>0?0xf35235:ivory,0,[0,0,-a],'light');
     }
     q.tube([[x-.241,-.213,.519],[x,0,.519]],.028,0xef582c,'light');
     front([x,0,.532],.064,.024,ink);
     q.label(s<0?'km/h':'1/min',[x,-.214,.493],.358,.13);
   }
   for(let i=0;i<4;i++)front([0,i*.16-.375,.438],.036,.051,i===2?0x5be87a:0xdf3e29,'light',8);
 }else if(k==='battery'){
   q.box([0,-.05,0],[2.19,1.46,1.16],rubber,.09);q.box([0,.66,0],[2.267,.237,1.203],ink,.06);
   for(const s of [-1,1]){
     q.cyl([s*.771,.856,.162],.144,.19,s<0?0xc22316:steel);
     q.label(s<0?'+':'−',[s*.771,.476,.61],.29,.251,s<0?'#ff785f':'#fafafa');
   }
   tag('12 V',1.14,-.024,.598);
 }else if(k==='ecu'||k==='radio'){
   q.box([0,0,0],[2.35,1.38,.792],k==='ecu'?metal:ink,.102,undefined,'metal');
   if(k==='ecu'){
    for(let i=0;i<10;i++)q.box([-.97+i*.213,.079,.428],[.105,1.048,.119],steel,.026);
    q.box([.07,.043,.529],[1.71,.649,.05],ivory,.015);q.label('SIMOS',[.08,.063,.563],1.27,.334,'#102733');
    q.box([0,-.671,.14],[1.905,.294,.666],rubber,.034);
   }else{
    q.box([0,0,.416],[2.262,.791,.089],rubber,.035);
    q.label('FM   89.1',[.22,.067,.471],1.351,.296,'#75efda');
    front([-.792,0,.526],.167,.151,steel);
   }
 }else if(k==='switch'||k==='haz'||k==='lock'||k==='lamp'){
   q.box([0,0,-.115],[1.22,1.463,.923],rubber,.089);
   if(k==='lock'){
     front([0,0,.408],.531,.236,metal,'metal');front([0,0,.555],.406,.147,steel);
     q.box([0,0,.65],[.105,.451,.08],rubber,.023);
   }else{
     q.box([0,0,.483],[1.025,1.262,.346],k==='haz'?0xd73921:body,.079,[.142,0,0]);
     q.label(k==='haz'?'△':k==='lamp'?'(!)':'0   I',[0,.127,.705],.799,.466,k==='lamp'?'#ff5949':'#f1f3eb');
     q.box([0,-.318,.64],[.461,.074,.049],k==='haz'?ivory:0x72e3c2,.024);
   }
 }else if(k==='rear'||k==='window'){
   q.box([0,0,0],[2.354,1.057,.592],rubber,.072);
   if(k==='rear'){
    for(let i=0;i<3;i++)q.box([-.731+i*.731,0,.354],[.694,.905,.18],[0xf69030,selected?0xff4226:0xb51917,0xe8e5ce][i],.047);
    for(let i=0;i<8;i++)q.box([0,-.351+i*.103,.45],[2.109,.009,.012],0x83362c);
   }else for(let i=0;i<7;i++)q.box([0,-.344+i*.112,.309],[2.068,.022,.03],gold);
 }else if(k==='fan'||k==='wheel'||k==='horn'){
   const wheel=k==='wheel';
   if(!wheel)front([0,0,-.25],.825,.321,ink);
   q.tor([0,0,.063],.832,wheel?.104:.054,rubber);
   if(k==='horn'){q.tor([0,0,.044],.558,.039,steel);front([0,0,.052],.442,.159,rubber)}
   else for(let j=0;j<(wheel?3:7);j++){
     q.at([0,0,0],[0,0,2*PI*j/(wheel?3:7)+PI],()=>q.box([.04,.448,.061],[wheel?.16:.285,.761,.092],wheel?ink:steel,.033,[0,0,wheel?0:.45]));
   }
   front([0,0,.13],.259,.245,body);front([0,0,.269],.125,.065,steel,'metal',8);
 }else if(k==='earth'){
   q.tor([0,.088,.255],.479,.178,metal,undefined,'metal');
   q.box([0,-.532,.241],[.575,.647,.197],metal,.04);
   front([0,.09,.282],.277,.5,steel,'metal',6);
 }else if(k==='motor'||k==='alternator'){
   front([0,0,-.021],.701,.919,steel,'metal');
   for(let a=0;a<12;a++)q.at([0,0,0],[0,0,PI*a/6],()=>q.box([0,.55,.49],[.09,.176,.143],ink,.03));
   front([0,0,.504],.312,.224,ink);front([0,0,.691],.101,.259,metal,'metal');
   q.box([.73,-.193,.04],[.574,.832,.749],body,.134);
 }else{
   q.cyl([0,0,0],k==='pump'?.408:.293,1.241,metal,undefined,'metal');
   q.cyl([0,.58,0],.449,.392,ink);q.cyl([0,.87,0],.217,.215,steel);
   q.cyl([0,-.644,0],.411,.232,brass,undefined,'metal',6);
   q.cyl([0,-.844,0],.221,.275,steel,undefined,'metal');
   for(let i=0;i<4;i++)q.cyl([0,-.74-i*.065,0],.238,.031,metal);
 }
}
export function harness(q,loc,api,state){
 const destinationsNow=destinations(state),groups=destinationsNow.sort((a,b)=>{
  const center=g=>g.pins.length?g.pins.reduce((sum,k)=>sum+loc[k].x,0)/g.pins.length:0;
  return center(a)-center(b);
 });
 const tags=[];
 const n=groups.length,half=Math.ceil(n/2);
 const column=state.narrow;
 groups.forEach((g,i)=>{
    const l=i<half,s=l?-1:1,idx=l?i:i-half,c=l?half:n-half;
    let x=s*9.467,y=c===1?.421:c===3?4.15-idx*3.72:2.646-idx*4.716;
    if(column){x=c===1?0:(idx-(c-1)/2)*(c===3?4.9:7.19);y=l?6.438:-5.852}
    const p=[x,y,.984],belongs=g.pins.includes(state.sel);
    q.at(p,[.045,s*-.17,0],()=>item(q,g.part,belongs));
    const showId=belongs?state.sel:g.pins[0];
    const end=V(p);
    if(showId)q.hit(showId,p,[2.73,1.811,1.374],'part',g.title);
    tags.push({p:V([x,y-1.534,1.132]),title:(g.id==='ki'&&api.tachoId(showId)?'Tacho · '+api.tachoId(showId):g.title),id:showId,ids:g.pins,active:belongs});
    if(!showId){q.tube([p,[x*.87,y*.85,2.1],[x*.69,y*.7,2.13]],.063,warning,'light',true,null,true)}
    g.pins.forEach((id,j)=>{
      const r=api.wires[id],sel=id===state.sel,diff=j-(g.pins.length-1)/2;
      if(state.solo&&!sel)return;
      const pos=loc[id].clone(),u=column?0:s,v=column?-s:0;
      const bend=end.clone().add(V([-u*1.909+(column?diff*.37:0),-v*1.67+(!column?diff*.342:0),.67]));
      const f=pos.clone().add(V([0,0,.671])),p2=f.clone().lerp(bend,.422);
      p2.z=2.86+j*.114;p2.y+=column?0:(pos.y>0?.54:-.54)+diff*.353;p2.x+=column?diff*.286:0;
      const mid=bend.clone().lerp(end,.534);mid.z+=.198;
      const route=[pos,f,p2,bend];
      const pre=bend.clone().lerp(p2,.23),post=bend.clone().lerp(mid,.32);
      const radiusOfBend=Math.min(.57,pre.distanceTo(bend),post.distanceTo(bend));
      if(radiusOfBend>.01){
        pre.sub(bend).normalize().multiplyScalar(radiusOfBend).add(bend);
        post.sub(bend).normalize().multiplyScalar(radiusOfBend).add(bend);
        const round=pre.clone().lerp(post,.5).lerp(bend,.48);
        route.splice(3,1,pre,round,post);
      }
      let [c1,c2]=r.col.split('/').map(k=>api.codes[k]?.[1]);
      if(c1==='#202c34')c1='#4d525c';
      const radius=sel?.089:.061;
      q.tube(route,radius,c1||'#98abb7','base',true,c2);
      const open=r.how==='prüfen'||!c1||api.openPin(id);
      if(open)q.tube([route.at(-1),mid,end],radius,warning,'light',true,null,true);
      else q.tube([route.at(-1),mid,end],radius,c1,'base',true,c2);
      q.cyl([pos.x,pos.y,pos.z+.196],.119,.354,ink,X,'base',12);
      q.tor([pos.x,pos.y,pos.z+.384],.114,.024,sel?cyan:metal,undefined,'light');
      q.tor([pos.x,pos.y,pos.z+.1],.141,.036,sel?cyan:ivory,undefined,'light');
      if(sel)q.tor([pos.x,pos.y,pos.z+.419],.223,.022,cyan,undefined,'light');
      if(open)q.ball(route.at(-1).toArray(),[.129,.129,.129],warning,'light');
      q.hit(id,[pos.x,pos.y,pos.z+.335],[.307,.297,.529],'pin',r.name);
      const cv=new T.CatmullRomCurve3(route,false,'catmullrom',.43);
      for(let t=1;t<=18;t++)q.hit(id,cv.getPointAt(t/18).toArray(),[.27,.27,.27],'wire',r.name);
    });
 });
 return tags;
}
