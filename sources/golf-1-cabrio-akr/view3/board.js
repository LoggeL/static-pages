import {Kit,T,X,PI,cyan,metal,brass,steel,ink,ivory,rubber,warning} from './kit.js';
const plastic={rot:0xcd4439,gelb:0xf3bd36,grün:0x48a46a,weiß:0xe6e1d1,schwarz:0x364553,blau:0x348acf};
const cx=i=>(i-6.5)*.892;
export const twoRows=[['A1','A2','B','C','D','E','F','G1','G2','H1','H2','J'],['K','L','M','N','P','Q','R','S','T','U1','U2','V','W','X']];
export function board(api){
 const q=new Kit(),f=new Kit();
 // Main relay carrier. Local +Z points towards the harness side.
 q.box([0,0,-.485],[13.2,6.17,1.33],ink,.13);
 q.box([0,0,-.61],[13.28,6.22,.13],rubber,.06);
 q.box([0,0,.17],[13.04,6.02,.08],0x101a24,.04);
 for(const sign of [-1,1]){
  q.box([sign*6.43,0,.24],[.14,6.03,.22],steel,.035);
  q.box([0,sign*2.96,.21],[12.9,.13,.24],0x455b67,.035);
  q.box([sign*6.64,.35,-.4],[.44,1.44,.95],ink,.09);
  q.box([sign*6.72,.35,.08],[.17,.82,.08],rubber);
  q.box([sign*6.69,.35,.14],[.09,.61,.09],metal);
  for(const yy of [-2.77,2.77]){
    q.cyl([sign*6.36,yy,.335],.115,.10,rubber,X,'base',12);
    q.cyl([sign*6.36,yy,.39],.071,.035,steel,X,'metal',8);
    q.box([sign*6.36,yy,.415],[.085,.024,.01],rubber);
  }
  for(let i=0;i<10;i++)q.box([sign*6.58,-2.67+i*.19,-.55],[.17,.059,.88],rubber);
 }
 q.box([0,.08,.28],[12.64,.125,.18],0x384d5a,.028);
 for(let row=0;row<2;row++)twoRows[row].forEach((key,i)=>{
   const [count,cols,desc,col]=api.boxes[key],numRows=Math.ceil(count/cols);
   const s=row?-1:1, x=cx(i),y=.07+s*(.325+(numRows-1)*.31/2),w=cols===1?.52:.813,h=.31*numRows+.105;
   const c=plastic[col], top=y+h*.5,bot=y-h*.5;
   q.box([x,y,.285],[w+.036,h+.038,.15],0x0b141b,.021);
   q.box([x,y,.419],[w,h,.31],c,.048);
   q.box([x,y,.571],[w-.072,h-.074,.025],rubber,.01);
   q.box([x,y,.59],[w-.099,h-.106,.03],c);
   q.box([x,y+s*h*.5,.436],[.26,.105,.29],c,.018);
   q.box([x,y+s*(h*.5+.026),.595],[.165,.084,.025],0x162332);
   q.where[key]=q.pt([x,y,.65]);
   q.label(key,[x,row?-2.68:2.706,.375],.63,.285,api.boxPins(key).length?'#e4f0f3':'#8796a2');
   if(numRows<=5&&key!=='L'&&key!=='M'&&key!=='V'&&key!=='W'&&key!=='X'){
    q.box([x,row?-2.245:2.35,.221],[w*.73,.065,.044],0x31424c);
   }
   for(let j=0;j<count;j++){
     const px=x+(j%cols-(cols-1)/2)*.35,py=top-.205-Math.floor(j/cols)*.31,id=key+'/'+(j+1);
     q.box([px,py,.607],[.233,.253,.023],0x19262c);
     q.box([px,py,.624],[.168,.212,.023],0x050a0e);
     if(api.wires[id]){
       q.box([px,py,.676],[.048,.151,.184],brass,.012,undefined,'metal');
       q.box([px,py,.767],[.045,.136,.021],0xffdea1);
       q.hit(id,[px,py,.692],[.318,.291,.23],'pin',api.wires[id].name);
     }
     q.label(String(j+1),[px+(j%cols?1:-1)*.154,py,.648],.073,.115,col==='schwarz'||col==='blau'||col==='rot'?'#ffffff':'#091720');
   }
 });
 // Supply contacts grouped separately. No inferred Y socket orientation.
 for(let i=0;i<3;i++){
   const x=cx(13),y=2.14-i*.738;
   q.box([x,y,.39],[.78,.665,.31],0x324653,.045);
   q.box([x,y,.55],[.17,.386,.034],rubber);
   q.box([x,y,.65],[.057,.325,.235],brass,0,undefined,'metal');
   q.label(['Z1','30B','30'][i],[cx(12),y,.37],.62,.26);
 }
 for(let i=0;i<4;i++){
   q.box([cx(11)+i*.633,-1.98,.411],[.606,.437,.24],0x324653,.027);
   q.box([cx(11)+i*.633,-1.98,.564],[.41,.096,.073],rubber);
   q.box([cx(11)+i*.633,-1.98,.641],[.325,.047,.146],brass,0,undefined,'metal');
 }
 q.label('Y · 30',[cx(12),-2.37,.354],1.29,.21);
 q.hit('Y/3',[cx(12),-1.98,.64],[2.5,.4,.18],'pin','Y · Klemme 30, Kammer am Gehäuse prüfen');
 q.box([cx(1.48),-1.982,.43],[.93,.482,.23],0x384a57,.035);
 q.box([cx(1.48),-1.982,.57],[.634,.132,.096],rubber);
 q.box([cx(1.48),-1.982,.633],[.466,.067,.19],metal,0,undefined,'metal');
 q.label('Z2',[cx(1.48),-2.34,.354],.55,.235);
 q.hit('Z2',[cx(1.48),-1.982,.657],[.925,.461,.204],'pin','Masse der ZE');
 // Front, viewed from the opposite side. All numbers are socket positions.
 f.at([0,0,-1.154],[0,PI,0],()=>{
   for(const s of [-1,1]) {
     f.box([s*6.4,0,.082],[.14,5.94,.18],0x506573,.035);
     f.box([0,s*2.942,.08],[12.92,.1,.18],0x506573,.03);
   }
   f.box([0,.53,.06],[12.49,4.52,.118],0x0c161d,.024);
   f.box([0,-2.307,.09],[12.62,1.019,.18],0x0e171e,.038);
   for(const n of [1,2,3,4,5,6,7,8,9,10,11,12]){
     const id='R'+n,x=(n<7?n-3.5:n-9.5)*2.045,y=n<7?1.662:-.544;
     const used=api.frontItem(id).length>2;
     f.box([x,y,.184],[1.973,2.118,.18],0x40525e,.04);
     f.box([x,y,.276],[1.86,1.93,.08],rubber,.026);
     const z=used?.987:.408;
     if(used){
       f.box([x,y,z-.282],[1.721,1.749,.704],n===12?0x405968:0x526372,.076);
       f.box([x,y,z+.064],[1.628,1.65,.066],0x2d3e4b,.043);
       for(let j=0;j<3;j++)f.box([x+.81,y-.376+j*.33,.654],[.11,.1,.68],0x677985);
       f.label('PLATZ',[x,y+.507,z+.112],1.048,.221,'#afc3cf');
       f.label(String(n).padStart(2,'0'),[x,y+.027,z+.112],1.136,.743);
       f.label(['','','','X','','J2','','J31','','','J4','J17'][n-1]||'PRÜFEN',[x,y-.508,z+.114],1.161,.299,n===3?'#ffc270':'#88dce2');
     }else{
       f.box([x,y,.357],[1.712,1.72,.093],0x253642,.03);
       f.label(String(n).padStart(2,'0'),[x,y,.416],.86,.603,'#b3c4cd');
       for(let s of [-1,1]){
         f.box([x+.659*s,y,.399],[.078,.92,.038],0x101a22);
         f.box([x,y+s*.611,.412],[.95,.072,.036],0x101a22);
       }
     }
     f.hit(id,[x,y,z+.125],[1.85,1.863,.151],'front',api.frontItem(id)[0]);
   }
   for(let i=0;i<22;i++){
     const x=(i-10.5)*.558,id='S'+(i+1);
     f.box([x,-2.343,.24],[.5,.911,.139],ink,.022);
     f.box([x,-2.463,.419],[.413,.618,.279],0x768d94,.05);
     f.box([x,-2.446,.561],[.296,.48,.06],0x374d57,.02);
     for(const s of [-1,1])f.box([x+.085*s,-2.428,.601],[.044,.266,.03],brass,0,undefined,'metal');
     f.box([x,-2.561,.607],[.187,.041,.046],ivory,.015);
     f.label(String(i+1),[x,-2.005,.344],.392,.228);
     f.hit(id,[x,-2.344,.608],[.521,.91,.151],'front',api.frontItem(id)[0]);
   }
 });
 const back=q.finish(),front=f.finish();back.add(front);
 Object.assign(back.userData.where,front.userData.where);back.userData.picks.push(...front.userData.picks);
 return back;
}
export function frame(q,p,w,h,c=cyan,front=false){
 const xx=p.x,yy=p.y,zz=p.z+(front?-.156:.137),t=w<.38?.014:.036;
 for(let s of [-1,1]){
   q.box([xx,yy+s*h/2,zz],[w+t,t,t],c,.012,undefined,'light');
   q.box([xx+s*w/2,yy,zz],[t,h,t],c,.012,undefined,'light');
 }
}
export function showBoard(q,loc,api,state){
 const {sel,active,front,part}=state,fr=part==='front';
 for(const id of active.pins){
    const p=loc[id];if(!p)continue;
    const c=sel===id?cyan:0xf7faf8;
    frame(q,p,id==='Y/3'?2.48:id==='Z2'?.95:.228,id.includes('/')&&id!=='Y/3'?.257:.455,c);
 }
 for(const id of [...Object.keys(api.frontMap).flatMap(k=>api.frontMap[k].map((e,i)=>k+(i+1)))]){
   if(id!==front&&!api.frontItem(id).slice(2).some(v=>v.split(' ')[0]===active.key))continue;
   const relay=id[0]==='R';
   frame(q,loc[id],relay?1.826:.492,relay?1.844:.877,id===front?cyan:0xffc971,true);
 }
 if(sel&&!fr&&part==='back'){
   const p=loc[sel];if(sel!=='Y/3'&&sel!=='Z2')q.box([p.x,p.y,p.z+.108],[.066,.172,.03],cyan,.007,undefined,'light');
 }
}
