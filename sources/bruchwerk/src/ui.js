import {V,pad,clamp,project} from './math.js'
import {icon,stars} from './icons.js'
import {sites} from './sites.js'
import {tools} from './simulation.js'
import {getJob,pathFor,chapters,score} from './campaign.js'
export const byId=id=>document.getElementById(id)
const $=byId
const all=selector=>Array.from(document.querySelectorAll(selector))
const setText=(id,x)=>{const a=$(id);if(a.textContent!==String(x))a.textContent=x}
const markup=(id,x)=>{const a=$(id);if(a._cached!==x){a.innerHTML=x;a._cached=x}}
const hide=(id,value)=>{$(id).hidden=!!value}
const click=(id,fn)=>{$(id).onclick=fn}
const pressed=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on))
const label=(el,s)=>{el.dataset.label=s;el.setAttribute('aria-label',s)}
const decimal=n=>String(n).replace('.',',')
const seconds=n=>pad(Math.floor(n/60))+':'+pad(Math.floor(n%60))
const integers=new Intl.NumberFormat('de-DE',{maximumFractionDigits:0})
const number=n=>integers.format(n)
const plural=n=>n===1?'1 Zug':n+' Züge'
const intervalOptions=[0,.25,.5,1,1.25,1.5,2,3,5]
const speeds=[.1,.25,.5,1,2]
const modes=['Kampagne','Meisterklasse','Freies Spiel']
const toolTitle=t=>t.name+'. '+t.hint
const escapeHtml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')

