import * as T from 'three';
import {node,paint,solid,brick,rod,texture,face,glow,shade,batch} from './tools.js';

function poster(){
 const paper=texture(960,1000,(c,w,h)=>{
 c.fillStyle='#ffefc2';c.fillRect(0,0,w,h);
 c.fillStyle='#fbc327';c.fillRect(0,0,w,234);
 c.fillStyle='#102635';c.fillRect(42,43,229,135);
 c.fillStyle='#ffdf56';c.font='850 107px Bricolage';c.fillText('W1',69,148);
 c.fillStyle='#102635';c.font='800 120px Bricolage';c.fillText('Werksbus',306,146);
 const lines=['Tor 3','Werkstatt','Tor 1','Bahnhof'];
 c.fillStyle='#0a3940';c.fillRect(65,321,820,11);
 for(let i=0;i<4;i++){const x=69+i*270;c.fillStyle='#0a3940'; c.beginPath();c.arc(x,326,23,0,7);c.fill();
 c.fillStyle=i?'#fff5cd':'#ffb800';c.beginPath();c.arc(x,326,13,0,7);c.fill();
 c.fillStyle='#0a3940';c.font='750 33px Manrope';c.textAlign=i===3?'right':i===0?'left':'center';c.fillText(lines[i],x,410);}
 c.textAlign='left'; c.fillStyle='#10303c'; c.fillRect(40,488,880,82);c.fillStyle='#fff5cd';c.font='800 39px Manrope'; c.fillText('Abfahrt',64,544); c.fillText('Richtung Bahnhof',512,544);
 for(let i=0;i<4;i++){c.fillStyle=i===2?'#faca36':i%2?'#e1ddc2':'#fff4d0'; c.fillRect(40,572+i*87,880,86);
  c.fillStyle='#153541'; c.font='800 50px Manrope'; c.fillText(['20:10','21:10','22:10','23:10'][i],66,633+87*i);
  c.font='650 40px Manrope'; c.fillText('Tor 3',521,631+87*i); c.fillText('W1',803,631+87*i);}
 });
 return paper;
}
function makeName(){
 return texture(1536,178,(c,w,h)=>{
 c.fillStyle='#072733';c.fillRect(0,0,w,h);
 c.fillStyle='#ffcf49'; c.fillRect(0,0,260,h);c.fillStyle='#0b2530';c.font='900 154px Bricolage';c.fillText('W1',24,139);
 c.fillStyle='#fff4c9'; c.font='760 141px Bricolage';c.fillText('Tor 3',327,139);
 c.fillStyle='#ffcc35';c.font='770 98px Manrope'; c.textAlign='right';c.fillText('22:10',1494,129);
 })
}
export function buildStop(scene){
 const st=node(scene);
 const fixed=node(st);
 const steel=paint(0x144553,.32,.6), steel2=paint(0x508090,.34,.65), dark=paint(0x07252d,.47,.35);
 const yellow=paint(0xffb019,.3,.28,{emissive:0x9b4400,emissiveIntensity:.35}), rail=solid(0xffbd25), light=solid(0xfff0b5);
 const glass=paint(0x6399a3,.16,.2,{transparent:true,depthWrite:false,opacity:.22,side:T.DoubleSide});
 const glassMark=solid(0xa6c8c0,{transparent:true,opacity:.36,depthWrite:false,side:T.DoubleSide});
 const wood=paint(0xc97432,.45,.07), bolt=paint(0xcddee2,.28,.7);
 for(const x of [-2.18,2.18]) {
  for(const z of [-1.04,1.28]){
   brick(fixed,steel,x,1.375,z,.113,2.75,.113,.02);
   brick(fixed,steel2,x,.073,z,.19,.146,.19,.02);
   brick(fixed,yellow,x,1.07,z,.117,.075,.117);
   brick(fixed,steel2,x,2.51,z,.13,.21,.13);
   brick(fixed,steel2,x+.036,1.32,z+.054,.012,2.59,.01);
   shade(fixed,x,.009,z,.56,.63,.94)
  }
  for(const y of [.105,2.5])brick(fixed,steel,x,y,.12,.08,.08,2.28);
  if(x>0) {
   face(fixed,glass,x,1.3,.12,2.23,2.38,Math.PI/2);
   for(const y of [.9,.97])face(fixed,glassMark,x, y,.12,2.23,.022,Math.PI/2);
  }
 }
 for(const x of [-.76,.76]) brick(fixed,steel,x,1.31,-1.04,.062,2.56,.075);
 for(const x of [-1.475,0,1.475]){
  face(fixed,glass,x,1.34,-1.04,1.46,2.38);
  for(const y of [.9,.97]) face(fixed,glassMark,x,y,-1.029,1.415,.022)
 }
 for(const y of [.12,2.51])brick(fixed,steel,0,y,-1.04,4.35,.065,.09);
 // Slatted timber bench, three metal supports and rounded arm rests.
 for(const x of [-1.52,0,1.52]){
  for(const z of [-.73,-.28]) brick(fixed,steel,x,.205,z,.087,.41,.09,.009);
  brick(fixed,dark,x,.38,-.50,.095,.07,.63);
  brick(fixed,steel,x,.67,-.79,.075,.63,.061,.009).rotation.x=-.13;
  for(const y of [.83,.64])rod(fixed,bolt,x,y,-.71,.017,.024).rotation.x=Math.PI/2;
  for(const z of [-.27,-.67])rod(fixed,steel2,x,.54,z,.022,.28);
  rod(fixed,steel2,x,.685,-.47,.029,.44).rotation.x=Math.PI/2;
  shade(fixed,x,.011,-.5,.4,1.1,.89);
 }
 for(let i=0;i<5;i++)brick(fixed,wood,0,.444,-.724+i*.115,3.54,.064,.101,.012);
 for(let i=0;i<3;i++)brick(fixed,wood,0,.618+i*.128,-.73-i*.017,3.54,.108,.056,.011).rotation.x=-.13;
 shade(fixed,0,.01,-.46,4.8,1.82,.81);
 const roof=node(st,0,0,.11);
 brick(roof,dark,0,2.65,0,4.98,.225,2.96,.07);
 brick(roof,yellow,0,2.815,0,5.08,.146,3.03,.064);
 brick(roof,steel,0,2.895,0,4.90,.052,2.85,.02);
 for(let j=0;j<14;j++) brick(roof,steel2,-2.36+j*.361,2.93,0,.029,.035,2.81);
 brick(roof,rail,0,2.724,1.488,4.87,.018,.014);
 for(const z of [-.8,.97]) {
  brick(roof,steel,0,2.523,z,4.42,.062,.17,.023);
  brick(roof,light,0,2.492,z,4.28,.036,.129,.013);
  for(let x=-2;x<=2;x++)glow(fixed,x,2.47,z,2.8,.3,0xffd77d,.36);
 }
 batch(roof);
 const name=solid(0xffffff,{map:makeName()});
 brick(fixed,dark,.24,2.49,1.56,2.85,.366,.10,.018);
 face(fixed,name,.24,2.49,1.613,2.78,.322);
 for(let x of [-1.11,1.59]) brick(fixed,steel2,x,2.61,1.493,.03,.19,.058);
 // Rear lighting, pavement light pool.
 shade(fixed,0,.007,.21,7.35,4.1,.145,0xffb349,true);
 for(const x of [-1.55,1.40]) {
  const under=new T.PointLight(0xffce84,7.6,4.95,1.7);
  under.position.set(x,2.34,.42);st.add(under)
 }
 const schedule=poster();
 function cabinet(g,low,high){
  const center=(low+high)*.5,h=high-low;
  brick(g,steel,0,center,0,2.196,h,.084,.013);
  const t=schedule.clone();t.repeat.y=h/2.36;t.offset.y=(low-.145)/2.36;t.needsUpdate=true;
  const mat=solid(0xf6ebdf,{map:t});
  for(const side of [1,-1]){
   face(g,mat,0,center,.043*side,2.055,h-.062,side===1?0:Math.PI);
   for(const x of [-1.055,1.055])for(const y of [low+.068,high-.068]){
    rod(g,bolt,x,y,.044*side,.019,.02).rotation.x=Math.PI/2;
   }
  }
 }
 const board=node(st,-2.18,0,.12);board.rotation.y=Math.PI/2;
 cabinet(board,.145,2.505);batch(board);
 const slit=node(st,-2.18,0,.12);slit.rotation.y=Math.PI/2;
 cabinet(slit,.145,1.416);cabinet(slit,1.861,2.505);
 face(slit,glass,0,1.64,.01,2.13,.444);
 for(const y of [1.409,1.867])brick(slit,yellow,0,y,0,2.185,.033,.098);
 batch(slit);
 const rear=node(st,.38,1.717,-.955);
 brick(rear,steel,0,0,0,1.73,1.49,.092,.02);
 face(rear,solid(0xfff6e8,{map:schedule}),0,0,.047,1.65,1.408);
 // The relocation deliberately clears the entire left sightline.
 const clear=node(st,-2.18,0,.12);
 face(clear,glass,0,1.32,0,2.23,2.36,Math.PI/2);
 for(const y of [.83,.91])face(clear,glassMark,.01,y,0,2.23,.027,Math.PI/2);
 // Round local stop marker.
 const pole=node(fixed,2.84,0,1.76);
 rod(pole,steel2,0,1.505,0,.052,3.01);
 rod(pole,steel,0,.168,0,.11,.336);
 for(const y of [.89,1.11])rod(pole,rail,0,y,0,.054,.114);
 const hsign=texture(256,256,c=>{
  c.fillStyle='#ffdc50';c.beginPath();c.arc(128,128,127,0,7);c.fill();c.strokeStyle='#00554c';c.lineWidth=17;
  c.beginPath();c.arc(128,128,112,0,7);c.stroke();
  c.fillStyle='#00554c';c.fillRect(68,59,30,138);c.fillRect(158,59,30,138);c.fillRect(77,114,97,28)
 });
 rod(pole,steel2,0,2.976,0,.388,.08,48).rotation.x=Math.PI/2;
 const hmat=solid(0xffffff,{map:hsign,alphaTest:.32});
 face(pole,hmat,0,2.976,.042,.766,.766);
 face(pole,hmat,0,2.976,-.042,.766,.766,Math.PI);
 brick(pole,dark,0,2.356,0,.581,.285,.089,.02);
 face(pole,solid(0xffffff,{map:texture(352,160,c=>{c.fillStyle='#092433'; c.fillRect(0,0,352,160);c.fillStyle='#fff5c9';c.font='800 140px Bricolage';c.textAlign='center';c.fillText('W1',176,132)})}),0,2.355,.046,.53,.243);
 batch(fixed);
 return {roof,show(mode){
  board.visible=mode==='original'||mode==='roof';slit.visible=mode==='window';
  rear.visible=clear.visible=mode==='back';
  roof.scale.x=mode==='roof'?1.57:1;roof.position.x=mode==='roof'?-.8:0;
 }};
}
