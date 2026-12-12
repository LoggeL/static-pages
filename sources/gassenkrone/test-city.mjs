import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Der Test lädt nur die Stadtwirtschaft. Zeit, Kassenbestand und Nachbarviertel
// lassen sich damit genau steuern, ohne die grafische Oberfläche aufzurufen.
const source = readFileSync(new URL('./src/city.js', import.meta.url), 'utf8');
const fixture = `
const logs = [];
const goods = {wood:'Holz',food:'Nahrung',gold:'Bernstein',iron:'Feuerstein'};
const addLog = (text) => logs.push(text);
const notify = () => {};
const bonuses = {housing:0, mood:0};
const cityPlotBonus = k => bonuses[k] || 0;
const base = {food:160, wood:180, iron:100, gold:90, gem:0};
const fresh = () => ({
  era:0,
  city:cityBlank(),
  res:{food:180, wood:240, iron:130, gold:280, gem:5},
  lv:{hall:1,wood:1,farm:1,pub:1,smith:1,barracks:1},
});
let s=fresh();
const pay = (cost) => {
  if(Object.keys(cost).some(k => s.res[k]<cost[k]))return false;
  for(const [k,v] of Object.entries(cost))s.res[k]-=v;
  return true;
};
const production=()=>cityProduction(base);
function tick(ms){
  for(const [k,v] of Object.entries(production()))s.res[k]+=v*ms/3600000;
  cityTick(ms);
}
`;
const run = (check) => new Function('assert', source + '\n' + fixture + '\n' + check)(assert);

test('Wohnplätze und Stimmung hängen von Epoche, Gebäuden und Vierteln ab', () =>
  run(`
  assert.equal(cityPop(),6);
  assert.equal(cityCapacity(),8);
  assert.equal(cityFree(),1);
  assert.equal(cityMorale(),65);
  bonuses.housing=3;
  bonuses.mood=6;
  s.era=1;
  s.lv.hall=2;
  s.lv.pub=2;
  assert.equal(cityCapacity(),17);
  assert.equal(cityMorale(),74);
  const c=structuredClone(s.city);
  assert.ok(cityValid(c));
  c.crew.food=500;
  assert.equal(cityValid(c),false);
  c.crew.food=2;c.pop=-1;
  assert.equal(cityValid(c),false);
`));

test('Berufe verändern Produktion und Bauzeit. Eine Person kann nur eine Stelle besetzen.', () =>
  run(`
  const before=production();
  assert.equal(base.wood,180);
  cityAct('more-wood');
  assert.equal(production().wood,before.wood+cityExtra('wood'));
  assert.equal(cityFree(),0);
  cityAct('more-iron');
  assert.equal(production().iron,before.iron);
  cityAct('less-wood');cityAct('more-build');
  assert.equal(cityBuildFactor(),0.92);
  cityAct('less-build');cityAct('less-build');
  assert.equal(cityBuildFactor(),1);
  cityAct('auto');
  assert.equal(cityFree(),0);
  assert.ok(cityValid(s.city));
`));

test('Anwerben respektiert Kosten und Wohnraum, volle Belegung unterbindet weitere Zahlungen', () =>
  run(`
  const price=cityArrivalCost();
  cityAct('invite');
  assert.equal(cityPop(),8);
  assert.equal(s.res.food,180-price.food);
  assert.equal(s.res.wood,240-price.wood);
  const stock=structuredClone(s.res);
  cityAct('invite');
  assert.deepEqual(s.res,stock);
  s.lv.hall=2;
  s.res.food=0;
  cityAct('invite');
  assert.equal(cityPop(),8);
  assert.equal(s.res.wood,stock.wood);
`));

test('Rationen, Wachstum und Vorrat greifen ineinander. Engpässe führen nicht zu Verlusten.', () =>
  run(`
  const normal=cityGrowthMs(), use=cityUsePerHour();
  cityAct('ration-0');
  assert.ok(cityGrowthMs()>normal&&cityUsePerHour()<use);
  cityAct('ration-2');
  assert.ok(cityGrowthMs()<normal&&cityUsePerHour()>use);
  tick(cityGrowthMs());
  assert.equal(cityPop(),7);
  cityAct('less-food');cityAct('less-food');
  s.res.food=0;
  tick(3600000);
  assert.equal(s.res.food,0);
  assert.equal(cityPop(),7);
  cityAct('ration-0');cityAct('more-food');
  tick(3600000);
  assert.ok(s.res.food>0);
  assert.equal(cityPop(),8);
`));

test('Einsätze reservieren den Trupp und überstehen den Export. Abschluss erfolgt genau einmal.', () =>
  run(`
  const plan=cityOrder('wood');
  const before=s.res.wood;
  cityAct('send-wood');
  assert.equal(s.res.food,180-plan.cost.food);
  cityAct('less-wood');
  assert.equal(s.city.crew.wood,1);
  cityAct('send-iron');
  assert.equal(s.city.shift.key,'wood');
  tick(plan.total-1);
  s.city=JSON.parse(JSON.stringify(s.city));
  assert.ok(cityValid(s.city));
  assert.equal(s.city.orders.wood,0);
  tick(1);
  assert.equal(s.city.shift,null);
  assert.equal(s.city.orders.wood,1);
  assert.ok(Math.abs(s.res.wood-before-plan.reward-production().wood*plan.total/3600000)<1e-8);
  tick(240000);
  assert.equal(s.city.orders.wood,1);
  cityAct('send-wood');
  tick(plan.total);
  assert.equal(cityRank('wood'),1);
  assert.ok(cityOrder('wood').reward>plan.reward);
  assert.equal(cityRank('iron'),0);
`));

test('Offline und kurze Schritte liefern auch bei knappen Vorräten dasselbe Ergebnis', () =>
  run(`
  const scenario=(dt,start,mode,key)=>{
    s=fresh();s.era=1;s.lv.hall=3;
    cityAct('ration-'+mode);
    s.res.food=start;
    cityAct('send-'+key);
    const total=8*3600000;
    for(let ms=0;ms<total;ms+=dt)tick(Math.min(dt,total-ms));
    assert.ok(cityValid(s.city));
    return structuredClone(s);
  };
  for(const [food,mode,key] of [[0,0,'food'],[20,2,'wood'],[180,1,'iron'],[12,2,'food']]){
    const a=scenario(8*3600000,food,mode,key);
    const b=scenario(1901,food,mode,key);
    assert.deepEqual(a.city.orders,b.city.orders);
    assert.equal(a.city.pop,b.city.pop);
    assert.ok(Math.abs(a.city.growth-b.city.growth)<1e-8);
    for(const k of Object.keys(a.res))assert.ok(Math.abs(a.res[k]-b.res[k])<1e-7,k);
  }
`));