export class HUD{
  constructor(game,asset){
    this.g=game;this.asset=asset;this.storage=true
    this.touch=matchMedia('(pointer:coarse)').matches
    this.frames=0;this.ms=0;this.lastStat=0
  }
  bind(){
    const g=this.g
    all('i[data-icon]').forEach(n=>{n.outerHTML=icon(n.dataset.icon)})
    all('[data-label]').forEach(el=>{if(!el.hasAttribute('aria-label'))label(el,el.dataset.label)})
    $('dock').innerHTML=tools.map((t,i)=>'<button class="tool glass" id="tool'+i+'" type="button" aria-label="'+toolTitle(t)+'" data-label="'+t.hint+'"><kbd>'+(i+1)+'</kbd><img alt="" draggable="false" src="'+this.asset('tools/'+t.icon+'.png')+'"><span class="name">'+t.name+'</span>'+icon('lock')+'</button>').join('')
    $('steps').innerHTML='<span></span>'.repeat(24)
    tools.forEach((t,i)=>click('tool'+i,()=>g.changeTool(i)))
    $('strength').oninput=e=>this.strength(+e.target.value)
    click('less',()=>this.strength(g.power*100-5))
    click('more',()=>this.strength(g.power*100+5))
    this.strength(100)
    click('sites',()=>this.browser())
    click('next',()=>g.next())
    click('pause',()=>g.pause())
    click('slow',()=>g.speed())
    click('reset',()=>g.reset())
    click('plan',()=>g.togglePlan())
    click('cancelPlan',()=>g.cancelPlan())
    click('execute',()=>g.execute())
    click('undo',()=>g.undo())
    click('interval',()=>{
      g.interval=intervalOptions[(intervalOptions.indexOf(g.interval)+1)%intervalOptions.length]
      this.plan()
    })
    click('home',()=>g.home())
    click('farView',()=>g.visitWall(-1))
    click('nearView',()=>g.visitWall(1))
    click('replay',()=>g.toggleTape())
    click('closeTape',()=>g.toggleTape())
    click('playTape',()=>g.tapePause())
    click('speed',()=>{
      const r=g.replay
      r.speed=speeds[(speeds.indexOf(r.speed)+1)%speeds.length]
      this.tape()
    })
    $('seek').oninput=e=>{
      const r=g.replay
      r.running=false;r.cursor=r.start+(+e.target.value/1000)*r.duration
      g.dirty=true
    }
    click('help',()=>this.help())
    click('settings',()=>this.settings())
    click('closeModal',()=>this.close())
    click('stress',()=>this.stress())
    click('sound',()=>this.mute())
    click('full',()=>this.fullscreen())
    click('restore',()=>this.visible(true))
    if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)hide('full',true)
    const updateFull=()=>{
      const on=document.fullscreenElement||document.webkitFullscreenElement
      markup('full',icon(on?'window':'fullscreen'))
      label($('full'),(on?'Fenstermodus':'Vollbild')+' · F')
    }
    document.addEventListener('fullscreenchange',updateFull)
    document.addEventListener('webkitfullscreenchange',updateFull)
    $('dialog').onkeydown=e=>{if(e.code==='KeyG'&&$('dialog').classList.contains('atlas')){e.preventDefault();e.stopPropagation();this.close()}}
    $('dialog').onclick=e=>{
      if(e.target!==$('dialog'))return
      const {x,y,width,height}=$('dialog').getBoundingClientRect()
      if(e.clientX<x||e.clientY<y||e.clientX>x+width||e.clientY>y+height)this.close()
    }
    $('dialog').onclose=()=>{g.audio();g.clock=0;g.dirty=true}
    document.addEventListener('pointerover',e=>{
      const el=e.target.closest('[data-label]')
      if(this.touch||g.modal||!el||el.contains(e.relatedTarget))return
      clearTimeout(this.tipDelay)
      this.tipDelay=setTimeout(()=>{
        if(!el.matches(':hover')||el.hidden||g.modal)return
        const rect=el.getBoundingClientRect(),tip=$('tip')
        tip.textContent=el.dataset.label
        tip.hidden=false
        const w=tip.offsetWidth,h=tip.offsetHeight
        tip.style.left=clamp(rect.left+(rect.width-w)*.5,8,innerWidth-w-8)+'px'
        tip.style.top=(rect.top>innerHeight*.47?rect.top-9-h:rect.bottom+9)+'px'
      },420)
    })
    document.addEventListener('pointerout',e=>{
      const el=e.target.closest('[data-label]')
      if(el&&!el.contains(e.relatedTarget))this.noTip()
    })
    document.addEventListener('pointerdown',()=>this.noTip())
  }
  noTip(){clearTimeout(this.tipDelay);hide('tip',true)}
  resize(){
    this.aim(innerWidth/2,innerHeight/2)
    if(this.g.job)this.hints()
    this.noTip()
  }
  load(){
    const {g}=this,s=g.sim
    this.noTip()
    this.toast('');this.clearFeedback()
    this.drawStamp=-1;this.lastMass=0;this.lastBreak=0
    hide('measure',true)
    this.aim(innerWidth/2,innerHeight/2)
    document.title=s.site.name+' · Bruchwerk'
    setText('siteNo',g.chapter===2?'Freies Spiel':(g.chapter?'Profi ':'Auftrag ')+pad(g.stage+1)+' / '+pad(chapters[g.chapter].length))
    setText('siteName',s.site.name)
    $('sites').setAttribute('aria-label',s.site.name+' · Auftrag wechseln')
    hide('stageActions',s.site.stages!==2)
    $('hud').classList.toggle('city',!!s.site.city)
    this.plan();this.tools();this.time();this.result();this.settingsChanged()
  }
  settingsChanged(){
    hide('stats',!this.g.prefs.stats)
    this.hints()
    this.result()
    this.g.dirty=true
  }
  tools(){
    const g=this.g
    tools.forEach((t,i)=>{
      const el=$('tool'+i)
      el.disabled=!g.job.tools.includes(i)
      el.setAttribute('aria-pressed',String(i===g.tool))
      el.querySelector('.icon').style.display=el.disabled?'':'none'
      el.dataset.label=el.disabled?'In diesem Auftrag gesperrt':t.hint
    })
    this.hints()
  }
  strength(percent){
    percent=clamp(Math.round(percent/5)*5,10,120)
    this.g.power=percent/100
    $('strength').value=percent
    $('powerValue').value=percent+' %'
    Array.from($('steps').children).forEach((el,i)=>el.classList.toggle('filled',i<percent/5))
  }
  hints(){
    const g=this.g
    hide('hints',!g.prefs.hints)
    const hint=(code,text)=>'<span>'+(code.startsWith('key')?'<kbd>'+code.slice(3)+'</kbd>':icon(code))+text+'</span>'
    let hints
    if(g.replay.active)hints=this.touch?[hint('touch','Kamera drehen'),hint('move','Spulen')]:[hint('drag','Kamera drehen'),hint('keyLeertaste','Play / Pause'),hint('keyEsc','Spiel fortsetzen')]
    else{
      const primary=g.planning?'Ziel setzen':g.tool===4?'Schnitt ziehen':g.tool===3?'Teile ziehen':'Einsetzen'
      const drag=g.tool===3||g.tool===4
      if(this.touch){
        hints=[hint('touch',primary),hint('move',drag?'Mit zwei Fingern drehen':'Ziehen zum Drehen'),hint('wheel','Zoomen')]
      }else{
        hints=[hint('pointer',primary),hint('drag','Kamera drehen'),hint('wheel','Zoomen')]
        if(innerWidth>820)hints.push(g.sim.site.city?hint('keyWASD','Fliegen'):hint('keyShift','Verschieben'))
        if(innerWidth>1035)hints.push(hint('keyL','Aufträge'))
      }
    }
    markup('hints',hints.join(''))
  }
  visible(on){
    hide('hud',!on);hide('restore',on)
    $('shade').style.opacity=on?'1':'0'
    this.noTip()
    this.g.canvas.style.cursor=on?'':'crosshair'
    this.g.dirty=true
  }
  aim(x,y,type,held=false){
    const t=$('reticle')
    if(x===null||this.touch&&!held){t.hidden=true;return}
    t.hidden=false;t.style.left=x+'px';t.style.top=y+'px'
    this.tx=x;this.ty=y
  }
  line(x,y,endX,endY){
    hide('line',x===undefined)
    if(x===undefined)return
    for(const l of $('line').querySelectorAll('line')){
      l.setAttribute('x1',x);l.setAttribute('y1',y);l.setAttribute('x2',endX);l.setAttribute('y2',endY)
    }
    const dot=$('line').querySelector('circle')
    dot.setAttribute('cx',x);dot.setAttribute('cy',y)
  }
  hit(){
    const a=$('reticle')
    a.classList.remove('hit')
    if(!this.g.prefs.shake)return
    void a.offsetWidth
    a.classList.add('hit')
  }
  toast(text,ms=1750){
    clearTimeout(this.notice)
    setText('message',text)
    if(text)this.notice=setTimeout(()=>setText('message',''),ms)
  }
  clearFeedback(){
    clearTimeout(this.stamp)
    markup('feedback','')
  }
  finish(){
    const c=this.g.contract,won=c.phase==='won'
    this.clearFeedback()
    markup('feedback',won?stars(c.stars)+'Geschafft!':icon('reset')+c.reason)
    if(won){
      this.g.sound.play('tick',.43,1.08)
      this.g.sound.play('steel',.16,1.86,0,0,.12)
    }
    this.stamp=setTimeout(()=>this.clearFeedback(),3000)
  }
  result(){
    const g=this.g,c=g.contract,j=g.job,s=g.sim
    const site=s.site,phase=c.phase
    const focus=site.city?g.map.focus:null
    const tank=s.tanks.find(t=>t.lot===focus)
    this.sector=focus
    const won=phase==='won',lost=phase==='lost'
    const checkpoint=j.checkpoint&&!c.checkpoint
    const progress=checkpoint?Math.floor(s.water.middle):c.value
    const goal=checkpoint?j.checkpoint:j.goal.goal
    const name=checkpoint?'Zwischenbecken':j.goal.label
    const meter=document.querySelector('.meter')
    const unit=j.goal.unit?' %':''
    const max=Math.max(1,j.free?goal:unit?100:goal)
    const card=document.querySelector('.mission')
    card.classList.toggle('won',won);card.classList.toggle('lost',lost)
    setText('objectiveName',name);setText('percent',progress+unit)
    setText('target',j.free&&unit?'':'/ '+goal+unit)
    meter.setAttribute('aria-label',name)
    meter.setAttribute('aria-valuemax',String(max))
    meter.setAttribute('aria-valuenow',String(Math.min(progress,max)))
    $('meterFill').style.transform='scaleX('+clamp(progress/max)+')'
    hide('goal',goal>=max||j.free)
    $('goal').style.left=(100*goal/max)+'%'
    let moves='',brief=j.text
    if(j.free){
      moves='<span>'+icon('stack')+plural(s.actions)+'</span><span>Unbegrenzt</span>'
      brief=site.hint
      if(tank)brief='Jede Platte hält Wasser zurück. Öffne den oberen Ring mit wenig Kraft oder lass den Boden wegbrechen.'
      else if(focus?.berth&&!s.shipment)brief='Klicke auf den Kahn. Die Strömung treibt ihn mit seiner Ladung zur nächsten Brücke.'
      else if(focus?.type==='='&&!s.shipment)brief='Trümmer sinken im Kanal. Über den Stadtplan kannst du zu den beladenen Kähnen springen.'
    }else if(won){
      moves='<span>'+plural(c.moves)+' · '+seconds(c.seconds)+'</span>'+stars(c.stars)
      brief='Auftrag erfüllt. Du kannst hier frei weiterspielen.'
    }else if(lost){
      moves='<span>'+icon('reset')+'Auftrag verfehlt</span>'
      brief=c.reason
    }else{
      moves='<span>'+icon('stack')+plural(c.remaining)+' übrig</span>'
      if(j.duration)moves+='<span>'+icon('clock')+seconds(Math.ceil(c.left))+'</span>'
      else moves+=stars(score(j,Math.min(j.limit,s.actions+1)))
      if(phase==='settling')brief='Letzter Zug. Die Auswertung läuft.'
      else if(c.checkpoint)brief='Zwischenbecken gefüllt. Lass das Wasser ins Tal fließen.'
    }
    markup('moveInfo',moves)
    setText('brief',g.prefs.details||won||lost?brief:'')
    hide('guard',!j.guardLabel||won||lost)
    if(j.guardLabel)markup('guard',icon(s.train?.cars[0].arrived?'check':'flag')+(s.train?.cars[0].arrived?'Lok im Ziel':j.guardLabel))
    hide('next',!won&&!lost)
    if(won||lost){
      const final=g.chapter===1&&g.stage===chapters[1].length-1
      markup('next',lost?icon('reset')+'Noch einmal':(final?'Zur Übersicht':'Nächster Auftrag')+icon('next'))
    }
    hide('plan',!c.allowed)
    let tally=''
    if(tank&&!s.shipment){
      tally=icon('chart')+number(tank.volume)+' m³ im Turm<span>'+number(tank.rate)+' m³/s</span>'
      if(tank.wet>.4)tally+='<span>'+number(tank.wet)+' m³ am Boden</span>'
    }else if(s.shipment&&s.actions){
      const f=s.shipment
      tally=icon('stack')+f.aboard+' an Bord<span>'+number(f.speed*3.6)+' km/h</span><span>'+number(f.distance)+' m zum Ziel</span>'
    }else if(s.water&&s.actions){
      const w=s.water,rate=w.report[5]+w.report[10]
      tally=icon('chart')+number(rate)+' m³/s'
      if(w.surge)tally+='<span>Spitze '+number(w.report[14])+' m³/s</span>'
      else if(w.stages===2)tally+='<span>Tal '+Math.floor(w.escaped)+' %</span>'
      else tally+='<span>See '+number(w.report[1])+' m³</span>'
    }else if(s.cast&&s.actions){
      const f=s.cast
      const lane=(name,i)=>'<span>'+name+' '+decimal(f.report[i+1].toFixed(1))+' m³'+(f.ladles[i].open?' ▾':'')+'</span>'
      tally=lane('Links',0)+lane('Rechts',1)
    }else if(c.lines&&s.actions)tally='<span>Orange '+c.lines[0]+'</span><span>Blau '+c.lines[1]+'</span>'+(j.guard==='blue'?'<span>Glas '+c.finish+' / 8</span>':'')
    else if(c.bins)tally='<span>Links '+c.bins[0]+'</span><span>Rechts '+c.bins[1]+'</span>'
    else if(s.train&&s.actions)tally=icon('clock')+number(s.train.cars[0].body.vel.length()*3.6)+' km/h'
    hide('tally',!tally||g.replay.active||g.planning)
    if(tally)markup('tally',tally)
  }

  time(){
    const g=this.g,r=g.replay
    const flag=g.planning?'Planung':g.paused?'Pause':g.slow?'Zeitlupe · 0,22×':''
    markup('timeFlag',flag?icon(g.planning?'plan':g.paused?'pause':'slow')+flag:'')
    hide('timeFlag',!flag||r.active)
    pressed('slow',g.slow)
    pressed('pause',g.paused)
    markup('pause',icon(g.paused?'play':'pause'))
    label($('pause'),(g.paused?'Weiter':'Pause')+' · P')
    $('hud').classList.toggle('replaying',r.active)
    hide('tape',!r.active)
    hide('replay',!r.ready)
    if(r.active)this.tape()
    $('pause').disabled=g.planning
    $('plan').disabled=g.paused&&g.runningPlan
  }
  tape(){
    const r=this.g.replay
    markup('playTape',icon(r.running?'pause':'play'))
    $('playTape').setAttribute('aria-label',r.running?'Wiederholung pausieren':'Wiederholung starten')
    $('seek').value=1000*(r.cursor-r.start)/r.duration
    setText('tapeTime',decimal((r.cursor-r.start).toFixed(1))+' / '+decimal(r.duration.toFixed(1))+' s')
    setText('speed',decimal(r.speed)+'×')
  }
  plan(){
    const g=this.g,has=g.planning||g.runningPlan
    $('hud').classList.toggle('sequencing',has)
    hide('schedule',!has)
    $('markers').replaceChildren()
    if(!has)return
    setText('slotCount',g.runningPlan?g.index+' / '+g.sequence.length:g.sequence.length+' / '+g.slots)
    const items=[]
    for(let i=0;i<5;i++){
      const op=g.sequence[i]
      const img=op?'<img alt="'+tools[op.tool].name+'" src="'+this.asset('tools/'+tools[op.tool].icon+'.png')+'"><small>'+(i+1)+'</small>':i>=g.slots?'×':i+1
      items.push('<span class="'+(op?'used':'')+(i<g.index?' fired':'')+'">'+img+'</span>')
      if(op&&i>=g.index){
        const marker=document.createElement('span')
        marker.textContent=String(i+1)
        $('markers').append(marker)
      }
    }
    markup('jobs',items.join(''))
    $('undo').disabled=!g.planning||!g.sequence.length
    $('execute').disabled=!g.planning||!g.sequence.length
    $('interval').disabled=!g.planning
    setText('interval',decimal(g.interval)+' s')
    this.markers()
  }
  markers(){
    const g=this.g,frame=g.camera.frame
    let i=g.index
    for(const node of $('markers').children){
      const o=project(frame,g.sequence[i++].hit.point)
      node.hidden=o.z<0||Math.max(Math.abs(o.x),Math.abs(o.y))>1.02
      node.style.left=(o.x+1)*50+'%';node.style.top=(1-o.y)*50+'%'
    }
  }
  draw(){
    const g=this.g,s=g.sim,r=g.replay
    if(r.active){this.tape();return}
    if(g.planning||g.runningPlan)this.markers()
    if(r.ready&&$('replay').hidden)hide('replay',false)
    if(s.site.city&&this.sector!==g.map.focus)this.result()
    if(!s.actions)return
    if(s.removed-this.lastMass>650&&s.time-s.lastAction<6.45){
      if(this.lastAction!==s.actions)this.baseMass=this.lastMass
      this.lastAction=s.actions
      hide('measure',false)
      setText('measure','+ '+number((s.removed-this.baseMass)/1000)+' t')
      this.lastBreak=s.time
      this.lastMass=s.removed
    }
    if(!s.removed||s.time-this.lastBreak>.82)hide('measure',true)
    if(Math.abs(this.drawStamp-s.time)>.077){
      this.drawStamp=s.time
      this.result()
    }
  }
  stats(now,draw){
    const g=this.g
    if(!g.prefs.stats)return
    const s=g.sim,r=g.renderer,a=r.frameStats
    if(draw)this.frames++
    this.ms+=g.physicsMS||0
    if(now-this.lastStat<460)return
    const awake=Math.max(0,s.k.bodies.size-s.k.api.asleep())
    const fps=Math.round(1000*this.frames/(now-this.lastStat))
    setText('stats',(fps?fps+' FPS':'Ruhe')+'   '+a.width+'×'+a.height+'\n'+number(a.triangles)+' Dreiecke · '+a.calls+' Draws\n'+
      awake+' / '+s.k.bodies.size+' aktiv · '+s.k.api.contacts()+' Kontakte\n'+
      'Physik '+decimal((this.ms/Math.max(1,this.frames)).toFixed(1))+' ms · '+s.k.parts.length+' Teile')
    this.frames=0;this.ms=0;this.lastStat=now
  }
  stress(){
    const r=this.g.renderer
    r.stress=!r.stress
    hide('legend',!r.stress);pressed('stress',r.stress)
    label($('stress'),(r.stress?'Normalansicht':'Auslastung anzeigen')+' · T')
    $('hud').classList.toggle('stressed',r.stress)
    this.g.dirty=true
  }
  async mute(){
    const sound=this.g.sound
    try{
      const available=await sound.toggle()
      if(!sound.ctx)throw Error()
      pressed('sound',available)
      markup('sound',icon(available?'sound':'mute'))
      label($('sound'),(available?'Ton ausschalten':'Ton einschalten')+' · M')
    }catch{this.toast('Hier ist kein Ton verfügbar.')}
  }
  async fullscreen(){
    try{
      const root=document.documentElement
      if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
    }catch{this.toast('Vollbild ist in diesem Browserfenster nicht verfügbar.')}
  }
  picture(){
    const g=this.g
    this.close();g.render(0)
    g.canvas.toBlob(blob=>{
      if(!blob){this.toast('Bild konnte nicht gespeichert werden.');return}
      const u=URL.createObjectURL(blob)
      const link=document.createElement('a')
      link.href=u;link.download='Bruchwerk-'+g.sim.site.name+'.png'
      link.click();setTimeout(()=>URL.revokeObjectURL(u),12000)
    })
  }
  close(){
    if($('dialog').open)$('dialog').close()
    this.g.clock=0;this.g.dirty=true
  }
  open(title,html,name){
    this.noTip();this.clearFeedback()
    const d=$('dialog')
    d.className='glass '+name
    d.querySelector('h2').textContent=title
    $('content').innerHTML=html
    this.g.controls?.cancel()
    if(!d.open)d.showModal()
    this.g.audio()
    $('content').scrollTop=0
  }
  browser(chapter=this.g.chapter){
    const g=this.g
    const allJobs=chapters.flat()
    const gold=allJobs.reduce((a,j,i)=>a+(g.awards[pathFor(+(i>=chapters[0].length),i%chapters[0].length)]?.stars||0),0)
    const nav=modes.map((text,i)=>'<button type="button" aria-pressed="'+(chapter===i)+'" data-chapter="'+i+'">'+text+'</button>').join('')
    const cards=(chapter===2?sites:chapters[chapter]).map((_,i)=>{
      const job=getJob(chapter,i),site=sites[job.site],path=pathFor(chapter,i),best=g.awards[path]
      const current=g.path===path
      const tag=job.free?site.tag:job.title
      const foot=job.free?'Unbegrenzte Züge':best?'Bestwert · '+plural(best.moves):plural(job.limit)
      return '<button class="job'+(current?' current':'')+'" type="button" data-job="'+i+'" title="'+escapeHtml(job.text)+'">'+
        '<img src="'+this.asset('sites/'+site.id+'.webp')+'" alt="" loading="lazy"><span class="ticket">'+pad(i+1)+(current?' · AKTIV':'')+'</span>'+
        '<span class="cardbody"><span class="cardhead"><strong>'+site.name+'</strong>'+(job.free?'':stars(best?.stars||0))+'</span>'+
        '<span class="cardInfo">'+tag+'</span><span class="cardfoot"><span>'+foot+'</span>'+icon('next')+'</span></span></button>'
    }).join('')
    this.open('Baustellen','<nav class="tabs">'+nav+'<span class="scoreNum">'+icon('star')+gold+' / '+allJobs.length*3+'</span></nav><section id="siteGrid">'+cards+'</section>','browser')
    all('[data-chapter]').forEach(n=>n.onclick=()=>this.browser(+n.dataset.chapter))
    all('[data-job]').forEach(n=>n.onclick=()=>{
      if(chapter===g.chapter&&+n.dataset.job===g.stage)this.close()
      else g.load(chapter,+n.dataset.job)
    })
    $('siteGrid').querySelector('.current')?.scrollIntoView({block:'nearest'})
  }
  help(){
    const {g}=this,s=g.sim,j=g.job
    const rating=j.free?'':('<div class="price">3 Sterne bis '+plural(j.par)+' · 2 Sterne bis '+plural(Math.ceil((j.par+j.limit)/2))+'</div>')
    const shortcuts=[
      ['Klick oder Tippen','Werkzeug einsetzen'],
      ['Ziehen mit rechter Taste','Kamera drehen'],
      ['Rad oder Pinch','Zoomen'],
      ['Shift + Ziehen','Kamera verschieben'],
      [s.site.city?'WASD · Q / E':'WASD',''+(s.site.city?'Fliegen · Höhe ändern':'Blickwinkel ändern')],
      ...(s.site.city?[['G','Großen Stadtplan öffnen']]:[]),
      ['1 bis 5','Werkzeug wählen'],['B · Enter','Ablauf planen und starten'],['Leertaste · P','Zeitlupe und Pause'],['V','Wiederholung'],
      ['C · R','Kamera zurücksetzen und neu aufbauen'],['T · H','Auslastung und Bedienung umschalten'],['L · I','Baustellen und Hilfe'],
      ['M · F · K','Ton, Vollbild und Foto']
    ]
    const keys=shortcuts.map(([key,text])=>'<li><kbd>'+key+'</kbd><span>'+text+'</span></li>').join('')
    const items=tools.map(t=>'<li class="toolHelp"><img src="'+this.asset('tools/'+t.icon+'.png')+'" alt=""><span><strong>'+t.name+'</strong><br>'+t.hint+'</span></li>').join('')
    this.open('So spielst du','<div class="guide"><div class="briefing"><h3>'+j.title+'</h3><p>'+j.text+'</p>'+s.site.hint+rating+'</div>'+
      '<h3>Werkzeuge</h3><ul>'+items+'</ul><h3>Kamera</h3><p>Ziehe zum Drehen. Bei Magnet und Säge drehst du die Kamera mit der rechten Maustaste oder mit zwei Fingern. Bei den übrigen Werkzeugen verschieben zwei Finger das Bild. Zum Zoomen die Finger auseinanderziehen.</p>'+
      '<h3>Planung</h3><p>Wähle Planen und setze bis zu fünf Ziele. Wechsle Werkzeug oder Kraft für jeden Schritt. Die Zeittaste ändert den Abstand zwischen den Eingriffen. Bei 0 s laufen sie gleichzeitig. Jeder Schritt kostet einen Zug.</p>'+
      '<h3>Wertung</h3><p>Beim Abriss zählt die Masse, die sich vom Tragwerk gelöst hat. Andere Aufträge werten die Position von Bauteilen oder den Wasserstand aus. Nach einem Sieg kannst du frei weiterspielen.</p>'+
      '<h3>Tastatur</h3><ul>'+keys+'</ul></div>','help')
  }

  settings(){
    const g=this.g,p=g.prefs
    function choice(name,title,values,offset=0){
      const o=values.map((text,i)=>'<option value="'+(i+offset)+'" '+(i+offset===p[name]?'selected':'')+'>'+text+'</option>').join('')
      return '<label class="setting"><span>'+title+'</span><select data-option="'+name+'">'+o+'</select></label>'
    }
    function check(name,title){
      return '<label class="setting"><span>'+title+'</span><input type="checkbox" data-option="'+name+'" '+(p[name]?'checked':'')+'></label>'
    }
    this.open('Einstellungen','<section class="settings">'+
      choice('quality','Grafik',['Automatisch',...g.qualityNames],-1)+choice('light','Licht',['Mittag','Abend','Bedeckt'])+
      '<label class="setting"><span>Lautstärke</span><input type="range" min="0" max="1" step=".01" data-option="volume" value="'+p.volume+'"></label>'+
      check('shake','Kameraerschütterung')+check('hints','Steuerung einblenden')+check('details','Auftragstext anzeigen')+check('stats','Leistungsanzeige')+
      '<div class="row"><button id="screenshot" class="tagAction">'+icon('camera')+'Foto speichern</button><button id="invisible" class="tagAction">'+icon('hide')+'Bedienung ausblenden</button></div>'+
      '<small>'+(this.storage?'Sterne und Einstellungen werden lokal in diesem Browser gespeichert.':'Der Speicher ist gesperrt. Dein Fortschritt gilt nur für diese Sitzung.')+' Der Ton startet ausgeschaltet.</small>'+
      '<p class="credits">Bruchwerk · Bruchkern, WebGL 2 und WebAssembly<br>Materialien und Panoramen von Poly Haven. <a id="credits" href="credits.txt" target="_blank" rel="noopener">Quellen und Lizenzen</a></p></section>','options')
    if(globalThis.__BRUCHWERK_ASSETS__?.credits){
      $('credits').href=globalThis.__BRUCHWERK_ASSETS__.credits
      $('credits').download='credits.txt'
    }
    all('[data-option]').forEach(n=>{
      n.oninput=()=>{
        p[n.dataset.option]=n.type==='checkbox'?n.checked:+n.value
        g.applySettings()
      }
    })
    click('screenshot',()=>this.picture())
    click('invisible',()=>{this.close();this.visible(false)})
  }
}
