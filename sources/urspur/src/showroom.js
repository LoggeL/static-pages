import * as T from 'three'
import {gearExhibit} from './gear.js'
import {createLodge} from './lodge.js'
import {createDinosaur,dinosaurMaterial,pose} from './dinosaurs.js'
import {icon,el} from './symbols.js'
import {species,ids} from './species.js'
import {ranks,tierFor,markText,upgrade,bounty} from './progression.js'
import {clamp,fmt,v3,DEG,smooth} from './math.js'
import {cameraControl} from './platform.js'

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
    this.last=0;this.pointers=new Map()
  }
  open(mode,index){
    const p=this.g.p
    this.shop=mode==='shop'
    this.index=this.shop?(index??Math.min(4,p.level)):(index??Math.max(0,p.trophies.findIndex(o=>o.serial===p.featured)))
    this.g.ui.requested=null
    this.auto=false
    this.reset()
    return this.template()
  }
  reset(){
    this.yaw=(this.shop?14:64)*DEG;this.tilt=(this.shop?6:10)*DEG;this.zoom=1
    this.pointers.clear()
  }
  get item(){return this.g.p.trophies[this.index]}
  get kind(){return this.shop?ranks[this.index].species[0]:this.item?.kind}
  template(){
    const {g,shop,index}=this,p=g.p
    const n=p.trophies.length
    const now=this.item
    const title=shop?'Werkstatt':'Trophäenraum'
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
      detail=`<small class="kicker">Nr. ${pad(now.serial)} · ${rare}</small>
        <h2>${s.name}</h2>
        <div class="hallScore"><span class="stars">${'★'.repeat(now.tier)}</span>${fmt(now.score)} Punkte</div>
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
    return `<section class="showroom ${shop?'workshop':'exhibit'}">
      <div class="showHeader">
        <div><small class="kicker">${header}</small><h1>${title}</h1></div>
        <div class="currency">${medal(p.marks)}</div>
        <button data-room="switch" class="mini">${icon(shop?'cup':'settings',18)}<span>${shop?'Trophäenraum':'Werkstatt'}</span></button>
        ${square('back','close','Schließen')}
      </div>
      <div class="hallViewport" id="hallViewport" aria-label="Ansicht drehen und zoomen"></div>
      <div class="showTools">${square('home','back','Ansicht zurücksetzen')}${square('spin','spin','Automatisch drehen')}${square('photo','camera','Foto speichern')}</div>
      <aside class="plaque">${detail}</aside>
      <div class="showFooter">${canSwitch?arrow('prev','left'):''}<div class="showSlides">${strip}</div>${canSwitch?arrow('next','right'):''}</div>
    </section>`
  }
  exhibit(){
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
    this.g.sound.play('click')
    this.reset()
    this.showAgain()
  }
  act(command){
    const g=this.g,p=g.p
    const [cmd,arg]=command.split(':')
    switch(cmd){
      case 'back':g.back();break
      case 'return':g.begin();break
      case 'switch':g.menu(this.shop?'hall':'shop',true);break
      case 'next':this.navigate(this.index+1);break
      case 'prev':this.navigate(this.index-1);break
      case 'home':this.auto=false;this.reset();this.update(0);break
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
  link(rebuild=true){
    if(rebuild)this.exhibit()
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
      this.tilt=clamp(this.tilt+dy*.0068,.004,.603)
    }
    glass.onwheel=e=>{e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.0019),.74,1.66)}
    glass.ondblclick=()=>this.reset()
    ui.querySelector('.showSlides .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
    this.update(0)
  }
  update(dt,photo=false){
    this.t+=dt;this.stage.update(this.t);this.env.time.value=this.t
    if(this.auto)this.yaw+=dt*.246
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
