import {el,icon,print} from './symbols.js'
import {fmt,clockText,dist,DEG,clamp,timer,wrap,v3,TAU} from './math.js'
import {height,camps} from './terrain.js'
import {zoneNames} from './player.js'
import {BEARS} from './bears.js'
import {species} from './species.js'
import {gearOf,ranks,canHunt,tierFor,markText} from './progression.js'
import {contractFor} from './expedition.js'

const states={graze:'Ruhig',roam:'Unterwegs',alert:'Aufmerksam',stalk:'Droht',charge:'Greift an',recover:'Weicht zurück',flee:'Auf der Flucht',stasis:'Betäubt',released:'Freigelassen',fallen:'Erlegt',dazed:'Benommen'}
const cardinals=['N','NO','O','SO','S','SW','W','NW']
const heading=(p,obj)=>Math.atan2(obj.x-p.x,p.z-obj.z)
function text(elm,content){if(elm.textContent!==content)elm.textContent=content}
function markup(elm,content){if(elm._previous!==content){elm.innerHTML=content;elm._previous=content}}
const key=(btn,label)=>`<span><kbd>${btn}</kbd>${label}</span>`
const meter=(name,key)=>`<div class="meter" id="meter-${name}">${icon(key,17)}<i><b></b></i></div>`
const info=(object,type='')=>`<div class="message ${type}">${icon(object.icon||'check',17)}<span>${object.text}</span></div>`
export class HUD{
  constructor(g){
    this.g=g;this.hud=el('hud')
    this.hud.innerHTML=`
    <div id="aimGlass"></div><div id="seep"></div><div id="hurt"></div><div id="blink"></div>
    <div id="masks"><div id="bins"><div id="ticks"></div></div><div id="optical"></div></div>
    <div id="topography"><div id="position"><small id="district"></small><span id="hours"></span></div><canvas id="north"></canvas><div id="rewardtotal">${icon('medal',18)}<span id="points">0</span>${icon('cup',18)}<span id="cash">0</span></div></div>
    <div id="goal"></div><div id="badge"></div>
    <div id="touchNav"><button data-nav="Escape">${icon('pause')}</button><button data-nav="KeyM">${icon('map')}</button><button data-nav="KeyJ">${icon('book')}</button></div>
    <div id="locator"></div><div id="reticle">
      <svg viewBox="0 0 90 90"><g class="tickRotate"><circle id="chargeBg" cx="45" cy="45" r="29"/><circle id="charging" cx="45" cy="45" r="29" pathLength="100"/></g>
      <path id="cross" d="M22 45h11m24 0h11M45 22v11m0 24v11"/>
      <circle id="centre" cx="45" cy="45" r="2.25"/><path id="impactMark" d="M32 32l7 7m12 0 7-7m0 26-7-7m-12 0-7 7"/></svg>
    </div>
    <div id="bossBar" hidden><div id="bossName"><span></span>T. rex<small id="bossRange"></small></div><i><b></b></i></div><div id="attackWarning"></div><div id="range"></div><div id="ident"></div><div id="notes"></div><div id="prompt"></div>
    <div id="dash">
      <div class="dashWheel">${icon('quad',27)}<b id="driveGear"></b></div>
      <div class="dashSpeed"><strong id="kmh">0</strong><small>km/h</small></div>
      <div class="driveInfo"><b id="routeType">Gelände</b><i><span id="revs"></span></i></div>
    </div>
    <div id="drivingKeys">${key('W / S','Gas · Rückwärts')}${key('A / D','Lenken')}${key('Leertaste','Bremsen')}${key('X','Absteigen')}</div>
    <div id="hint"></div><div id="status">
      <div id="vitals"><div id="posture"></div><div class="barStack">${meter('hp','heart')}${meter('st','bolt')}</div>
      <i class="vert"></i><div id="sense">${meter('volume','wave')}${meter('visible','eye')}</div>
      <div id="breeze"><div>${icon('wind',16)}<span>Wind</span></div><svg id="needle" width="32" height="32" viewBox="0 0 32 32"><path d="M16 3 23 25 16 21 9 25Z" fill="currentColor"/></svg></div>
      </div>
      <div id="actions">${key('Q','Fährten')}${key('B','Fernglas')}${key('M','Karte')}${key('J','Feldbuch')}${key('X','Quad')}${key('U','Werkstatt')}${key('T','Trophäen')}</div>
      <div id="toolInfo">${icon('bolt',20)}<div><div id="gearName"></div><div id="cells"><b></b></div></div></div>
    </div>`
    this.bars={}
    for(const n of ['hp','st','volume','visible'])this.bars[n]=el('meter-'+n).querySelector('b')
    this.pins=[];this.pos=v3()
    el('prompt').onclick=e=>{if(g.controls.touch&&g.mode==='play'&&!g.film){e.preventDefault();g.action('KeyE')}}
    el('touchNav').onclick=e=>{const b=e.target.closest('button');if(b)this.g.action(b.dataset.nav)}
    this.set(false)
  }
  set(active){
    this.hud.hidden=!active;el('touch').hidden=!active
    this.resize()
  }
  resize(){
    const c=el('north')
    if(!c||!c.clientWidth)return
    this.unit=Math.min(2,devicePixelRatio)
    c.width=c.clientWidth*this.unit;c.height=c.clientHeight*this.unit
  }
  compass(){
    const g=this.g,p=g.player,cnv=el('north'),w=cnv.clientWidth,h=cnv.clientHeight,ctx=cnv.getContext('2d')
    if(!w||!h)return
    ctx.setTransform(this.unit,0,0,this.unit,0,0);ctx.clearRect(0,0,w,h)
    const center=w*.5,deg=p.yaw/DEG,step=w/106
    const base=24
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.lineWidth=1.15
    ctx.shadowColor='#08110bbb';ctx.shadowBlur=3
    for(let i=Math.ceil((deg-54)/5)*5;i<deg+54;i+=5){
      const x=center+(i-deg)*step,j=(i+720)%360
      ctx.globalAlpha=clamp(3.92-Math.abs(x-center)/w*8.15,.0,1)
      ctx.fillStyle=j===0?'#ffd16a':'#fff8e9'
      if(j%45===0){
        ctx.font='700 '+(j%90===0?18:14)+'px "Barlow Condensed"'
        ctx.fillText(cardinals[j/45],x,13)
      }else if(j%15===0){
        ctx.font='600 11px Barlow';ctx.fillText(String(j),x,13)
      }
      ctx.fillRect(Math.round(x),base,1,j%15===0?8:4)
    }
    ctx.globalAlpha=1;ctx.fillStyle='#ffcb5e'
    ctx.beginPath();ctx.moveTo(center,32);ctx.lineTo(center-4,38);ctx.lineTo(center+4,38);ctx.fill()
    const dot=(obj,color,alpha=1)=>{
      if(!obj)return
      const dir=wrap(heading(p,obj)-p.yaw),x=clamp(center+dir/DEG*step,8,w-8)
      ctx.globalAlpha=alpha
      ctx.save();ctx.translate(x,44);ctx.rotate(.7854)
      ctx.fillStyle=color;ctx.fillRect(-3.6,-3.6,7.2,7.2);ctx.restore()
    }
    if(g.lastCall)dot(g.lastCall,'#fff5cd',clamp(g.lastCall.ttl))
    if(g.compactTrack&&!g.counter&&!g.marked&&!g.closestTrophy)dot(g.compactTrack,'#ffe19f')
    dot(g.marked,'#79eff0');dot(g.p.waypoint,'#ffb434')
    dot(g.counter,'#ff5e3d')
    ctx.globalAlpha=1
  }
  pin(point,offset,key,caption,mood='',edge=false){
    const g=this.g,p=g.player,cam=g.camera
    const y=point.y??height(point.x,point.z)
    const v=this.pos.set(point.x,y+offset,point.z).project(cam)
    let x=(.5+.5*v.x)*innerWidth,k=(.5-.5*v.y)*innerHeight
    const outside=v.z>1||v.z< -1||x<15||x>innerWidth-15||k<12||k>innerHeight-12
    if(!edge&&outside)return
    if(edge&&outside){
      const dir=wrap(heading(p,point)-p.yaw);x=dir>0?innerWidth-47:47;k=innerHeight*.497
      key=dir>0?'right':'left'
    }
    let marker=this.pins[this.pinCount]
    if(!marker){
      marker=document.createElement('div')
      this.pins.push(marker);el('locator').appendChild(marker)
    }
    this.pinCount++;marker.hidden=false
    marker.className='pinTag '+mood
    marker.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(k)+'px,0) translate(-50%,-100%)'
    markup(marker,`<div>${icon(key,18)}</div><span>${caption}</span>`)
  }
  location(){
    const g=this.g,p=g.player
    this.pinCount=0
    const round=a=>Math.max(1,Math.round(dist(p,a)))+' m'
    if(g.p.waypoint)this.pin(g.p.waypoint,1.66,'flag',round(g.p.waypoint),'way',true)
    if(!p.binocular){
      if(g.quad.parked&&!g.quad.riding&&dist(p,g.quad)>3&&dist(p,g.quad)<48&&p.aim<.2)this.pin(g.quad,1.58,'quad',round(g.quad))
      for(const a of g.herd.animals)if(a.visible){
        const d=dist(p,a)
        if((a.state==='fallen'||a.state==='stasis')&&d>5.47){
          const res=a.state==='stasis'
          this.pin(a,species[a.kind].view*a.size*(res?1.63:.946),res?'stasis':'medal',round(a)+' · '+timer(a.remaining),res?'saved':'way',true)
        }else if(g.marked===a&&d>15&&g.counter!==a)this.pin(a,species[a.kind].view*a.size*1.74+.74,'pin',round(a),'saved',true)
      }
      for(const c of camps)if(dist(p,c)<79&&dist(p,c)>6.6)this.pin(c,4.32,'camp',round(c))
      const trail=g.compactTrack
      if(g.ping>.046&&trail&&dist(p,trail)>4&&!g.counter&&!g.marked&&!g.closestTrophy&&p.aim<.2)this.pin(trail,.37,'track',round(trail),'way',true)
      if(g.bearNotice>0&&!g.watchedBear){
        const a=g.bears.actors.find(b=>b.visible)
        if(a)this.pin(a,a.height+1.23,'spark',round(a),'way',true)
      }
      if(g.lastCall&&g.lastCall.ttl>0&&g.counter===null&&g.marked===null&&!g.closestTrophy&&dist(p,g.lastCall)>17){
        this.pin(g.lastCall,4.63,'wave',species[g.lastCall.kind].short,'hear',true)
      }
    }
    for(let i=this.pinCount;i<this.pins.length;i++)this.pins[i].hidden=true
  }
  objective(){
    const g=this.g,p=g.player,o=g.p,next=ranks[o.level]
    let c=contractFor(o)
    if(next&&o.marks>=next.price)c={name:'Upgrade verfügbar',text:'Mit U zur Werkstatt · Stufe '+(o.level+1)+' kaufen.'}
    else if(c?.id==='gear'&&next)c={name:'Stufe '+(o.level+1)+' · '+next.name,text:'Noch '+markText(next.price-o.marks)+' für das nächste Upgrade. Im Feldbuch (J) findest du die Reviere.',goal:next.price,value:()=>o.marks}
    const needs=!!g.closestTrophy
    if(!g.s.tips||p.binocular||g.quad.riding||p.aim>.42||g.boss){el('goal').hidden=true;el('hint').hidden=true;return}
    const n=c?.goal
    const body=needs?(g.closestTrophy.state==='fallen'?'Gehe zum Dino und drücke E.':'Sichere die Probe, bevor der Dino aufwacht.'):c?.text
    el('goal').hidden=!needs&&!c
    markup(el('goal'),`<div>${icon(needs?'medal':'flag',16)}<b>${needs?'Fund sichern':c?.name||'Freie Jagd'}</b>${n>1&&!needs?'<span>'+Math.min(n,c.value(o))+' / '+n+'</span>':''}</div><p>${body||''}</p>`)
    let hint=''
    const claim=g.context?.type==='claim'
    if(!o.total&&!claim&&!g.counter&&!needs&&g.hintAge<70){
      if(g.controls.touch)hint='Blitz zum Schießen · E zum Sichern'
      else if(g.hintAge<9)hint=key('W A S D','Bewegen')+key('Maus','Umsehen')+key('C','Ducken')
      else if(g.hintAge<40||c?.id==='begin')hint=key('Rechts','Anvisieren')+key('Links','Schießen')
    }
    if(!needs&&!g.counter&&g.controls.fallback&&!g.controls.touch&&g.hintAge<32)hint=key('Ziehen','Umsehen')+key('F','Schießen')
    if(p.swim)hint='Schwimmen'
    el('hint').hidden=!hint;markup(el('hint'),hint)
  }
  update(dt){
    const g=this.g,p=g.player,a=g.sight,h=this.hud,bear=g.watchedBear
    const q=g.quad
    document.body.classList.toggle('driving',q.riding)
    if(q.riding){
      text(el('driveGear'),q.speed<-.2?'R':q.speed>.2?'D':'N')
      text(el('kmh'),String(Math.round(Math.abs(q.speed)*3.6)))
      text(el('routeType'),q.brake?'Bremse':q.road>.46?'Weg':'Gelände')
      el('revs').style.width=Math.min(100,9+q.gas*17+3.46*Math.abs(q.speed))+'%'
    }
    this.hud.className=(g.s.hud?'':'silent ')+(p.binocular?'glass ':'')+(p.aim>.25?'aiming ':'')+(g.s.mode==='hunt'?'hunt':'stasis')
    el('blink').style.opacity=p.blink
    el('seep').style.opacity=clamp(p.hp<45?(45-p.hp)/65:0)
    el('hurt').style.opacity=clamp(p.damageFlash*.81+.147*g.danger)
    el('aimGlass').style.opacity=q.riding?0:clamp((p.aim-.72)/.25)
    if(!g.s.hud)return
    this.compass();this.location();this.objective()
    const pop=g.popups.map(msg=>info(msg,msg.icon==='danger'?'alarm':'')).join('')
    markup(el('notes'),pop)
    const consumed=g.badge
    el('badge').hidden=!consumed
    if(consumed)markup(el('badge'),`${icon('medal',21)}<div>${consumed.name}</div><span>+${fmt(consumed.points)}</span>`)
    markup(el('hours'),icon(g.p.hour>18.8||g.p.hour<5.35?'moon':'sun',15)+clockText(g.p.hour))
    text(el('district'),zoneNames[p.zone]||'Nebeltal')
    text(el('points'),fmt(g.p.score))
    text(el('cash'),String(g.p.marks)+(ranks[g.p.level]?' / '+ranks[g.p.level].price:''))
    el('bossBar').hidden=!g.boss
    if(g.boss){
      el('bossBar').querySelector('b').style.width=(100*(1-g.boss.progress))+'%'
      const dir=wrap(heading(p,g.boss)-p.yaw).toFixed(2)
      markup(el('bossRange'),Math.round(dist(p,g.boss))+' m <svg width="16" height="16" viewBox="0 0 20 20" style="transform:rotate('+dir+'rad)"><path fill="currentColor" d="M10 1 17 18 10 14 3 18Z"/></svg>')
    }
    const posture=p.crouch?'crouch':'walk'
    markup(el('posture'),icon(posture,31))
    this.bars.hp.style.width=p.hp+'%';this.bars.st.style.width=p.stamina+'%'
    this.bars.volume.style.width=(p.noise*93+7)+'%';this.bars.visible.style.width=clamp(p.vis*100,4,100)+'%'
    el('posture').classList.toggle('low',p.crouch)
    el('needle').style.transform='rotate('+(Math.atan2(g.wind.x,-g.wind.z)-p.yaw)+'rad)'
    text(el('gearName'),(g.s.mode==='stasis'?'Stasis':'St. '+g.p.level+' · '+gearOf(g.p).name)+'   '+g.ammo+'/5')
    el('cells').firstElementChild.style.width=(g.recharging>0?100*(1-g.recharging/1.15):100*p.energy)+'%'
    const isTarget=g.onBody&&a&&a.state!=='fallen'&&a.state!=='stasis'
    el('reticle').className=(g.recharging>0?'charging ':'')+(isTarget?'over':'')
    el('charging').style.strokeDashoffset=100*g.recharging/1.15
    el('impactMark').style.opacity=g.flash
    el('masks').style.opacity=p.optic
    const showDetail=!q.riding&&!!((p.binocular||p.aim>.427||a?.progress>0)&&a||bear)
    el('ident').hidden=!showDetail
    if(showDetail){
      if(bear){
        const name=BEARS.find(k=>k.id===bear.id)?.name
        markup(el('ident'),`<span class="kicker">Gummibärenbande</span><strong>${name}</strong><p>${Math.round(dist(p,bear))} m</p>`)
      }else if(a){
        const registered=g.p.observed.includes(a.kind)
        const times=a.state==='stasis'||a.state==='fallen'?timer(a.remaining):states[a.state]
        const remaining=a.progress>0&&a.progress<1
        markup(el('ident'),`<span class="kicker">${a.rare?'Seltene Variante':species[a.kind].type}</span>
          <strong>${species[a.kind].name}</strong>
          <p>${Math.round(dist(a,p))} m <i></i> ${times}</p>
          ${!canHunt(g.p,a.kind)&&!['stasis','fallen'].includes(a.state)?'<p class="restricted">'+icon('lock',14)+' Stufe '+tierFor(a.kind)+' nötig</p>':''}
          ${remaining?`<div class="progress"><div style="width:${(a.progress*100).toFixed(0)}%"></div></div>`:''}
          ${p.binocular&&!registered?`<div class="progress"><div style="width:${Math.min(100,g.watchTime*185)}%"></div></div>`:''}`)
      }
    }
    const warn=g.counter!==g.boss?g.counter:null
    el('attackWarning').hidden=!warn
    if(warn){
      const dir=wrap(heading(p,warn)-p.yaw)
      markup(el('attackWarning'),`${icon('danger',19)}${species[warn.kind].short} · ${Math.round(dist(warn,p))} m <svg width="20" height="20" viewBox="0 0 20 20" style="transform:rotate(${dir.toFixed(2)}rad)"><path fill="currentColor" d="M10 1 17 18 10 14 3 18Z"/></svg>`)
    }
    const context=g.context
    let label=p.binocular?(a?'Dino markieren':''):context?.type==='track'&&(warn||p.aim>.25)?'':context?.text
    if(g.recharging>0&&!q.riding&&!context?.type&&!g.controls.touch)label='Kristalle nachladen …'
    el('prompt').hidden=!label
    if(label)markup(el('prompt'),(g.recharging>0&&!context?.type?'':'<kbd>E</kbd>')+label)
    if(p.binocular)markup(el('optical'),`<b>${p.zoom}×</b><span>${g.controls.touch?'Blitz zum Markieren':'Mausrad für Zoom · B zum Absetzen'}</span>`)
    if(!p.binocular&&p.aim>.362&&!showDetail){
      const max=gearOf(g.p).reach
      const range=g.space.march(g.camera.position,g.camera.getWorldDirection(this.pos),max)
      text(el('range'),range<max?Math.round(range)+' m':'> '+max+' m')
      el('range').hidden=false
    }else el('range').hidden=true
  }
}
