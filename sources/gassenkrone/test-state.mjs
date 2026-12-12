import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Der Test lädt die echte Simulation einschließlich Stadt, Forschung,
// Bauviertel und Truppen, aber keine Browser- oder Zeichenfunktionen.
const code = ['city', 'plots', 'eras', 'state', 'combat']
  .map((file) => readFileSync(new URL('./src/' + file + '.js', import.meta.url), 'utf8'))
  .join('\n');

function run(body, storage = new Map()) {
  const silent = () => {};
  return new Function(
    'assert',
    'matchMedia',
    'localStorage',
    'notify',
    'chime',
    'showResult',
    'openPanel',
    code + '\n' + body,
  )(
    assert,
    () => ({ matches: false }),
    { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    silent,
    silent,
    silent,
    silent,
  );
}

test('Import der alten Siedlung legt eine getrennte Partie an', () => {
  const old = run(`
  const {city,era,tech,plots,...v1}=blank();
  v1.name='Felis';
  v1.version=1;
  v1.claimed=[0,1,2,4,11];
  v1.owned=[1,3,0];
  v1.lv={hall:5,wood:4,farm:3,smith:4,pub:5,barracks:5};
  v1.army=[7,2,4];
  v1.job={id:'farm',start:v1.last,end:v1.last+18000};
  v1.res.wood=738;
  return v1;
 `);
  const storage = new Map([['gassenkrone.1', JSON.stringify(old)]]);
  const migrated = run(
    `
  assert.ok(canSave);
  assert.equal(s.version,2);
  assert.equal(s.era,0);
  assert.equal(cityPop(),6);
  assert.equal(s.name,'Felis');
  assert.equal(s.lv.hall,5);
  assert.equal(canUpgrade('hall'),false);
  assert.equal(s.res.wood,738);
  assert.deepEqual(s.army,[7,2,4]);
  assert.deepEqual(s.claimed,[0,1,2,4,11]);
  assert.equal(advance(s.last+18000),true);
  assert.equal(s.lv.farm,4);
  save();
  return s;
 `,
    storage,
  );
  assert.equal(storage.get('gassenkrone.1'), JSON.stringify(old));
  assert.deepEqual(JSON.parse(storage.get('gassenkrone.2')), migrated);
  assert.deepEqual(run('return s;', storage), migrated);
});

test('Defekte Spielstände werden nicht überschrieben', () => {
  const storage = new Map([['gassenkrone.2', '{unleserlich']]);
  run(
    `
  assert.equal(canSave,false);
  save();
  for(const field of ['city','plots','tech']) assert.throws(()=>verified({...blank(),[field]:{}}));
  assert.throws(()=>verified({...blank(),era:4}));
  assert.throws(()=>verified({...blank(),claimed:[1,1]}));
  const malformed=blank();malformed.stats.hunts=.5;
  assert.throws(()=>verified(malformed));
 `,
    storage,
  );
  assert.equal(storage.get('gassenkrone.2'), '{unleserlich');
});

test('Namen, Limits und Torstärke wechseln mit der Siedlung', () =>
  run(`
 const starts=['Stammeshütte','Ratshaus','Fürstenhalle','Haupthaus'];
 const materials=['Feuerstein','Bronze','Eisen','Eisen'];
 const finds=['Muschel','Tongefäß','Krug','Pfandflasche'];
 const hp=[];
 for(let era=0;era<4;era++){
  s.era=era; s.lv.hall=1;
  assert.equal(eraCap(),2*(era+1));
  assert.equal(buildLimit('wood'),2);
  assert.equal(buildings.hall.name,starts[era]);
  assert.equal(goods.iron,materials[era]);
  assert.equal(fundName(),finds[era]);
  for(let type=0;type<3;type++)assert.equal(soldiers[type].name,unitName(type,era));
  s.lv.hall=eraCap()-1;
  assert.ok(canUpgrade('hall'));
  s.lv.hall++;s.lv.wood=eraCap();
  assert.ok(!canUpgrade('hall')&&!canUpgrade('wood'));
  assert.ok(buildings.hall.effect(s.lv.hall).includes(String(gateHealth())));
  hp.push(gateHealth());
 }
 assert.equal(new Set(hp).size,4);
 assert.deepEqual(places.map(p=>p.era),[0,0,1,1,2,2,3]);
 for(let i=0;i<places.length;i++){
  assert.equal(nextPlace(),i);
  s.owned.push(i);
  assert.ok(spoils(i).wood>0);
 }
 assert.equal(nextPlace(),-1);
 assert.equal(production().gem,3);
`));

test('Grundausbau, Arbeiter, Forschungsabschluss und Bauviertel werden zeitgenau verrechnet', () =>
  run(`
 const first=production().wood;
 const time=timeBuild('hall');
 cityAct('more-build');
 assert.ok(timeBuild('hall')<time);
 cityAct('send-wood');
 eraAct('learn-1');
 s.plots.queue.push({site:0,type:'wood',lv:1,left:6000});
 s.job={id:'wood',start:s.last,end:s.last+11000};
 const start=structuredClone(s);
 const hour=3600000;
 assert.ok(advance(s.last+hour));
 assert.equal(plotsCount(),1);
 assert.ok(cityPlotBonus('wood')>0&&techBonus('wood')>0);
 assert.equal(s.lv.wood,2);
 assert.equal(s.city.orders.wood,1);
 assert.ok(production().wood>first);
 const expected=structuredClone(s);
 assert.deepEqual(verified(JSON.parse(JSON.stringify(s))),s);
 s=structuredClone(start);
 for(let i=0;i<3600;i++)advance(s.last+1000);
 for(const k of resources)assert.ok(Math.abs(s.res[k]-expected.res[k])<.0001,k+' über eine Stunde');
 assert.equal(cityPop(),expected.city.pop);
 s=structuredClone(start); advance(s.last+8*hour);
 const cap=structuredClone(s.res);
 s=structuredClone(start); advance(s.last+24*hour);
 assert.deepEqual(s.res,cap);
 assert.equal(advance(s.last),false);
`));

test('Ein erster Aufstieg gelingt mit der Startwirtschaft und gespielten Zielen', () =>
  run(`
 const put=id=>{
   const quest=activeQuests().find(q=>q.id===id);
   assert.ok(quest&&quest.val===quest.goal);
   gain(quest.reward);
   s.claimed.push(id);
 };
 const build=id=>{
  assert.ok(canUpgrade(id)&&pay(costBuild(id)));
  s.job={id,start:s.last,end:s.last+timeBuild(id)*1000};
  advance(s.job.end);
 };
 assert.ok(!eraProgress().ready);
 build('wood');put(0);
 build('hall');
 cityAct('invite');
 assert.equal(cityPop(),8);
 for(const t of ['learn-1','learn-2']){
  eraAct(t);
  assert.ok(s.tech.project);
  advance(s.last+eraNextMs());
 }
 assert.ok(!eraProgress().ready);
 gain(spoils(0));s.owned.push(0);
 assert.ok(eraProgress().ready);
 eraAct('advance');
 assert.equal(s.era,1);
 assert.equal(eraCap(),4);
 assert.ok(canUpgrade('wood'));
 assert.equal(eraResearchCount(0),2);
 assert.equal(eraProgress().ready,false);
`));

test('Alle Aufträge lassen sich in der vorgesehenen Reihenfolge abschließen', () =>
  run(`
 s.era=3;
 s.city.pop=16;
 s.owned=places.map((_,i)=>i);
 s.tech.done=Array.from({length:9},(_,i)=>i);
 s.plots.lots=Array.from({length:8},()=>({type:'housing',lv:1}));
 s.stats={found:10,sold:10,hired:3,hunts:3};
 s.lv.hall=s.lv.wood=2;
 s.gear=[1,1,0];s.army[2]=1;s.clan=0;
 const claimed=new Set();
 for(let i=0;i<questList.length;i++){
  const q=activeQuests()[0];
  assert.ok(q&&!claimed.has(q.id));
  assert.equal(q.val,q.goal,q.name);
  assert.equal(typeof q.txt,'string');
  assert.ok(q.go);
  claimed.add(q.id);
  s.claimed.push(q.id);
 }
 assert.equal(activeQuests().length,0);
 assert.equal(s.claimed.at(-1),12);
`));

test('Der Runenwald bleibt auch nach vielen Kämpfen spielbar', () =>
  run(`
 s.era=3;s.lvl=22;s.stats.hunts=3002;s.gear=[5,4,3];
 s.hp=maxHp();
 const m=enemy();
 assert.ok(m.max<=520&&m.reward.wood>0);
 s.hunt={hp:m.max,max:m.max,focus:0,turn:0,counter:0,msg:''};
 for(let i=0;i<32&&s.hunt;i++){
   const h=s.hunt;
   hunting(h.turn%3===1?'guard':h.focus>=2?'ult':'hit');
 }
 assert.equal(s.stats.hunts,3003);
`));

test('Kampagne vom Startvorrat bis zum Splittergrat ohne Tagesschatz oder geschenkte Ressourcen', () =>
  run(`
  let detail='';
  const wait = ms => advance(s.last+ms);
  // Bestätigt die jeweils erfüllten Aufträge, wie der Menüknopf "Abholen".
  function claim(){
    let q;
    while ((q=activeQuests().find(v=>v.val===v.goal))) {
      s.claimed.push(q.id);
      gain(q.reward);
    }
    assert.ok(resources.every(k=>s.res[k]>=0));
  }
  function build(id) {
    assert.ok(canUpgrade(id) && pay(costBuild(id)),id);
    s.job={id,start:s.last,end:s.last+timeBuild(id)*1000};
    wait(s.job.end-s.last);
    claim();
  }
  function learn(id) {
    eraAct('learn-'+id);
    assert.equal(s.tech.project?.id,id);
    wait(eraNextMs());
    claim();
  }
  function lot(i,type) {
    plotsAct('pick.'+i+'.'+type);
    plotsAct('build.'+i+'.'+type);
    assert.ok(s.plots.queue.length);
    wait(plotsNextMs());
    claim();
  }
  function recruit(i) {
    const unit=soldiers[i];
    assert.ok(s.lv.barracks>=unit.need && sum(s.army)<armyMax() && pay(unit.price));
    s.army[i]++;
    s.stats.hired++;
    gain({xp:8});
    claim();
  }
  function collect() {
    assert.ok(s.energy>=6);
    s.energy-=6;
    s.stats.found+=5;
    s.stats.sold+=5;
    gain({gold:5*bottlePrice(),xp:25});
    wait(5000);
    claim();
  }
  function hunt() {
    assert.ok(s.energy>=10 && s.hp>=10);
    s.energy-=10;
    s.hp=Math.floor(s.hp);
    const m=enemy(),before=s.stats.hunts;
    s.hunt={hp:m.max,max:m.max,focus:0,turn:0,counter:0,msg:''};
    for(let i=0;i<40&&s.hunt;i++){
      const h=s.hunt;
      hunting(h.turn%3===1?'guard':h.focus>=2?'ult':'hit');
      wait(1000);
    }
    assert.equal(s.stats.hunts,before+1);
    claim();
  }
  function equip(i) {
    assert.ok(s.gear[i]<s.lv.smith*2 && pay(costGear(i)));
    s.gear[i]++;
    gain({xp:16});
    claim();
  }
  function fight(id) {
    assert.equal(nextPlace(),id);
    assert.ok(places[id].req.every(neighbor=>s.owned.includes(neighbor)));
    b=battleState(id);
    for(let tick=0;tick<60*151&&!b.done;tick++){
      if(tick%94===0){
        cast();
        rush();
        const type=[0,2,1].find(j=>deployed(j)===0&&canDeploy(j))??[1,2,0].find(canDeploy);
        if(type!==undefined)deploy(type);
      }
      simulate(1/60);
    }
    assert.ok(b.done&&b.gates[1].hp<=0&&b.gates[0].hp>0,places[id].name);
    wait(Math.ceil(b.time)*1000);
    gain(spoils(id));
    s.owned.push(id);
    claim();
  }
  function ascend() {
    const era=s.era;
    assert.ok(eraProgress().ready,JSON.stringify(eraProgress()));
    eraAct('advance');
    assert.equal(s.era,era+1);
    claim();
  }
  function invite(target) {
    while(cityPop()<target){
      const pop=cityPop();
      cityAct('invite');
      assert.ok(cityPop()>pop);
      claim();
    }
  }

  build('wood'); collect(); recruit(0); recruit(1);
  lot(0,'wood'); learn(1); learn(2); hunt();
  build('hall'); invite(8); fight(0);
  equip(0); equip(1); ascend();

  s.clan=1; claim(); collect();
  lot(4,'food'); lot(6,'housing');
  build('barracks'); recruit(2); hunt(); hunt(); fight(1);
  build('hall'); build('hall'); invite(12);
  learn(8); learn(11); learn(7); fight(2); ascend();

  lot(1,'mood'); lot(2,'iron');
  build('barracks'); recruit(0); recruit(1); recruit(2);
  fight(3); hunt(); hunt(); hunt();
  build('hall'); build('hall'); invite(16);
  learn(14); learn(17); learn(12); learn(13); fight(4); ascend();

  fight(5); fight(6);
  assert.equal(s.era,3);
  assert.equal(s.owned.length,7);
  assert.equal(s.claimed.length,questList.length);
  assert.equal(nextPlace(),-1);
  assert.deepEqual(verified(JSON.parse(JSON.stringify(s))),s);
`));
