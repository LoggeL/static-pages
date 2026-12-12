import {el,icon,brand,print} from './symbols.js'
import {ids,species} from './species.js'
import {camps} from './terrain.js'
import {BEARS} from './bears.js'
import {Showroom} from './showroom.js'
import {canHunt,gearOf,ranks,markText,tierFor,bounty} from './progression.js'
import {rank,contracts,contractFor} from './expedition.js'
import {fmt,dist,clockText,clamp} from './math.js'
import {createMap} from './cartography.js'
import {fullscreen} from './platform.js'
import {quality,zoneName,maxShots} from './impact.js'
import {homeRegion,respawnWindow} from './animals.js'
import {zoneNames} from './player.js'

const click=(act,key,label,extra='')=>`<button class="item ${extra}" data-action="${act}">${icon(key,21)}<span>${label}</span>${icon('right',17)}</button>`
const square=(act,key,name)=>`<button class="square" title="${name}" aria-label="${name}" data-action="${act}">${icon(key,20)}</button>`
const galleryLink=`<a class="item" href="./Urspur-Dinos.html" target="_blank" rel="noopener">${icon('orbit',22)}<span>Arten in 3D</span>${icon('right',17)}</a>`
const row=(label,value)=>`<div class="detail"><span>${label}</span><b>${value}</b></div>`
const action=(act,text,symbol='right',mode='gold')=>`<button class="primary ${mode}" data-action="${act}">${text}${icon(symbol,21)}</button>`
const pad=n=>String(n).padStart(2,'0')
const controlGroups=[
 ['Bewegung',[['W A S D','Laufen'],['Umschalt','Sprinten'],['C','Ducken oder aufstehen'],['Leertaste','Springen'],['X','Quad rufen oder absteigen'],['Maus','Umsehen'],['Pfeiltasten','Alternativ umsehen']]],
 ['Jagd',[['Linksklick','Kristallprojektil abfeuern'],['Rechtsklick','Anvisieren'],['F / Z','Alternativ schießen oder anvisieren'],['R','Kristalle nachladen'],['Q','Fährten sichtbar machen'],['E','Spur lesen oder Trophäe sichern']]],
 ['Ausrüstung',[['B','Fernglas auf- oder absetzen'],['Mausrad','Vergrößerung ändern'],['E','Im Fernglas markieren'],['M','Karte und Schnellreise'],['J','Feldbuch und Aufträge'],['E','Lager oder Leiter benutzen']]],
 ['Ansicht',[['P','Foto ohne Anzeigen speichern'],['V','Anzeigen ein- oder ausblenden'],['H','Steuerung'],['Esc','Spiel anhalten'],['U','Werkstatt und Upgrades'],['T','Trophäenraum'],['Leertaste','Zeitlupe überspringen']]]
]
function help(){
  return `<div class="helpbody">
  <article class="brief"><b>Am Bernsteinsee</b> Der kleine Hypsilophodon steht vor dir auf dem Weg. Lies seine Spur mit E. Mit B öffnest du das Fernglas und markierst das Tier mit E. Setze das Fernglas mit B ab und schieße per Linksklick. Gehe zum Tier und sichere den Fund mit E. Für Stufe 2 brauchst du ${markText(ranks[1].price)}. Die Grundbelohnung beträgt beim Hypsilophodon eine Marke, beim Deinonychus zwei.</article>
  <div class="helpgrid">${controlGroups.map(([title,list])=>`<div><h3>${title}</h3>${list.map(([k,label])=>`<div><kbd>${k}</kbd>${label}</div>`).join('')}</div>`).join('')}</div>
  <article class="brief"><b>Treffer und Trophäen</b> Mit dem ersten Treffer ins Herz erhältst du „Perfekt“ und zusätzliche Marken. Volle Treffer ergeben „Sauber“. Streifschüsse und schwache Treffer senken die Wertung auf „Einfach“. Du bekommst immer mindestens eine Marke. Mit T kannst du neu gesicherte Funde in der Halle inspizieren und die letzten ${maxShots} Treffer pro Fund in der ursprünglichen Haltung abspielen.</article>
  <p>Der Knall verscheucht Tiere in der Nähe. Überlebt ein Tier oder verfehlst du es knapp, kann es dich angreifen. Schwimmer bleiben im Wasser. Erlegte Tiere treiben an der Oberfläche, bis du mit E die Trophäe sicherst. Nach vier Minuten verfällt ein ungesicherter Fund.</p>
  <p>Dein Kristallgewehr hat fünf Stufen. Die erste erlaubt die Jagd auf Hypsilophodon und Deinonychus. Mit U öffnest du die Werkstatt. Die Trophäen bleiben nach dem Kauf im Trophäenraum (T). In der Werkstatt kannst du über den Namen einer Art ihr Revier markieren. Am Roten Grat lebt ein T. rex. Ein Biss schickt dich zurück ins Lager.</p>
  <p>Mit X steigst du aufs Quad. Steht es zu weit weg, erscheint es bei dir auf festem Boden. W und S fahren vorwärts und rückwärts, A und D lenken und die Leertaste bremst. Mit X steigst du wieder ab. Der Motor kann Dinos aufscheuchen.</p>
  <p>Mit M öffnest du die Karte. Klicke in der Liste unter Schnellreise direkt auf den Namen eines Lagers. Alle fünf Lager sind von Anfang an erreichbar. Ein Klick auf ein Zelt in der Karte bietet zusätzlich einen Wegpunkt an.</p>
  <p>Im Modus Jagd erlegst du Dinosaurier. Im Modus Stasis bleiben sie 90 Sekunden betäubt. Du nimmst eine Probe und lässt sie frei. Dein Spielstand wird in diesem Browser gespeichert.</p>
  <p>Auf dem Touchscreen bewegst du dich links und drehst die Sicht rechts. Das Blitzsymbol feuert einen Kristall ab. Mit dem Quad-Symbol steigst du auf oder ab. Bei fehlender Maussperre kannst du die Kamera mit gedrückter Maustaste ziehen und mit F schießen. Die Leertaste überspringt Kamerafahrten.</p>
  </div>`
}
function section(title,body,kicker='Nebeltal',extra=''){
  return `<div class="shade"><section class="pane ${extra}">
    <header class="paneHead"><div><small class="kicker">${kicker}</small><h2>${title}</h2></div>${square('back','close','Schließen')}</header>
    <div class="scrollArea">${body}</div>
  </section></div>`
}
export class Menus{
  constructor(g){
    this.g=g;this.layer=el('overlay')
    this.tab='Arten';this.id='hypsi';this.campFocus=null;this.clearPrompt=false
    this.layer.addEventListener('click',e=>{
      const room=e.target.closest('button[data-room]')
      if(room){e.preventDefault();this.g.room?.act(room.dataset.room);return}
      const button=e.target.closest('[data-action]')
      if(button){e.preventDefault();this.click(button.dataset.action)}
    })
    this.layer.addEventListener('input',e=>this.setting(e.target))
    window.addEventListener('resize',()=>{if(this.g.mode==='map')this.drawMap()})
  }
  click(key){
    const g=this.g,{p,s}=g
    g.sound.start()
    g.sound.play('click')
    const [cmd,arg]=key.split(':')
    switch(cmd){
      case 'start':g.begin();break
      case 'cutresume':g.resume();break
      case 'cutskip':g.resume();g.endFilm(true);break
      case 'cinema':s.cinema=arg;g.data.save();this.draw(true);break
      case 'inspect':
      case 'hall':this.inspect=cmd==='inspect';this.requested=arg==null?null:Number(arg);g.menu('hall');break
      case 'find':g.findSpecies(arg);break
      case 'resume':g.resume();break
      case 'back':g.back();break
      case 'home':g.menu('home');break
      case 'open':g.menu(arg);break
      case 'mute':s.volume=s.volume===0?this.oldVolume||.61:(this.oldVolume=s.volume,0);g.applySettings();this.draw();break
      case 'full':fullscreen();break
      case 'mode':s.mode=arg;g.applySettings();this.draw();break
      case 'check':s[arg]=!s[arg];g.applySettings();this.draw(true);break
      case 'quality':s.quality=Number(arg);s.auto=false;g.applySettings();this.draw(true);break
      case 'auto':s.auto=true;s.quality=2;g.applySettings();this.draw(true);break
      case 'species':this.id=arg;this.draw(true);break
      case 'tab':this.tab=arg;this.draw();break
      case 'selectCamp':this.selectCamp(+arg);break
      case 'travel':g.travel(Number(arg));break
      case 'rest':g.rest(Number(arg));break
      case 'return':g.returnToCamp();break
      case 'marker':{const c=camps[+arg];g.waypoint({x:c.x,z:c.z});this.campFocus=null;this.drawMap();break}
      case 'erase':g.waypoint(null);this.campFocus=null;this.drawMap();break
      case 'mapreset':this.map.reset();this.drawMap();break
      case 'resetprompt':this.clearPrompt=true;this.draw();break
      case 'cancel':this.clearPrompt=false;this.draw();break
      case 'reset':this.clearPrompt=false;g.fresh();break
      case 'summon':g.encounter();break
      case 'gameMode':g.menu('settings');break
    }
  }
  setting(input){
    const k=input.dataset.value
    if(!k)return
    this.g.s[k]=Number(input.value)
    const display=el('value-'+k)
    display.textContent=this.formatted(k)
    this.g.applySettings()
  }
  formatted(k){
    const v=this.g.s[k]
    if(k==='fov')return v+'°'
    if(k==='motion')return v+' %'
    if(k==='sensitivity')return String(v.toFixed(2)).replace('.',',')+' ×'
    return Math.round(v*100)+' %'
  }
  settings(){
    const g=this.g,s=g.s
    if(this.clearPrompt)return section('Fortschritt löschen?',`<div class="warning">Alle Trophäen, Sichtungen und entdeckten Lager dieses Spielstands gehen verloren. Die Einstellungen bleiben erhalten.</div><div class="actions">${action('cancel','Zurück','left','ghost')}${action('reset','Fortschritt löschen','close')}</div>`,'Neues Spiel','compact')
    const range=(k,title,from,to,step)=>`<label class="setting"><span>${title}</span><input aria-label="${title}" data-value="${k}" type="range" min="${from}" max="${to}" step="${step}" value="${s[k]}"><output id="value-${k}">${this.formatted(k)}</output></label>`
    const check=(k,title)=>`<button class="check setting" data-action="check:${k}"><span>${title}</span><i class="${s[k]?'on':''}"></i></button>`
    return section('Einstellungen',`<div class="settings">
    <h3>Spielmodus</h3>
    <div class="choose">${[['hunt','Jagd'],['stasis','Stasis']].map(([m,name])=>`<button data-action="mode:${m}" class="${s.mode===m?'on':''}">${icon(m==='hunt'?'cross':'stasis')}${name}</button>`).join('')}</div>
    <p>${s.mode==='hunt'?'Du hast vier Minuten Spielzeit, um die Trophäe mit E zu sichern. Danach kehrt ein neues Tier ins Revier zurück. In der Werkstatt tauschst du Marken gegen Upgrades ein.':'Die Kristalle betäuben Dinos. Du hast 90 Sekunden, um eine Probe zu nehmen.'}</p>
    <h3>Zeitlupe und Röntgenansicht</h3>
    <div class="choose">${[['epic','Episch'],['all','Immer'],['off','Aus']].map(([value,label])=>`<button data-action="cinema:${value}" class="${s.cinema===value?'on':''}">${label}</button>`).join('')}</div>
    <p>„Episch“ zeigt die Zeitlupe bei der ersten Jagd auf eine Art, bei seltenen Tieren, beim T. rex, bei Herztreffern, bei weiten Treffern und bei einer unbemerkten Jagd mit gelesener Fährte. „Immer“ zeigt jeden Abschuss im Jagdmodus.</p>
    ${check('frights','T. rex · Schreckmoment beim Biss')}
    <h3>Grafik</h3>
    <div class="choose">${['Automatisch','Sparsam','Mittel','Hoch'].map((name,i)=>`<button class="${i===0?s.auto?'on':'':!s.auto&&s.quality===i-1?'on':''}" data-action="${i===0?'auto':'quality:'+(i-1)}">${name}</button>`).join('')}</div>
    ${range('fov','Sichtfeld',52,91,1)}${range('motion','Kamerabewegung',0,100,1)}
    ${check('hud','Spielanzeigen')}${check('tips','Hinweise zur Pirsch')}
    <h3>Steuerung und Ton</h3>
    ${range('sensitivity','Empfindlichkeit',.25,2.4,.05)}${check('invert','Vertikale Sicht umkehren')}
    ${range('volume','Lautstärke',0,1,.01)}${range('music','Musik',0,1,.01)}
    <div class="dataControls"><p>${g.data.storage?'Dein Spielstand mit Position, Trophäen, Herden und Upgrades wird lokal in diesem Browser gespeichert.':'Dein Browser erlaubt hier keine dauerhafte Speicherung. Dein Fortschritt gilt für diese Sitzung.'}</p>
    ${g.p.saved?'<button data-action="resetprompt" class="erase">Spielstand zurücksetzen</button>':''}</div>
    </div>`,'Urspur','config')
  }
  home(){
    const g=this.g,{p,s}=g
    return `<div class="slope"></div><div class="mainFrame">
    <div class="corner">${square('mute',s.volume?'sound':'mute',s.volume?'Stumm schalten':'Ton einschalten')}${square('open:settings','settings','Einstellungen')}${square('full','full','Vollbild')}</div>
    <div class="titleblock">
      <div class="titleMark">${print}<span>Jagd im Nebeltal</span><i></i></div>
      <h1 class="wordmark">Urspur</h1>
      <div class="landingList">
        ${action('start',p.saved?'Weiterspielen':s.mode==='hunt'?'Jagd beginnen':'Expedition starten')}
        ${galleryLink}
        <div class="doubleItem">${click('open:shop','settings','Werkstatt')}${click('hall','cup','Trophäen')}</div>
        ${click('open:journal','book','Feldbuch')}
        ${click('open:help','keys','Steuerung')}
      </div>
    </div>
    <div class="homeBase">
      <button data-action="gameMode" class="badgeLink">${icon(s.mode==='hunt'?'cross':'stasis',18)}<span>Modus <b>${s.mode==='hunt'?'Jagd':'Stasis'}</b></span>${icon('down',14)}</button>
      <div class="reserve">${icon('mountain',24)}<span>Bernsteinsee</span><i></i>${icon('sun',17)} 07:25</div>
    </div></div>`
  }
  paused(){
    const g=this.g
    return `<div class="slope pauseShade"></div><div class="mainFrame">
      <div class="corner">${square('mute',g.s.volume?'sound':'mute','Ton')}${square('full','full','Vollbild')}</div>
      <div class="titleblock paused"><div class="titleMark">${print}<span>Nebeltal</span><i></i></div><h2>Pause</h2>
      <div class="landingList">${action('resume','Weiterspielen')}${click('open:map','map','Karte')}<div class="doubleItem">${click('open:shop','settings','Werkstatt')}${click('hall','cup','Trophäen')}</div>${click('open:journal','book','Feldbuch')}${click('open:help','keys','Steuerung')}${click('open:settings','settings','Einstellungen')}${click('home','exit','Zum Hauptmenü')}</div></div></div>`
  }
  fieldbook(){
    const {g}=this,p=g.p
    const tabs=['Arten','Aufträge','Trophäen','Gummibären']
    let body=''
    if(this.tab==='Arten'){
      const id=this.id,s=species[id],r=p.records[id]
      const local=g.herd.animals.filter(a=>a.kind===id).sort((a,b)=>dist(g.player,a.home)-dist(g.player,b.home))
      const region=homeRegion(local[0]),within=local.filter(a=>homeRegion(a)===region)
      const [earliest,latest]=respawnWindow(local[0])
      const waiting=within.filter(a=>a.state==='hidden')
      const comeback=waiting.length?Math.ceil(Math.min(...waiting.map(a=>a.remaining))):null
      body=`<div class="fieldgrid">
        <div class="fieldlist">${ids.map(k=>`<button data-action="species:${k}" class="${k===id?'on':''}"><img src="${g.thumbs.get(k)}" alt=""><span>${species[k].short}</span>${p.records[k].count?icon('medal',18):p.seen.includes(k)?icon('eye',18):''}</button>`).join('')}</div>
        <div class="calldata">
          <div class="animalheading"><div><small class="kicker">${s.type} · Stufe ${tierFor(id)}</small><h3>${s.name}</h3></div><a href="Urspur-Dinos.html#${id}" target="_blank" rel="noopener" class="mini">${icon('orbit')} 3D</a></div>
          <div class="paperpic"><img alt="${s.name}" src="${g.thumbs.get(id)}"></div>
          <p>${s.tip}</p>
          <div class="huntRoute"><span>${icon(canHunt(p,id)?'check':'lock',16)}${canHunt(p,id)?'Freigeschaltet':'Ab Stufe '+tierFor(id)} · ${markText(bounty(id))} Grundwert</span>${g.playing?`<button data-action="find:${id}" class="mini">${icon('pin',17)} Revier markieren</button>`:''}</div>
          ${row('Lebensraum',s.range)}
          ${g.playing?`<div class="territory">${row('Nächstes Revier',zoneNames[region])}${row('Rückkehr nach Fund',earliest+' bis '+latest+' s')}${comeback?row('Nächste Rückkehr','in '+comeback+' s Spielzeit'):''}</div>`:''}
          ${row('Trophäen',fmt(r.count))}${row('Bestwertung',r.best?fmt(r.best)+' Pkt.':'Noch offen')}${row('Größte Distanz',r.distance?r.distance+' m':'Noch offen')}
        </div></div>`
    }else if(this.tab==='Aufträge'){
      body=`<div class="tasks">${contracts.map(c=>{
        const done=p.rewards.includes(c.id),val=clamp(c.value(p),0,c.goal)
        return `<article class="${done?'good':''}"><div class="taskIcon">${icon(done?'check':'flag',23)}</div><div><h3>${c.name}</h3><p>${c.text}</p></div><b>${val} / ${c.goal}</b><small>+${fmt(c.bonus)} Pkt.</small></article>`
      }).join('')}</div>`
    }else if(this.tab==='Trophäen'){
      body=`<div class="bookShelf">${action('hall','Trophäenraum','cup')}${action('open:shop','Werkstatt','settings','ghost')}</div><div class="bookstats">${row('Trophäen',fmt(p.total))}${row('Guthaben',markText(p.marks))}${row('Schüsse',fmt(p.shots))}${row('Epische Treffer',fmt(p.epic))}${row('Trefferquote',p.shots?Math.round(p.hits/p.shots*100)+' %':'0 %')}${row('Unterwegs',((p.walked+p.driven)/1000).toFixed(2).replace('.',',')+' km')}</div>
        ${p.trophies.length?`<div class="trophylog">${p.trophies.map((item,k)=>`<article data-action="hall:${k}" title="In der Halle ansehen">
          <img alt="" src="${g.thumbs.get(item.kind)}"><div><h3>${species[item.kind].name}${item.rare?' · Selten':''}</h3><p>${item.shots?quality(item)+' · '+zoneName(item.shots.at(-1))+' · ':''}${item.place}, ${item.time} Uhr · ${item.range} m · ${fmt(item.mass)} kg · ${item.lethal?'Jagd':'Stasis'} · +${markText(item.reward)}</p></div><span class="stars">${'★'.repeat(item.tier)}</span><b>${fmt(item.score)} Pkt.</b>
        </article>`).join('')}</div>`:`<div class="empty">${icon('medal',46)}<h3>Deine erste Trophäe</h3><p>Gehe nach dem Treffer bis zum Dino. Drücke E, um die Trophäe in dein Feldbuch zu übernehmen.</p></div>`}`
    }else{
      body=`<article class="brief"><b>Seltene Begegnung</b> Die Gummibärenbande jagt mit der RPG-7 in ihrer eigenen Bonbonversion. Ihre Sternenraketen machen Dinos kurz benommen. Schau dir jeden Bären kurz an, um ihn hier einzutragen.</article>
        <div class="beargrid">${BEARS.map(b=>`<article class="${p.bears.includes(b.id)?'seen':''}" style="--bear:${b.color}"><div>${g.bearPicture(b.id)}</div><section><h3>${b.name}</h3><p>${p.bears.includes(b.id)?b.description:'Noch nicht gesehen'}</p></section></article>`).join('')}</div>
        ${p.bears.length===6&&g.playing?`<div class="actions">${action('summon','Bande rufen','spark')}</div>`:''}`
    }
    return section('Feldbuch',`<div class="tabrow">${tabs.map(t=>`<button data-action="tab:${t}" class="${this.tab===t?'on':''}">${t}</button>`).join('')}</div>${body}`,rank(p)+' · '+fmt(p.score)+' Punkte','journal')
  }
  atlas(){
    return section('Reservatskarte',`<div class="carto"><div><canvas id="chart" aria-label="Karte des Nebeltals"></canvas></div><aside id="mapAside"></aside></div>`,'Nebeltal · 1 km²','atlas')
  }
  selectCamp(index){this.campFocus=index;this.drawMap();el('mapAside')?.querySelector('.markerDetail')?.scrollIntoView({block:'nearest'})}
  drawMap(){
    if(!el('chart'))return
    const g=this.g,{p,player}=g
    const c=this.campFocus===null?null:camps[this.campFocus],seen=p.unlocked.includes(this.campFocus)
    this.map.draw({player,wind:g.wind,unlocked:p.unlocked,waypoint:p.waypoint,markers:g.mapMarkers(),time:g.t})
    const hover=c?`<div class="markerDetail"><h3>${c.name}</h3>
      <p>${Math.round(dist(c,player))} m · ${seen?'Entdeckt':'Noch unentdeckt'}</p>
      ${action('travel:'+this.campFocus,'Hierher reisen','right')}${action('marker:'+this.campFocus,'Wegpunkt setzen','pin','ghost')}</div>`:
      p.waypoint?`<div class="markerDetail"><h3>Wegpunkt</h3><p>${Math.round(dist(p.waypoint,player))} m entfernt</p>${action('erase','Markierung löschen','close','ghost')}</div>`:
        '<p>Ein Klick auf den Lagernamen bringt dich direkt dorthin. Ein Klick in die Karte setzt einen Wegpunkt.</p>'
    el('mapAside').innerHTML=`<div class="maptop"><small class="kicker">Schnellreise</small>${square('mapreset','back','Zoom zurücksetzen')}</div>
      <div class="campList">${camps.map((item,k)=>`<button data-action="travel:${k}" title="Nach ${item.name} reisen" aria-label="Nach ${item.name} reisen" class="${k===this.campFocus?'on':''}">${icon('camp',17)}<span>${item.name}</span><small>${Math.round(dist(player,item))} m</small>${icon('right',17)}</button>`).join('')}</div>
      ${hover}<p class="fine">${p.unlocked.length} von 5 Lagern besucht · Ziehen verschiebt die Karte. Mit dem Mausrad zoomst du.</p>`
  }
  trophy(){
    const g=this.g,o=g.lastTrophy,kind=o.kind,next=ranks[g.p.level]
    const due=next?next.price-g.p.marks:0,ratio=next?clamp(g.p.marks/next.price):1
    const progress=next?`<div class="nextRank"><div><span>Stufe ${g.p.level+1} · ${next.name}</span><b>${due>0?'Noch '+markText(due):'Upgrade verfügbar'}</b></div><i><em style="width:${100*ratio}%"></em></i></div>`:''
    return section(species[kind].name,`<div class="paperpic"><img alt="" src="${g.thumbs.get(kind)}"><span class="stars">${'★'.repeat(o.tier)}</span></div>
      <div class="resultScore">+${fmt(o.score)} <small>Punkte</small></div>
      ${o.shots?`<button class="viewReport" data-action="inspect:0">${icon('rig',20)}<span><b>${quality(o)} · ${zoneName(o.shots.at(-1))}</b>Treffer inspizieren</span>${icon('right',18)}</button>`:''}
      ${row('Ort',o.place+' · '+o.time+' Uhr')}${row('Distanz',o.range+' m')}${row('Gewicht',fmt(o.mass)+' kg')}${row('Schüsse',o.pulses)}${row('Trophäenmarken','+'+o.reward+' · Guthaben '+g.p.marks)}
      ${o.quiet?row('Pirsch','Unentdeckt'):''}${o.tracked?row('Fährte','Gelesen'):''}
      <div class="bookShelf resultActions">${action('hall:0','Ansehen','cup','ghost')}${action('open:shop','Werkstatt','settings','ghost')}</div>
      ${progress}
      <div class="actions">${action('resume','Weiterspielen')}</div>`,
      (o.lethal?'Trophäe gesichert':'Probe gesichert')+(o.rare?' · Selten':'')+(o.newBest?' · Persönlicher Rekord':''),'compact trophy')
  }
  camp(){
    const {g}=this,index=g.camp,c=camps[index]
    return section(c.name,`<p>Beim Rasten erholst du dich vollständig. Die Herden ziehen weiter. Sichere offene Funde, bevor du rastest.</p>
      <div class="restList">${[[7.43,'Morgen'],[12.5,'Mittag'],[17.11,'Abend'],[22,'Nacht']].map(([time,label])=>`<button data-action="rest:${time}">${icon(time===22?'moon':'sun',23)}<span>${label}</span><b>${clockText(time)}</b></button>`).join('')}</div>
      ${action('open:map','Schnellreise','map','ghost')}`,'Lager · '+clockText(g.p.hour),'compact campPane')
  }
  draw(keepScroll=false){
    const {g}=this
    this.layer.hidden=g.mode==='play'
    this.map?.dispose();this.map=null
    const before=keepScroll?this.layer.querySelector('.scrollArea')?.scrollTop:0
    if(g.mode==='hall'||g.mode==='shop'){
      if(!g.room)g.room=new Showroom(g)
      this.layer.innerHTML=g.room.open(g.mode,this.requested,this.inspect)
      this.inspect=false
      this.requested=null;g.room.link()
      return
    }
    const views={
      filmPause:()=>section('Zeitlupe pausiert',`<div class="actions">${action('cutresume','Fortsetzen','play')}${action('cutskip','Überspringen','more','ghost')}</div>`,'Urspur','compact'),
      home:()=>this.home(),pause:()=>this.paused(),settings:()=>this.settings(),help:()=>section('Steuerung',help(),'Urspur','guide'),
      journal:()=>this.fieldbook(),map:()=>this.atlas(),trophy:()=>this.trophy(),camp:()=>this.camp(),
      down:()=>section('Außer Gefecht',`<div class="warning">${species[g.attacker]?.name||'Ein Dinosaurier'} hat dich erwischt. Deine bisherigen Trophäen bleiben erhalten.</div>${action('return','Zurück ins Lager','camp')}`,'Nebeltal','compact failPanel')
    }
    this.layer.innerHTML=views[g.mode]?.()||''
    if(before){const frame=this.layer.querySelector('.scrollArea');if(frame)frame.scrollTop=before}
    if(g.mode==='map'){
      this.map=createMap(el('chart'),{onCamp:k=>this.selectCamp(k),onWaypoint:point=>{this.campFocus=null;g.waypoint(point);this.drawMap()}})
      this.drawMap()
    }
  }
}
