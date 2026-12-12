import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./src/plots.js', import.meta.url), 'utf8');

function run(body) {
  new Function(
    'assert',
    source +
      `
  let detail='';
  const s={era:0,plots:plotsBlank(),res:{gold:5000,wood:5000,iron:5000},pop:6};
  const notify=()=>{}, addLog=()=>{}, cityCapacity=()=>8+cityPlotBonus("housing"), cityPop=()=>s.pop;
  const gain=cost=>Object.entries(cost).forEach(([k,n])=>s.res[k]+=n);
  const pay=cost=>{
    if(Object.entries(cost).some(([k,n])=>s.res[k]<n))return false;
    for(const [k,n] of Object.entries(cost))s.res[k]-=n;
    return true;
  };
  const order=(i,type)=>{
    plotsAct('focus.'+i);
    if(s.plots.lots[i]&&s.plots.lots[i].type!==type){
      plotsAct('replace.'+i);
      plotsAct('pick.'+i+'.'+type);
      plotsAct('verify.'+i+'.'+type);
    }else if(!s.plots.lots[i])plotsAct('pick.'+i+'.'+type);
    plotsAct('build.'+i+'.'+type);
  }
  const build=(i,type)=>{order(i,type);plotsTick(60000)};
  ` +
      body,
  )(assert);
}

test('Baukolonne bearbeitet höchstens drei verschiedene Plätze in Reihenfolge', () =>
  run(`
  assert.ok(plotsValid(s.plots));
  assert.equal(plotsSummary(),'0 / 8 belegt');
  assert.equal(plotsNextMs(),Infinity);
  order(0,'wood');
  const first={...s.res};
  order(0,'wood');
  assert.deepEqual(s.res,first);
  order(1,'mood');
  order(2,'iron');
  order(3,'gate');
  assert.equal(s.plots.queue.length,3);
  assert.equal(plotsNextMs(),6000);
  assert.equal(plotsTick(5999),false);
  assert.equal(plotsCount(),0);
  assert.equal(plotsNextMs(),1);
  assert.equal(plotsTick(1),true);
  assert.equal(plotsCount(),1);
  assert.equal(plotsNextMs(),7000);
  assert.equal(plotsTick(8*3600000),true);
  assert.equal(plotsCount(),3);
  assert.equal(cityPlotBonus('wood'),72);
  assert.equal(cityPlotBonus('mood'),6);
  assert.equal(cityPlotBonus('iron'),54);
  assert.equal(cityPlotBonus('gate'),0);
  assert.equal(plotsTick(1),false);
  assert.equal(plotsNextMs(),Infinity);
`));

test('Abbruch erstattet den vollen Preis einmal und räumt den Bauplatz', () =>
  run(`
 const before={...s.res};
 order(3,'gate');
 assert.equal(s.res.gold,before.gold-35);
 plotsTick(9000);
 plotsAct('cancel.3');plotsAct('cancel.3');
 assert.deepEqual(s.res,before);
 assert.equal(plotsCount(),0);
 assert.equal(plotsNextMs(),Infinity);
 s.res.gold=0;
 order(0,'housing');
 assert.equal(plotsNextMs(),Infinity);
`));

test('Handel in beiden Richtungen, inklusive der Nachbarschaft 8 zu 1', () =>
  run(`
 build(0,'wood');build(6,'iron');
 assert.equal(cityPlotBonus('wood'),72);
 assert.equal(cityPlotBonus('iron'),36);
 build(7,'gold');
 assert.equal(cityPlotBonus('wood'),84);
 assert.equal(cityPlotBonus('iron'),45);
 build(1,'gold');
 assert.equal(cityPlotBonus('wood'),84);
 assert.equal(cityPlotBonus('gold'),60);
 build(7,'housing');
 assert.equal(cityPlotBonus('wood'),84);
 assert.equal(cityPlotBonus('iron'),36);
 assert.equal(cityPlotBonus('gold'),30);
`));

test('Ausbaugrenze von zwei bis fünf Stufen steigt mit der Epoche', () =>
  run(`
 build(3,'gate');build(3,'gate');
 assert.equal(cityPlotBonus('gate'),114);
 for(s.era=0;s.era<=3;s.era++){
  if(s.era)build(3,'gate');
  const before={...s.res};
  build(3,'gate');
  assert.equal(s.plots.lots[3].lv,s.era+2);
  assert.deepEqual(s.res,before);
 }
 assert.equal(plotsCount(),1);
`));

test('Umwidmung erfolgt erst nach Bestätigung, ersetzt genau eine Anlage und erstattet die Hälfte', () =>
  run(`
 build(0,'wood');
 const before={...s.res};
 plotsAct('replace.0');plotsAct('pick.0.food');plotsAct('build.0.food');
 assert.deepEqual(s.res,before);
 plotsAct('verify.0.food');plotsAct('build.0.food');
 assert.equal(s.res.gold,before.gold-22);
 assert.equal(cityPlotBonus('wood'),72);
 plotsTick(6000);
 assert.equal(s.res.gold,before.gold-22+10);
 assert.equal(cityPlotBonus('wood'),0);
 assert.equal(cityPlotBonus('food'),56);
 assert.equal(plotsCount(),1);
`));

test('Wohnraum wird bei der Planung und kurz vor dem Umbau geschützt', () =>
  run(`
 build(6,'housing');
 assert.equal(cityCapacity(),11);
 const before={...s.res};
 s.pop=9;
 order(6,'food');
 assert.equal(plotsNextMs(),Infinity);
 s.pop=8;
 order(6,'food');
 assert.equal(plotsNextMs(),6000);
 s.pop=9;
 plotsTick(6000);
 assert.deepEqual(s.res,before);
 assert.equal(cityCapacity(),11);
 assert.equal(cityPlotBonus('food'),0);
`));

test('Laden mit Restzeit, Eingabeprüfung und fehlerhafte Bauaufträge', () =>
  run(`
 build(4,'food');order(4,'food');plotsTick(1800);
 const save=JSON.parse(JSON.stringify(s.plots));
 assert.ok(plotsValid(save));
 const [job]=save.queue;
 for(const invalid of [{...job,lv:4},{...job,left:NaN},{...job,site:-1},{...job,type:'nope'}]){
  assert.equal(plotsValid({...save,queue:[invalid]}),false);
 }
 assert.equal(plotsValid({...save,queue:[job,job]}),false);
 assert.equal(plotsValid({...save,lots:[null]}),false);
 assert.equal(plotsValid(undefined),false);
 s.plots=save;plotsTick(9200);
 assert.equal(s.plots.lots[4].lv,2);
 assert.equal(cityPlotBonus('food'),168);
`));
