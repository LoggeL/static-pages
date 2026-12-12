import {el,icon,brand,print} from './symbols.js'
import {ids,species} from './species.js'
import {camps} from './terrain.js'
import {BEARS} from './bears.js'
import {rank,contracts,contractFor} from './expedition.js'
import {fmt,dist,clockText,clamp} from './math.js'
import {createMap} from './cartography.js'
import {fullscreen} from './platform.js'

const click=(act,key,label,extra='')=>`<button class="item ${extra}" data-action="${act}">${icon(key,21)}<span>${label}</span>${icon('right',17)}</button>`
const square=(act,key,name)=>`<button class="square" title="${name}" aria-label="${name}" data-action="${act}">${icon(key,20)}</button>`
const galleryLink=`<a class="item" href="./Urspur-Dinos.html" target="_blank" rel="noopener">${icon('orbit',22)}<span>Dinosaurier in 3D</span>${icon('right',17)}</a>`
const row=(label,value)=>`<div class="detail"><span>${label}</span><b>${value}</b></div>`
const action=(act,text,symbol='right',mode='gold')=>`<button class="primary ${mode}" data-action="${act}">${text}${icon(symbol,21)}</button>`
const pad=n=>String(n).padStart(2,'0')
const controlGroups=[
 ['Bewegung',[['W A S D','Laufen'],['Umschalt','Sprinten'],['C','Ducken oder aufstehen'],['Leertaste','Springen'],['Maus','Umsehen'],['Pfeiltasten','Alternativ umsehen']]],
 ['Jagd',[['Linksklick','Puls laden, zum Schießen loslassen'],['Rechtsklick','Anvisieren'],['F / Z','Alternativ laden oder anvisieren'],['R','Energie auffüllen'],['Q','Fährten sichtbar machen'],['E','Spur lesen oder Trophäe sichern']]],
 ['Ausrüstung',[['B','Fernglas auf- oder absetzen'],['Mausrad','Vergrößerung ändern'],['E','Im Fernglas markieren'],['M','Karte und Schnellreise'],['J','Feldbuch und Aufträge'],['E','Lager oder Leiter benutzen']]],
 ['Ansicht',[['P','Foto ohne Anzeigen speichern'],['V','Anzeigen ein- oder ausblenden'],['H','Steuerung'],['Esc','Spiel anhalten'],['1 / 2','Projektor oder Fernglas'],['+ / −','Fernglas vergrößern oder verkleinern']]]
]
function help(){
  return `<div class="helpbody">
  <article class="brief"><b>Am Bernsteinsee</b> Vor dir führt eine Spur zum Triceratops. Drücke Q, dann E in der Nähe eines Abdrucks. Mit B holst du das Tier ins Fernglas. Nimm das Glas wieder herunter, visiere den Dino an und halte die linke Maustaste, bis der Ring voll ist. Lass los. Sichere deinen Fund aus der Nähe mit E.</article>
  <div class="helpgrid">${controlGroups.map(([title,list])=>`<div><h3>${title}</h3>${list.map(([k,label])=>`<div><kbd>${k}</kbd>${label}</div>`).join('')}</div>`).join('')}</div>
  <article class="brief"><b>Gegenangriff</b> Bei einem knappen Fehlschuss oder einem Treffer, den er überlebt, greift der Dino an. Sprinten kostet Ausdauer. In einem Lager kannst du dich erholen. Ein abgeschlossener Auftrag bringt Zusatzpunkte.</article>
  <p>Mit M öffnest du die Karte. Klicke in der Liste unter Schnellreise direkt auf den Namen eines Lagers. Alle fünf Lager sind von Anfang an erreichbar. Ein Klick auf ein Zelt in der Karte bietet zusätzlich einen Wegpunkt an.</p>
  <p>Im Modus Jagd erlegst du Dinosaurier. Im Modus Stasis bleiben sie 90 Sekunden betäubt. Du nimmst eine Probe und lässt sie frei. Deine Trophäen, Funde und Lager werden im Browser gespeichert.</p>
  <p>Auf dem Touchscreen bewegst du dich links und drehst die Sicht rechts. Das Blitzsymbol lädt den Puls. Bei fehlender Maussperre kannst du die Kamera mit gedrückter Maustaste ziehen und mit F schießen.</p>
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
    this.tab='Arten';this.id='tri';this.campFocus=null;this.clearPrompt=false
    this.layer.addEventListener('click',e=>{
      const button=e.target.closest('button[data-action]')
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
    <p>${s.mode==='hunt'?'Der Energiepuls kann Dinos erlegen. Hol die Trophäe beim Tier ab.':'Der Energiepuls betäubt Dinos. Du hast 90 Sekunden, um eine Probe zu nehmen.'}</p>
    <h3>Grafik</h3>
    <div class="choose">${['Automatisch','Sparsam','Mittel','Hoch'].map((name,i)=>`<button class="${i===0?s.auto?'on':'':!s.auto&&s.quality===i-1?'on':''}" data-action="${i===0?'auto':'quality:'+(i-1)}">${name}</button>`).join('')}</div>
    ${range('fov','Sichtfeld',52,91,1)}${range('motion','Kamerabewegung',0,100,1)}
    ${check('hud','Spielanzeigen')}${check('tips','Hinweise zur Pirsch')}
    <h3>Steuerung und Ton</h3>
    ${range('sensitivity','Empfindlichkeit',.25,2.4,.05)}${check('invert','Vertikale Sicht umkehren')}
    ${range('volume','Lautstärke',0,1,.01)}${range('music','Musik',0,1,.01)}
    <div class="dataControls"><p>${g.data.storage?'Feldbuch und Fortschritt werden lokal in diesem Browser gespeichert.':'Dein Browser erlaubt hier keine dauerhafte Speicherung. Dein Fortschritt gilt für diese Sitzung.'}</p>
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
      <div class="landingList">${action('resume','Weiterspielen')}${click('open:map','map','Karte')}${click('open:journal','book','Feldbuch')}${click('open:help','keys','Steuerung')}${click('open:settings','settings','Einstellungen')}${click('home','exit','Zum Hauptmenü')}</div></div></div>`
  }
  fieldbook(){
    const {g}=this,p=g.p
    const tabs=['Arten','Aufträge','Trophäen','Gummibären']
    let body=''
    if(this.tab==='Arten'){
      const id=this.id,s=species[id],r=p.records[id]
      body=`<div class="fieldgrid">
        <div class="fieldlist">${ids.map(k=>`<button data-action="species:${k}" class="${k===id?'on':''}"><img src="${g.thumbs.get(k)}" alt=""><span>${species[k].short}</span>${p.records[k].count?icon('medal',18):p.seen.includes(k)?icon('eye',18):''}</button>`).join('')}</div>
        <div class="calldata">
          <div class="animalheading"><div><small class="kicker">${s.type}</small><h3>${s.name}</h3></div><a href="Urspur-Dinos.html#${id}" target="_blank" rel="noopener" class="mini">${icon('orbit')} 3D</a></div>
          <div class="paperpic"><img alt="${s.name}" src="${g.thumbs.get(id)}"></div>
          <p>${s.tip}</p>${row('Lebensraum',s.range)}${row('Trophäen',fmt(r.count))}${row('Bestwertung',r.best?fmt(r.best)+' Pkt.':'Noch offen')}${row('Größte Distanz',r.distance?r.distance+' m':'Noch offen')}
        </div></div>`
    }else if(this.tab==='Aufträge'){
      body=`<div class="tasks">${contracts.map(c=>{
        const done=p.rewards.includes(c.id),val=clamp(c.value(p),0,c.goal)
        return `<article class="${done?'good':''}"><div class="taskIcon">${icon(done?'check':'flag',23)}</div><div><h3>${c.name}</h3><p>${c.text}</p></div><b>${val} / ${c.goal}</b><small>+${fmt(c.bonus)} Pkt.</small></article>`
      }).join('')}</div>`
    }else if(this.tab==='Trophäen'){
      body=`<div class="bookstats">${row('Trophäen',fmt(p.total))}${row('Schüsse',fmt(p.shots))}${row('Trefferquote',p.shots?Math.round(p.hits/p.shots*100)+' %':'0 %')}${row('Gelaufen',(p.walked/1000).toFixed(2).replace('.',',')+' km')}</div>
        ${p.trophies.length?`<div class="trophylog">${p.trophies.map(item=>`<article>
          <img alt="" src="${g.thumbs.get(item.kind)}"><div><h3>${species[item.kind].name}${item.rare?' · Selten':''}</h3><p>${item.place}, ${item.time} Uhr · ${item.range} m · ${fmt(item.mass)} kg · ${item.lethal?'Jagd':'Stasis'}</p></div><span class="stars">${'★'.repeat(item.tier)}</span><b>${fmt(item.score)} Pkt.</b>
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
    const g=this.g,o=g.lastTrophy,kind=o.kind
    return section(species[kind].name,`<div class="paperpic"><img alt="" src="${g.thumbs.get(kind)}"><span class="stars">${'★'.repeat(o.tier)}</span></div>
      <div class="resultScore">+${fmt(o.score)} <small>Punkte</small></div>
      ${row('Ort',o.place+' · '+o.time+' Uhr')}${row('Distanz',o.range+' m')}${row('Gewicht',fmt(o.mass)+' kg')}${row('Impulse',o.pulses)}
      ${o.quiet?row('Pirsch','Unentdeckt'):''}${o.tracked?row('Fährte','Gelesen'):''}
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
    const views={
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
