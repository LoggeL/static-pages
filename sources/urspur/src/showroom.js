import * as T from 'three'
import {gearExhibit} from './gear.js'
import {createLodge} from './lodge.js'
import {createDinosaur,dinosaurMaterial,pose} from './dinosaurs.js'
import {icon,el} from './symbols.js'
import {species,ids} from './species.js'
import {ranks,tierFor,markText,upgrade,bounty} from './progression.js'
import {clamp,fmt,v3,DEG,smooth} from './math.js'
import {cameraControl} from './platform.js'
import {Inspection} from './inspection.js'
import {quality,zoneName,zones} from './impact.js'

const row=(k,v)=>`<div class="detail"><span>${k}</span><b>${v}</b></div>`
const square=(button,svg,title)=>`<button data-room="${button}" class="square" title="${title}" aria-label="${title}">${icon(svg,21)}</button>`
const gold=(button,name,svg='right',disabled=false)=>`<button data-room="${button}" class="primary gold" ${disabled?'disabled':''}>${name}${icon(svg,20)}</button>`
const slot=i=>String(i).padStart(2,'0')
const medal=(n)=>icon('cup',18)+' '+markText(n)
const poses=['Wachsam','Ruf','Angriff']
const arrow=(k,s)=>square(k,s,s==='left'?'Zurück':'Weiter')
const pad=n=>String(n).padStart(3,'0')
export class Showroom{
  constructor(g){
    this.g=g
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(36,1,.038,147)
    this.env={time:{value:0},decorate(m,k,hook){m.onBeforeCompile=hook;m.customProgramCacheKey=()=>k+'-lodge'}}
    this.material=dinosaurMaterial(this.env)
    this.stage=createLodge(this.scene)
    this.auto=false;this.t=0;this.specimen=null
    this.views=new Map()
    this.unreadable=new WeakSet()
    this.last=0;this.pointers=new Map()
  }
  open(mode,index,inspect=false){
    const p=this.g.p
    this.shop=mode==='shop'
    this.index=this.shop?(index??Math.min(4,p.level)):(index??Math.max(0,p.trophies.findIndex(o=>o.serial===p.featured)))
    this.inspectIndex=!this.shop&&inspect&&this.hasReport?this.item.shots.length-1:null
    this.g.ui.requested=null
    this.auto=false
    this.reset()
    return this.template()
  }
  reset(){
    this.yaw=(this.shop?14:64)*DEG;this.tilt=(this.shop?6:10)*DEG;this.zoom=1
    if(this.currentHit){this.yaw=this.inspection?.angle??Math.PI*.5;this.tilt=.115}
    this.pointers.clear()
  }
  get item(){return this.g.p.trophies[this.index]}
  get hasReport(){return !!this.item?.shots?.length&&!this.unreadable.has(this.item)}
  get currentHit(){return this.inspectIndex==null?null:this.item?.shots?.[this.inspectIndex]}
  get kind(){return this.shop?ranks[this.index].species[0]:this.item?.kind}
  report(o){
    const h=this.currentHit,n=o.pulses-o.shots.length+this.inspectIndex+1
    const percent=n=>(n/10).toLocaleString('de-DE',{maximumFractionDigits:1})+' %'
    const bonus=o.reward-bounty(o.kind,o.rare)
    const weak=o.shots.find(q=>q.glance||['leg','arm','flipper','crest','tail'].includes(q.zone))
    const desc=o.tier===3?'Dein erster Treffer ging ins Herz.':o.tier===2?
      o.pulses===1?'Voller Treffer. Für „Perfekt“ zählt ein Herztreffer beim ersten Versuch.':'Mehrere volle Treffer. Für „Perfekt“ muss der erste ins Herz gehen.':
      weak?.glance?'Ein Streifschuss senkt die Wertung.':weak?'Der Treffer '+(weak.zone==='flipper'?'an der Flosse':'am '+zones[weak.zone])+' senkt die Wertung.':'Die Anzahl der Treffer senkt die Wertung.'
    return `<div class="reportTop"><small class="kicker">Nr. ${pad(o.serial)} · ${o.lethal?'Jagdtrophäe':'Probe'}</small>
      <h2>${species[o.kind].short}</h2>
      <div class="reportGrade"><span class="stars">${'★'.repeat(o.tier)}</span> ${quality(o)} <small>${fmt(o.score)} Pkt.</small></div></div>
      <div class="reportFacts">
      <div class="hitNav">${square('earlier','left','Vorheriger Treffer')}<b>Treffer ${n} von ${o.pulses}</b>${square('later','right','Nächster Treffer')}</div>
      <div class="hitName">${zoneName(h)}<span>${h.range} m</span></div>
      <div class="meter" aria-hidden="true"><i style="width:${h.before/10}%"></i><b style="width:${(h.after-h.before)/10}%"></b></div>
      <div class="hitStat"><span>Wirkung ${percent(h.after-h.before)}</span><b>${h.after===1000?o.lethal?'Erlegt':'In Stasis':percent(1000-h.after)+' übrig'}</b></div>
      <p>${desc}</p>
      <div class="hitIncome">${medal(o.reward)}<span>${bonus>0?'inkl. '+bonus+' Bonus':bonus<0?markText(-bonus)+' Abzug':'Grundwert'}${o.rare?' · Selten':''}</span></div>
      </div>
      ${gold('exhibit','Zur Trophäe','cup')}`
  }
  template(){
    const {g,shop,index}=this,p=g.p
    const n=p.trophies.length
    const now=this.item
    const title=shop?'Werkstatt':this.currentHit?'Trefferanalyse':'Trophäenraum'
    const trophies=p.trophies,kind=this.kind,s=species[kind]
    let detail,strip
    if(shop){
      const r=ranks[index]
      const ready=index===p.level,owned=index<p.level,active=index===p.level-1
      const next=p.marks>=r.price
      const power=Math.round(r.force/ranks[0].force*100)
      const stats=[['Stärke',power+' %'],['Kristallsicht',String(r.zoom).replace('.',',')+'×'],['Reichweite',r.reach+' m']]
      const choice=owned?(active?'Ausgerüstet':'Freigeschaltet'):!ready?'Erst Stufe '+(p.level+1)+' kaufen':!next?'Noch '+markText(r.price-p.marks)+' nötig':'Für '+markText(r.price)+' kaufen'
      detail=`<small class="kicker">Kristallgewehr · Stufe ${index+1}</small><h2>${r.name}</h2>
      <div class="hallStats">${stats.map(a=>row(...a)).join('')}</div>
      <h3>${index===0?'Erste Jagd':'Neue Arten'}</h3>
      <div class="shopAnimals">${r.species.map(id=>`<button data-room="find:${id}" title="Jagdgebiet auf der Karte markieren"><img src="${g.thumbs.get(id)}" alt=""><b>${species[id].short}</b>${icon('pin',17)}</button>`).join('')}</div>
      <div class="shopBottom">${ready?`<div class="nextRank"><div><span>Guthaben</span><b>${p.marks} / ${markText(r.price)}</b></div><i><em style="width:${100*clamp(p.marks/r.price)}%"></em></i></div>`:''}${gold('buy',choice,owned?'check':ready?'up':'lock',!ready||!next)}
      <p>${owned&&index===4?'Du hast die höchste Stufe erreicht. Der T. rex jagt am Roten Grat.':next&&ready?'Du bezahlst mit Marken. Deine Trophäen bleiben in der Halle.':ready?'Sichere deine Funde mit E. Seltene Varianten bringen doppelt so viele Marken.':'Wähle eine Art, um ihr Revier auf der Karte zu markieren.'}</p></div>`
      strip=ranks.map((a,i)=>`<button data-room="show:${i}" class="rankPick ${i===index?'on':''}" style="--metal:${a.color}">
       <span>${slot(i+1)}</span><div><b>${a.name}</b><small>${i<p.level?i===p.level-1?'Aktiv':'Im Besitz':markText(a.price)}</small></div>
       ${icon(i<p.level?'check':i===p.level?'up':'lock',17)}</button>`).join('')
    }else if(now){
      const rare=now.rare?'Seltene Variante':now.lethal?'Jagdtrophäe':'Forschungsprobe'
      const featured=p.featured===now.serial
      detail=this.currentHit?this.report(now):`<small class="kicker">Nr. ${pad(now.serial)} · ${rare}</small>
        <h2>${s.name}</h2>
        <div class="hallScore"><span class="stars">${'★'.repeat(now.tier)}</span>${quality(now)} ${fmt(now.score)} Punkte</div>
        ${this.hasReport?`<button data-room="inspect" class="viewReport">${icon('rig',19)}Treffer inspizieren ${icon('right',17)}</button>`:`<p class="archive">${now.shots?'Diese Trefferaufnahme ist nicht mehr lesbar.':'Für diesen älteren Fund gibt es keine Trefferaufnahme.'}</p>`}
        <div class="hallStats">${row('Fundort',now.place)}${row('Tageszeit',now.time+' Uhr')}${row('Gewicht',fmt(now.mass)+' kg')}${row('Entfernung',now.range+' m')}${row('Schüsse',now.pulses)}
        ${row('Belohnung','+'+markText(now.reward))}</div>
        <h3>Pose</h3>
        <div class="showPoses">${poses.map((q,i)=>`<button data-room="pose:${i}" class="${(now.pose||0)===i?'on':''}">${q}</button>`).join('')}</div>
        ${gold('favorite',featured?'Als Favorit gewählt':'Als Favorit ausstellen',featured?'check':'cup')}`
      const first=clamp(index-4,0,Math.max(0,n-10))
      strip=trophies.slice(first,first+10).map((a,i)=>`<button data-room="show:${i+first}" class="trophyPick ${i+first===index?'on':''}" title="Nr. ${pad(a.serial)} · ${species[a.kind].name}">
        <img src="${g.thumbs.get(a.kind)}" alt="${species[a.kind].name}"><span>${a.serial===p.featured?'★ ':''}${pad(a.serial)}</span></button>`).join('')
    }else{
      detail=`<small class="kicker">Deine Sammlung</small><h2>Platz für deine erste Trophäe</h2>
        <p>Am Bernsteinsee findest du kleine Hypsilophodons. Gehe nach der Jagd zum Tier und drücke E, um die Trophäe zu sichern.</p>
        <p>Mit ${markText(ranks[1].price)} kannst du das Kristallgewehr in der Werkstatt auf Stufe 2 bringen.</p>
        ${gold('return','Zur Jagd','right')}`
      strip=ids.map(k=>`<div class="trophyPick missing"><img src="${g.thumbs.get(k)}" alt="${species[k].name}"></div>`).join('')
    }
    const header=shop?'Ausrüstung · Stufe '+p.level:fmt(p.total)+' '+(p.total===1?'Fund':'Funde')+' · '+ids.filter(id=>p.records[id].count).length+' von '+ids.length+' Arten'
    const canSwitch=shop||n>1
    return `<section class="showroom ${shop?'workshop':this.currentHit?'analysis':'exhibit'}">
      <div class="showHeader">
        <div><small class="kicker">${header}</small><h1>${title}</h1></div>
        <div class="currency" aria-label="${markText(p.marks)}">${icon('cup',18)}<b>${p.marks}</b>${p.marks===1?'Marke':'Marken'}</div>
        <button data-room="switch" class="mini">${icon(shop?'cup':'settings',18)}<span>${shop?'Trophäenraum':'Werkstatt'}</span></button>
        ${square('back','close','Schließen')}
      </div>
      <div class="hallViewport" id="hallViewport" aria-label="Ansicht drehen und zoomen"></div>
      ${this.currentHit?`<div class="scanTools">
        <button data-room="radiograph" class="on">${icon('rig',16)}Röntgen</button>
        <button data-room="outer">${icon('skin',16)}Haut</button>
        <button data-room="enlarge" aria-label="Trefferstelle vergrößern" title="Trefferstelle vergrößern">${icon('zoom',17)}</button>
        <button data-room="replay" aria-label="Treffer abspielen" title="Treffer abspielen">${icon('play',16)}<span>Abspielen</span></button>
      </div><span class="hitPin" hidden><span>${zones[this.currentHit.zone]}</span></span>`:''}
      <div class="showTools">${square('home','back','Ansicht zurücksetzen')}${square('spin','spin','Automatisch drehen')}${square('photo','camera','Foto speichern')}</div>
      <aside class="plaque">${detail}</aside>
      <div class="showFooter">${canSwitch?arrow('prev','left'):''}<div class="showSlides">${strip}</div>${canSwitch?arrow('next','right'):''}</div>
    </section>`
  }
  exhibit(){
    this.inspection?.dispose()
    this.inspection=null
    if(this.specimen){
      this.scene.remove(this.specimen.mesh);this.specimen.mesh.skeleton.dispose();this.specimen=null
    }
    if(this.prop){
      this.scene.remove(this.prop);this.prop.userData.dispose()
      this.prop=null
    }
    if(this.shop){
      this.prop=gearExhibit(this.index+1,this.g.s.mode==='hunt')
      this.prop.scale.setScalar(.696);this.prop.position.y=1.38
      this.scene.add(this.prop);this.height=2.76
      return
    }
    const id=this.kind
    if(!id){this.height=1.6;return}
    if(this.currentHit){
      this.inspection=new Inspection(this.item,this.currentHit,this.material)
      if(this.inspection.readable){this.reset();return}
      // A damaged or incompatible pose must not lock the player out of the hall.
      this.inspection.dispose()
      this.inspection=null
      this.unreadable.add(this.item)
      this.inspectIndex=null
      this.reset()
      this.g.ui.layer.innerHTML=this.template()
    }
    const d=createDinosaur(id,!this.shop&&this.item.rare,this.material)
    this.specimen=d
    const mesh=d.mesh
    this.scene.add(mesh)
    mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
    const mode=this.shop?0:(this.item.pose||0)
    const a={id:5,size:1,x:0,y:0,z:0,speed:0,state:'alert',call:0,lean:0,strike:0,yaw:0,age:1,kind:id,alert:0}
    if(mode===0&&d.spec.temper===1)a.call=.5
    if(mode===1)a.call=1
    if(mode===2){a.state='charge';a.strike=.896;a.speed=d.spec.speed*.323;a._swing=.119;a._tail=id==='stego'}
    for(let n=0;n<12;n++)pose(d,a,3-(11-n)*.032,.032,true)
    mesh.updateMatrixWorld(true);mesh.computeBoundingBox()
    const box=mesh.boundingBox,center=box.getCenter(v3()),dims=box.getSize(v3())
    const k=Math.min(6.6/dims.z,4.52/dims.y,5.9/dims.x)
    mesh.scale.setScalar(k);mesh.position.set(-center.x*k,-box.min.y*k+.003,-center.z*k)
    mesh.rotation.set(0,0,0);mesh.updateMatrixWorld(true)
    this.height=dims.y*k
  }
  showAgain(rebuild=true){
    this.g.ui.layer.innerHTML=this.template()
    this.link(rebuild)
  }
  navigate(index){
    const n=this.shop?ranks.length:this.g.p.trophies.length
    if(!n)return
    this.index=(index+n)%n
    if(this.inspectIndex!=null)this.inspectIndex=this.hasReport?this.item.shots.length-1:null
    this.g.sound.play('click')
    this.reset()
    this.showAgain()
  }
  act(command){
    const g=this.g,p=g.p
    const [cmd,arg]=command.split(':')
    switch(cmd){
      case 'earlier':
      case 'later':
        if(this.currentHit){
          const index=this.inspectIndex+(cmd==='earlier'?-1:1)
          if(!this.item.shots[index])break
          const {skin,close}=this.inspection
          this.inspectIndex=index;this.showAgain()
          if(!this.inspection)break
          this.inspection.skin=skin;this.inspection.close=close
          this.syncButtons()
        }
        break
      case 'inspect':
        if(!this.hasReport)break
        this.inspectIndex=this.item.shots.length-1
        this.auto=false;this.showAgain();break
      case 'exhibit':
        this.inspectIndex=null;this.reset();this.auto=false;this.showAgain();break
      case 'outer':case 'radiograph':
        this.inspection.replayTime=null
        this.inspection.setPath()
        this.inspection.skin=cmd==='outer';this.syncButtons();break
      case 'replay':
        this.inspection.skin=false;this.inspection.replayTime=0
        this.syncButtons();break
      case 'enlarge':
        this.inspection.close=!this.inspection.close;this.zoom=1;this.syncButtons();break
      case 'back':g.back();break
      case 'return':g.begin();break
      case 'switch':g.menu(this.shop?'hall':'shop',true);break
      case 'next':this.navigate(this.index+1);break
      case 'prev':this.navigate(this.index-1);break
      case 'home':
        this.auto=false;this.reset()
        if(this.inspection){this.inspection.close=false;this.syncButtons()}
        this.g.ui.layer.querySelector('[data-room=spin]').classList.remove('on')
        this.update(0);break
      case 'show':this.navigate(+arg);break
      case 'pose':this.item.pose=+arg;g.data.save();this.showAgain();break
      case 'favorite':
        p.featured=p.featured===this.item.serial?null:this.item.serial
        g.sound.play('reward');g.data.save();this.showAgain(false);break
      case 'buy':
        if(this.index===p.level&&upgrade(p)){
          g.sound.play('upgrade');g.ammo=5;g.recharging=0;g.award();this.showAgain()
          el('hallViewport')?.parentElement.classList.add('unlockedNow')
        }
        break
      case 'find':g.findSpecies(arg);break
      case 'photo':
        this.update(0,true);cameraControl(g.canvas,'Urspur-'+(this.shop?'Werkstatt':this.kind||'Halle')+'-'+(this.shop?this.index+1:this.item?.serial||0));break
      case 'spin':
        this.auto=!this.auto;this.g.ui.layer.querySelector('[data-room=spin]').classList.toggle('on',this.auto);break
    }
  }
  syncButtons(){
    const v=this.inspection
    if(!v)return
    const find=key=>this.g.ui.layer.querySelector('[data-room="'+key+'"]')
    for(const [key,on] of [['outer',v.skin],['radiograph',!v.skin],['enlarge',v.close],['replay',v.replayTime!=null]]){
      find(key).classList.toggle('on',on);find(key).setAttribute('aria-pressed',String(on))
    }
    find('earlier').disabled=this.inspectIndex===0
    find('later').disabled=this.inspectIndex===this.item.shots.length-1
    this.g.ui.layer.querySelector('.hitPin span').textContent=v.skin?'Eintritt':zones[this.currentHit.zone]
  }
  link(rebuild=true){
    if(rebuild)this.exhibit()
    this.syncButtons()
    const glass=el('hallViewport'),ui=this.g.ui.layer
    this.viewport=glass
    const hands=this.pointers;hands.clear()
    const gap=()=>{const [a,b]=[...hands.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
    const spinButton=ui.querySelector('[data-room=spin]')
    spinButton.classList.toggle('on',this.auto)
    glass.onpointerdown=e=>{
      hands.set(e.pointerId,{x:e.clientX,y:e.clientY});glass.setPointerCapture(e.pointerId)
      this.auto=false;spinButton.classList.remove('on')
    }
    glass.onpointerup=glass.onlostpointercapture=glass.onpointercancel=e=>hands.delete(e.pointerId)
    glass.onpointermove=e=>{
      const a=hands.get(e.pointerId)
      if(!a)return
      const dx=e.clientX-a.x,dy=e.clientY-a.y,before=hands.size===2?gap():0
      a.x=e.clientX;a.y=e.clientY
      if(before){this.zoom=clamp(this.zoom*gap()/before,.74,1.66);return}
      this.yaw-=dx*.0091
      this.tilt=this.inspection?clamp(this.tilt+dy*.0068,-1.35,1.35):clamp(this.tilt+dy*.0068,.004,.603)
    }
    glass.onwheel=e=>{e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.0019),.74,1.66)}
    glass.ondblclick=()=>this.act(this.inspection?'enlarge':'home')
    ui.querySelector('.showSlides .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
    this.update(0)
  }
  update(dt,photo=false){
    this.t+=dt;this.stage.update(this.t);this.env.time.value=this.t
    if(this.auto)this.yaw+=dt*.246
    if(this.inspection){this.inspection.draw(this,this.viewport.getBoundingClientRect(),photo,dt);return}
    if(this.prop){this.prop.userData.update(dt);this.prop.position.y=1.38+.04*Math.sin(this.t*1.52)}
    const r=this.g.renderer,cam=this.camera
    const w=innerWidth,h=innerHeight,b=this.viewport.getBoundingClientRect()
    const width=photo?w:b.width,height=photo?h:b.height
    const x=photo?w*.5:b.x+width*.5,y=photo?h*.5:b.y+height*.5
    const pixels=Math.max(2,Math.min(width/8.22,height/Math.max(4.96,(this.height||3)+1.62)))
    const targetY=Math.max(1.145,(this.height||2)*.49)
    const length=9.4/this.zoom
    cam.fov=2*Math.atan(h/(2*pixels*9.4))/DEG
    cam.setViewOffset(w,h,w*.5-x,h*.5-y,w,h)
    cam.position.set(Math.sin(this.yaw)*Math.cos(this.tilt)*length,targetY+length*Math.sin(this.tilt),Math.cos(this.yaw)*Math.cos(this.tilt)*length)
    cam.lookAt(0,targetY,0);cam.updateMatrixWorld()
    r.info.reset();r.setRenderTarget(null);r.render(this.scene,cam)
  }
}
