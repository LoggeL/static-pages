import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Die Grundwerte der Einheiten und die Epochen der Nachbarorte stammen aus
// dem Spiel. Die Wirtschaft, Speicher- und Toneffekte bleiben isoliert.
const files = (name) => readFileSync(new URL('./src/' + name + '.js', import.meta.url), 'utf8');
const { soldiers, places } = new Function(
  'matchMedia',
  'localStorage',
  'cityBlank',
  'plotsBlank',
  'eraBlank',
  files('state') + '\nreturn {soldiers,places}',
)(
  () => ({ matches: false }),
  { getItem: () => null },
  () => ({}),
  () => ({}),
  () => ({}),
);
const combat = files('combat');
const run = (script) =>
  new Function(
    'assert',
    'soldiers',
    'places',
    `
 const s = {era:0,army:[3,2,0],motion:false,lv:{hall:1,barracks:1}};
 let hero=16, defense=0, clan=0, hpTech=0, damageTech=0, wall=0;
 const attack=()=>hero, armor=()=>defense, clanBonus=()=>clan, cityPlotBonus=()=>wall;
 const techBonus=key=>key==='hp'?hpTech:key==='damage'?damageTech:0;
 const chime=()=>{};
 function prepare(era,level){
   s.era=era;s.army=[[3,2,0],[4,3,1],[5,4,2],[8,6,4],[12,12,8]][level];
   s.lv.hall=[1,2,3,5,8][level];
   s.lv.barracks=[1,2,3,4,8][level];
   hero=[16,22,32,49,100][level];defense=[0,2,6,10,40][level];
   clan=[0,0,15,18,30][level];hpTech=[0,0,5,12,25][level];damageTech=[0,0,5,12,25][level];
   wall=[0,0,38,76,152][level];
   if(level===4){
     s.lv.hall=s.lv.barracks=2*era+2;
     s.army=[7,6,5];
     hpTech=[11,23,36,50][era];damageTech=[7,15,24,34][era];
   }
 }
 function duel(id,interval=94,magic=true,check=false){
   b=battleState(id);
   for(let tick=0;tick<60*151&&!b.done;tick++){
     if(tick%interval===0){
       if(magic){cast();rush()}
       const typ=[0,2,1].find(j=>deployed(j)===0&&canDeploy(j))??[1,2,0].find(canDeploy);
       if(typ!==undefined)assert.ok(deploy(typ))
     }
     simulate(1/60);
     if(check)for(const u of b.units){
       assert.equal(u.era,u.team?b.foeAge:s.era)
       assert.ok(u.x>=90&&u.x<=1030)
       for(const v of b.units){
         if(v===u)continue;
         if(u.team===v.team&&u.y===v.y)assert.ok(Math.abs(v.x-u.x)>((u.type===2||v.type===2)?49.99:43.99));
         if(u.team!==v.team)assert.ok(Math.abs(v.x-u.x)>50.99);
       }
     }
   }
   assert.ok(b.done);
   return (b.gates[1].hp<=0&&b.gates[0].hp>0?'W':b.gates[0].hp<=0?'L':'T')+Math.ceil(b.time)
 }
 ` +
      combat +
      '\n' +
      script,
  )(assert, soldiers, places);
test('Epoche, Befehle und Pause bleiben voneinander unabhängig', () =>
  run(`
 prepare(1,1);
 b=battleState(4);
 assert.equal(b.age,1);assert.equal(b.foeAge,2);
 simulate(1/60);
 assert.equal(b.time,0);
 assert.equal(cast(),false);
 assert.equal(rush(),false);
 assert.ok(deploy(0));
 assert.ok(!deploy(0));
 for(let step=0;step<12;step++)simulate(1/60);
 assert.equal(b.units[0].era,1);assert.equal(b.units[1].era,2);
 b.renown=rushNeed(); b.paused=true;
 assert.equal(rush(),false);assert.equal(cast(),false);assert.equal(deploy(1),false);
 const before=JSON.stringify(b);simulate(1/60);
 assert.equal(JSON.stringify(b),before);
 b.paused=false;
 assert.equal(rush(),true);
 assert.equal(b.renown,0);
 assert.equal(b.rush,8);
 assert.equal(cast(),true);assert.equal(cast(),false);
 const start=b.units[0].x;
 for(let step=0;step<60;step++)simulate(1/60);
 assert.ok(Math.abs((b.units[0].x-start)-soldiers[0].speed*1.4)<.001);
 b.renown=rushNeed();assert.equal(rush(),false);
 for(let step=0;step<420;step++)simulate(1/60);
 assert.equal(b.rush,0);
 assert.equal(rush(),true);
 assert.equal(b.age,1);assert.equal(s.era,1);assert.equal(b.foeAge,2);
`));

