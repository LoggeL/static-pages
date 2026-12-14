import {Kit,T,X,PI,cyan,metal,steel,ink,ivory,rubber,warning,V} from './kit.js';
const paper=0xe7eeed;
const tints=[0xc4e4f2,0x899aa4,0xe7b34f,0xee5732,0xf5753d,0xc0eacd,0x479ff2,0x5d727c,0xdc553f,0x5d727c,0xdc553f,0xee6040,0x42c375,0xffcf5a];
export function dashboard(api,state){
 const q=new Kit(),i=api.tacho.findIndex(row=>row[1]&&row[1]===state.sel);
 const focus=(id)=>i===id-1;
 q.box([0,.71,-.491],[13.721,6.177,2.088],0x101c25,.281);
 q.box([0,.71,.529],[13.453,5.935,.264],0x384750,.119);
 q.box([0,.71,.636],[13.16,5.686,.177],0x10171c,.082);
 for(const s of [-1,1]){
  const cx=s*3.571,y=.701,tach=s===1,lit=tach&&focus(5)||focus(1)||focus(14);
  q.at([cx,y,.777],[0,0,0],()=>{
   q.cyl([0,0,0],2.652,.27,0x2a373f,X,'base',96);
   q.cyl([0,0,.148],2.481,.166,0x0d151c,X,'base',96);
   q.tor([0,0,.182],2.528,.06,lit?cyan:0x53636b,undefined,lit?'light':'metal');
   const max=tach?7:10;
   for(let j=0;j<=max*5;j++){
    const a=PI*(-.762+1.524*j/(max*5)),major=j%5===0,c=tach&&j>29?0xf45533:paper;
    q.box([2.192*Math.sin(a),2.192*Math.cos(a),.253],[major?.055:.031,major?.303:.172,.022],c,0,[0,0,-a],'light');
    if(major)q.label(String(Math.round(j*(tach?.2:4))),[1.855*Math.sin(a),1.855*Math.cos(a),.273],.536,.271);
   }
   q.label(tach?'1/min × 1000':'km/h',[0,.814,.268],1.772,.28,lit?'#89fff1':'#d7e2e8');
   q.box([0,-1.426,.292],[1.867,.511,.083],0x33404a,.038);
   q.box([0,-1.424,.341],[1.747,.409,.04],0x121c21);
   q.label(tach?'12 : 00':'0 0 0 0 0 0',[0,-1.427,.366],1.519,.334,tach&&focus(6)?'#83ffef':'#c6d9db');
   const a=tach?-2.183:-2.367;
   q.at([0,0,.391],[0,0,-a],()=>{
    q.panel([[-.049,-.345],[.049,-.345],[.038,.255],[.012,2.064],[-.012,2.064],[-.051,.235]],.04,0xff713b,[0,0,0],undefined,'light',.009);
   });
   q.cyl([0,0,.431],.262,.198,0x2d3e48,X);
   q.cyl([0,0,.537],.194,.036,0x17232b,X);
  });
 }
 for(let s of [-1,1]){
   const y=.715+s*1.737;
   const lit=s>0?focus(4):focus(3);
   q.box([0,y,.815],[1.803,1.091,.127],ink,.049);
   q.box([0,y,.881],[1.682,.947,.044],0x10191d);
   for(let j=-4;j<=4;j++)q.box([j*.171,y+.251-Math.abs(j)*.016,.944],[.029,.132,.022],lit?cyan:j===(s===1?4:-4)?0xe04226:paper,0,[0,0,-j*.061],'light');
   q.label(s===1?'°C':'TANK',[0,y-.244,.958],.839,.213,lit?'#6cffee':'#edeeec');
   q.tube([[.04,y-.091,.979],[-.207,y+.214,.979]],.027,0xff7c4c,'light');
   q.cyl([0,y-.113,.978],.101,.065,steel,X);
 }
 for(let n=0;n<4;n++){
    const t=[13,7,9,12][n],on=focus(t)||(t===9&&focus(11)),y=1.398-n*.458;
    q.cyl([-.506,y,.884],.128,.104,on?tints[t-1]:0x39464c,X,on?'light':'base');
    q.label(['L / R','56a','ÖL','D+'][n],[.174,y,.961],.811,.253,on?'#9bfff2':'#c8d3d9');
 }
 const tags=[];
 const picked=i>=0;
 for(let j=0;j<14;j++){
   const [label,id]=api.tacho[j];
   const x=(j-6.5)*.903,on=focus(j+1),col=on?cyan:id?0xdde8eb:0x627787;
   q.box([x,-3.231,.16],[.826,.964,.659],on?0x0c8b87:0x304550,.066);
   q.box([x,-3.225,.507],[.698,.803,.062],on?cyan:0x172631,.028);
   q.box([x,-2.899,.551],[.439,.069,.056],id?col:steel,.017);
   q.label(String(j+1),[x,-3.28,.555],.531,.392,on?'#071c28':id?'#e1e9ed':'#768c99');
   if(id)q.hit(id,[x,-3.223,.555],[.855,.971,.154],'meter',label);
 }
 if(picked)tags.push({id:state.sel,title:api.tacho[i][0],active:true,p:V([0,state.narrow?-5.171:-4.334,.359])});
 return {root:q.finish(),tags};
}
