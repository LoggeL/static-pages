import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Prüft die Regeln ohne Browser, eigene Speicherdatei oder Web Audio.
const src = readFileSync(new URL('./src/eras.js', import.meta.url), 'utf8');
const env = `
  let s={era:0, tech:eraBlank(), lv:{hall:1}, pop:6, army:[3,2,0], owned:[],
    res:{gold:280,wood:240,iron:130,food:180,gem:5}};
  const goods={gold:'Bernstein',wood:'Holz',iron:'Feuerstein',food:'Nahrung'};
  const buildings={hall:{name:'Stammeshütte'}};
  const cityPop=()=>s.pop, sum=vs=>vs.reduce((a,b)=>a+b,0);
  const canPay=cost=>Object.entries(cost).every(([k,n])=>n<=s.res[k]);
  function pay(cost){
    if(!canPay(cost))return false;
    for(const [key,n] of Object.entries(cost))s.res[key]-=n;
    return true;
  }
  function gain(reward){for(const [key,n] of Object.entries(reward))s.res[key]+=n}
  const notices=[], addLog=()=>{}, notify=msg=>notices.push(msg), chime=()=>{};
  let open='';
  function openPanel(id){open=id}
  function learn(id){
    eraAct('learn-'+id);
    assert.equal(s.tech.project?.id,id);
    assert.equal(eraTick(eraNextMs()),true);
  }
`;
const run = (script) => new Function('assert', src + '\n' + env + '\n' + script)(assert);
test('Nur eine laufende Forschung, vollständige Erstattung beim Abbruch und kein doppelter Abzug', () =>
  run(`
  const start={...s.res};
  for(const event of ['learn-3','learn-9','learn-18','learn--1','finish','cancel','focus-3'])eraAct(event);
  assert.deepEqual(s.tech,eraBlank());
  assert.deepEqual(s.res,start);
  eraAct('learn-0');
  assert.equal(eraNextMs(),8000);
  eraAct('learn-1');
  assert.equal(s.tech.project.id,0);
  assert.equal(eraTick(7999),false);
  assert.equal(techBonus('food'),0);
  assert.equal(eraNextMs(),1);
  eraAct('cancel');
  eraAct('cancel');
  assert.deepEqual(s.res,start);
  assert.equal(eraNextMs(),Infinity);
  learn(0);
  const after={...s.res};
  eraAct('learn-0');
  eraAct('finish');
  assert.equal(techBonus('food'),20);
  assert.deepEqual(s.res,after);
  assert.equal(s.tech.project,null);
`));
test('Sofortabschluss, nachträglich wählbare Schwerpunkte und Bildung von Gesamtboni', () =>
  run(`
  learn(0);
  eraAct('learn-3');
  eraAct('finish');
  assert.equal(s.res.gem,4);
  assert.equal(techBonus('gold'),23);
  assert.equal(s.tech.focus[0],0);
  eraAct('focus-4');
  assert.equal(s.tech.focus[0],0);
  learn(1); learn(4); learn(2); learn(5);
  assert.equal(techBonus('build'),5);
  assert.equal(techBonus('iron'),18);
  assert.equal(techBonus('wood'),18);
  assert.equal(techBonus('damage'),7);
  assert.equal(techBonus('hero'),5);
  eraAct('focus-4');
  assert.equal(techBonus('wood'),26);
  assert.equal(techBonus('gold'),15);
  eraAct('focus-5');
  assert.equal(techBonus('hp'),11);
  assert.equal(techBonus('wood'),18);
  assert.equal(eraResearchCount(0),6);
  assert.equal(eraValid(s.tech,s.era),true);
`));
test('Jeder Aufstieg prüft Hauptgebäude, Einwohner, Heer, Gebiet und Forschung der laufenden Epoche', () =>
  run(`
  for(let i=0;i<3;i++){
    s.res={gold:1200,wood:1200,iron:1200,food:1200,gem:0};
    const age=eras[i];
    assert.equal(eraProgress().ready,false);
    for(let n=0;n<age.studies;n++)learn(6*i+n);
    s.owned=Array.from({length:age.lands},(_,n)=>n);
    s.army=[4+i,3,1];
    s.pop=age.people;
    s.lv.hall=age.hall-1;
    eraAct('advance');
    assert.equal(s.era,i);
    s.lv.hall++;
    assert.equal(eraProgress().ready,true);
    const gold=s.res.gold;
    s.res.gold=0;
    assert.equal(eraProgress().ready,false);
    eraAct('advance');
    assert.equal(s.era,i);
    s.res.gold=gold;
    eraAct('advance');
    assert.equal(s.res.gold,gold-age.fee.gold);
    assert.equal(s.era,i+1);
    assert.equal(open,'town');
    assert.equal(eraValid(s.tech,s.era),true);
  }
  assert.equal(eraProgress().ready,false);
  eraAct('advance');
  assert.equal(s.era,3);
  learn(2);learn(18);
  assert.equal(eraResearchCount(0),3);
  assert.equal(eraResearchCount(3),1);
  assert.equal(techBonus('food'),20+22+24+26);
`));
test('Speichern während der Forschung, Offline-Abschluss und Ablehnung von ungültigen Daten', () =>
  run(`
  eraAct('learn-2');
  eraTick(1500);
  const saved=JSON.parse(JSON.stringify(s.tech));
  assert.equal(eraValid(saved,0),true);
  s.tech=saved;
  assert.equal(eraNextMs(),6500);
  assert.equal(eraTick(8*3600000),true);
  assert.equal(eraTick(8*3600000),false);
  assert.equal(eraResearchCount(0),1);
  assert.equal(notices.length,1);
  for(const bad of [
    {done:[0,0]}, {done:[3]}, {done:[6]}, {done:[-1]}, {done:[1.5]},
    {project:{id:5,left:1500}}, {project:{id:1,left:0}},
    {project:{id:2,left:8001}},{project:{id:0,left:Infinity}},
    {done:[2],project:{id:2,left:2200}}, {focus:[null,null,null,2]}
  ]) assert.equal(eraValid({...eraBlank(),...bad},0),false);
`));
test('Boni greifen nach Abschluss in der Produktion und im Heer. Der erste Aufstieg ist ohne Kristalle möglich.', () => {
  const domain = ['city', 'plots', 'state', 'combat']
    .map((file) => readFileSync(new URL('./src/' + file + '.js', import.meta.url), 'utf8'))
    .join('\n');
  const scenario = `
    const base=production().wood;
    eraAct('learn-1');
    const before=s.res.wood;
    advance(s.last+3600000);
    const after=production().wood;
    assert.ok(after>base);
    assert.ok(Math.abs((s.res.wood-before)-(base*8+after*3592)/3600)<0.00001);
    s=blank();
    const gems=s.res.gem, attackBefore=troopStats(0).dmg;
    eraAct('learn-0');
    cityAct('invite');
    assert.ok(pay(costBuild('hall')));
    s.job={id:'hall',start:s.last,end:s.last+timeBuild('hall')*1000};
    advance(s.job.end);
    eraAct('learn-2');
    advance(s.last+eraNextMs());
    assert.ok(troopStats(0).dmg>attackBefore);
    assert.equal(eraProgress().ready,false);
    s.owned.push(0);
    assert.equal(eraProgress().ready,true);
    const firstTor=gateHealth(), firstTroop=troopStats(0);
    eraAct('advance');
    assert.equal(s.era,1);
    assert.equal(s.res.gem,gems);
    assert.equal(eraResearchCount(0),2);
    assert.equal(eraResearchCount(1),0);
    assert.ok(gateHealth()>firstTor);
    assert.ok(troopStats(0).hp>firstTroop.hp);
    assert.deepEqual(verified(JSON.parse(JSON.stringify(s))),s);
  `;
  new Function(
    'assert',
    'matchMedia',
    'localStorage',
    'notify',
    'openPanel',
    'chime',
    src + '\n' + domain + '\n' + scenario,
  )(
    assert,
    () => ({ matches: false }),
    { getItem: () => null },
    () => {},
    () => {},
    () => {},
  );
});