test('Tech, Kaserne, Held, Stamm und Tor wirken nur auf das eigene Heer', () =>
  run(`
 prepare(0,0);
 const starter=troopStats(0),foe=troopStats(0,1,1,2);
 const health=gateHealth();
 assert.equal(health,315);
 assert.equal(starter.hp,66);assert.equal(starter.dmg,12);
 hpTech=15; damageTech=10; clan=20; defense=4; s.lv.barracks=3; wall=100;
 const stronger=troopStats(0);
 assert.equal(stronger.hp,Math.round(starter.hp*1.27));
 assert.equal(stronger.dmg,Math.round(starter.dmg*1.42));
 assert.equal(gateHealth(),415);
 assert.deepEqual(troopStats(0,1,1,2),foe);
 assert.equal(battleState(2).gates[0].hp,415);
 assert.equal(gateHealth(1,1),Math.round(315*2.3)+100);
 assert.equal(difficulty(2).delta,1);
 assert.equal(difficulty(4).tone,'dire');
 s.era=2;
 assert.equal(difficulty(0).tone,'easy');
`));

test('Die hintere Reihe lässt Nachschub durch. Schwere Einheiten widerstehen Fernkampf besser.', () =>
  run(`
 prepare(0,2);
 b=battleState(0);
 assert.ok(deploy(1));assert.ok(deploy(0));
 assert.ok(!canDeploy(2));
 for(let step=0;step<180;step++)simulate(1/60);
 assert.ok(b.units[0].x<b.units[1].x);
 assert.ok(!canDeploy(2));
 for(let step=0;step<60;step++)simulate(1/60);
 assert.ok(canDeploy(2));
 const numbers=[];
 for(const type of [0,2]){
   b=battleState(0);spawn(1,0);spawn(type,1);
   b.units[1].x=240;
   advanceUnit(b.units[0],1/60);
   numbers.push(b.missiles[0].strike)
 }
 assert.ok(numbers[1]<numbers[0]);
`));

test('Die Starttruppe gewinnt beide frühen Gebiete. Der Aufstieg macht die nächsten zwei erreichbar.', () =>
  run(`
 const result=[];
 for(let id=0;id<places.length;id++){
   const era=places[id].era;
   prepare(era,era);
   const victory=duel(id,94,true,true);
   assert.ok(victory.startsWith('W'),'Gebiet '+id+' bei gleichem Zeitalter: '+victory);
   assert.equal(s.era,era);assert.equal(b.age,era);assert.equal(b.foeAge,era);
   if(era===0){
     assert.ok(duel(id,94,false).startsWith('W'));
     result.push(victory+' s');
   }else{
     prepare(era-1,era-1);
     const early=duel(id);
     assert.ok(!early.startsWith('W'),'Gebiet '+id+' vor dem Aufstieg: '+early);
     result.push(early+' / '+victory+' s');
   }
 }
 console.log('Je Gebiet, zu früh / eigene Epoche. W für Sieg, L für Niederlage, T für Zeitablauf.');
 console.log(result.join(', '));
`));

test('Ein hochgerüstetes Heer kann eine Stufe überspringen, zwei Stufen bleiben zu schwer', () =>
  run(`
 prepare(0,4);
 assert.ok(duel(2).startsWith('W'));
 for(const step of [28,94,157]){
   for(const id of [4,5,6]){
     prepare(places[id].era-2,4);
     assert.ok(!duel(id,step).startsWith('W'));
   }
 }
`));

test('Die Zeitgrenze beendet auch lange Patt-Situationen und sperrt weitere Aktionen.', () =>
  run(`
 prepare(0,0); b=battleState(0); deploy(0);
 b.time=150-1/60;simulate(1/60);
 assert.ok(b.done);assert.equal(b.time,150);
 const before=JSON.stringify(b);simulate(1/60);
 assert.equal( JSON.stringify(b),before);
 assert.ok(!cast()&&!rush()&&!deploy(1));
`));
