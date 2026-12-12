import * as T from 'three'
import {el,icon,print} from './symbols.js'
import {createSky} from './sky.js'
import {createWater} from './water.js'
import {createLens} from './lens.js'
import {createAtmosphere} from './atmosphere.js'
import {createFlight} from './flight.js'
import {createEffects} from './effects.js'
import {height,biome,camps,createTerrain} from './terrain.js'
import {createFlora} from './flora.js'
import {createCamps} from './camps.js'
import {dinosaurScene} from './dinosaurs.js'
import {Herd} from './animals.js'
import {createBears,BEARS} from './bears.js'
import {makeBear} from './bears-model.js'
import {Soundscape} from './audio.js'
import {createGear} from './gear.js'
import {ids,species} from './species.js'
import {gpu,loading,fail,portraits,cameraControl} from './platform.js'
import {Explorer,makeSpace,goodTarget,nearShot,zoneNames,followTracks} from './player.js'
import {Controls} from './controls.js'
import {collect,data,contractFor,rank} from './expedition.js'
import {HUD} from './hud.js'
import {Menus} from './menus.js'
import {smooth,dist,clamp,damp,wrap,mix,TAU,PI,v3,clockText,fmt} from './math.js'

const intro={x:0,z:-9,yaw:.04,pitch:.049,y:height(0,-9),speed:0,grounded:true}
const ready=a=>a.state==='stasis'||a.state==='fallen'
const DIRECTIONS=[0,-.726,-1.23,-1.82,.572]
const zoomStops=[2,3,5,8,12]

class Game{
  constructor(){
    el('app').innerHTML='<canvas id="world" aria-label="Urspur, frei begehbare 3D-Spielwelt"></canvas><div id="hud"></div><div id="touch"></div><div id="overlay"></div>'
    this.mode='loading';this.playing=false;this.previous=[]
    this.data=data();this.s=this.data.settings;this.p=this.data.profile
    this.wind={x:.925,z:.381};this.snapshot=false;this.playStart=0;this.quality=this.s.quality
    this.lastTime=0;this.t=0;this.titleTime=0;this.qualitySeconds=0;this.elapsedFrames=0
    this.sound=new Soundscape();this.bearPhotos=new Map()
    this.clearSession()
  }
  clearSession(){
    this.readyIn=0;this.charge=0;this.recharging=0;this.lastFire=-6;this.trace=null;this.marked=null
    this.pending=null;this.watched=null;this.watchTime=0;this.watchedBear=null;this.counter=null;this.danger=0;this.flash=0
    this.ping=0;this.pingReady=0;this.traceTime=0;this.tagTime=0;this.compactTrack=null;this.hintAge=0;this.stompTime=0
    this.popups=[];this.badge=null;this.camp=0;this.tower=null;this.context=null;this.scoreClock=0
    this.damageYaw=0;this.wildly=0;this.hitMeta=new Map();this.lastAlert=-1;this.spotTime=0;this.markers=[];this.bearNotice=0
    this.lastCall=null;this.sight=null;this.streak=0;this.justSeen=null
  }
  async init(){
    await loading(9,'Bernsteinsee und Bergkämme')
    this.canvas=el('world')
    this.renderer=gpu(this.canvas);this.renderer.info.autoReset=false
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(47,innerWidth/innerHeight,.065,2800)
    this.env=createSky(this.scene,this.camera,this.quality)
    this.env.wind=this.wind
    this.lens=createLens(this.renderer,this.camera,this.env)
    this.terrain=createTerrain(this.scene,this.env)
    await loading(24,'Wälder und Lager')
    this.flora=createFlora(this.scene,this.env)
    this.campSystem=createCamps(this.scene,this.env)
    this.space=makeSpace([...this.flora.obstacles,...this.campSystem.obstacles])
    this.water=createWater(this.scene,this.env)
    this.air=createAtmosphere(this.scene,this.env)
    this.flight=createFlight(this.scene,this.env)
    await loading(37,'Herden ziehen ins Tal')
    this.player=new Explorer(this.space,this.flora,key=>this.sound.play(key))
    this.herd=new Herd({...this.space,emit:(name,event)=>this.event(name,event)})
    this.titleAnimals=this.herd.animals.map(a=>({...a}))
    this.bearGroup=new T.Group()
    this.scene.add(this.bearGroup)
    this.bears=createBears(this.bearGroup,this.env,{...this.space,emit:(name,event)=>this.event(name,event)})
    this.dinos=dinosaurScene(this.scene,this.env)
    this.thumbs=portraits(this.renderer)
    this.fx=createEffects(this.scene,this.env)
    this.gear=createGear()
    this.ui=new Menus(this);this.hud=new HUD(this)
    this.controls=new Controls(this.canvas,()=>this.mode==='play',k=>this.action(k))
    await loading(49,'Spuren, Schuppen und Gefieder')
    for(let i=0;i<ids.length;i++){
      this.thumbs.get(ids[i])
      if(i%2===1)await loading(50+4*i,'Dinosaurier · '+(i+1)+' von '+ids.length)
    }
    await loading(79,'Licht, Schatten und Spiegelungen')
    this.applySettings()
    this.menu('home')
    this.render(.016)
    await loading(94,'Morgen am Bernsteinsee')
    this.render(.016)
    window.addEventListener('resize',()=>{this.resize();this.render(.001)})
    window.addEventListener('pagehide',()=>this.data.save())
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.data.save()
      this.lastTime=0
    })
    await loading(100,'Das Nebeltal ist bereit')
    this.renderer.setAnimationLoop(time=>this.frame(time))
    if(__DEV__)window.game=this
  }
  resize(){
    const w=innerWidth,h=innerHeight
    const ratio=Math.max(.42,Math.min(devicePixelRatio,[.86,1.176,1.77][this.quality],Math.sqrt([938000,1800000,3320000][this.quality]/(w*h))))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w,h,false)
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.hud?.resize()
  }
  applySettings(){
    this.sound.volume(this.s.volume,this.s.music)
    this.quality=this.s.quality
    this.env.setSkyQuality(this.quality)
    this.renderer.shadowMap.enabled=this.quality>0
    this.flora.setQuality(this.quality);this.resize()
    this.data.save()
    if(this.mode!=='loading'&&this.mode!=='play')this.render(.001)
  }
  titleCamera(){
    const a=this.camera.aspect,t=this.titleTime
    const x=a<1?-1.27:0,z=a<1?-7.15:-9
    this.camera.position.set(x+.111*Math.sin(t*.107),height(x,z)+1.55+.035*Math.sin(t*.377),z+.15*Math.sin(t*.128))
    let heading=a<1?.537:a<1.38?.127:.052
    this.camera.rotation.set(a<1?.084:.057+.006*Math.sin(t*.173),-heading-.008*Math.sin(t*.114),0,'YXZ')
    this.camera.fov=a<1?68:clamp(47*Math.sqrt(1.75/a),40,54)
    this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld()
  }
  begin(){
    if(!this.playing){
      this.player.reset();this.clearSession()
      if(this.p.saved&&this.p.lastCamp>0){
        const c=camps[this.p.lastCamp];this.player.warp(c.x,c.z,DIRECTIONS[this.p.lastCamp])
      }
      this.playStart=this.t
      this.p.saved=true;this.playing=true;this.p.hour=Math.max(0,this.p.hour)%24
      this.data.save();this.ping=this.p.total===0?10:0
    }
    this.resume()
  }
  fresh(){
    this.data.clear();this.player.reset();this.herd.reset();this.bears.reset()
    this.clearSession();this.playing=false;this.menu('home')
  }
  resume(){
    if(!this.playing){this.menu('home');return}
    const was=this.mode
    this.previous=[];this.mode='play';this.controls.reset()
    this.sound.start();this.sound.pause(false)
    this.ui.draw()
    this.controls.lock()
    this.hud.set(true)
    this.lastTime=0
    if(was==='home')this.player.blink=.71
    this.player.camera(this.camera,this.t,this.s,0)
    this.data.save()
    if(!this.data.storage)this.notify('Nur für diese Sitzung gespeichert','danger',4)
  }
  menu(page,back=false){
    if(page==='play'){this.resume();return}
    const old=this.mode
    if(page==='home'){this.previous=[]}
    else if(!back&&old!==page)this.previous.push(old)
    if(page==='down')this.previous=[]
    if(page==='map')this.ui.campFocus=null
    if(page==='settings')this.ui.clearPrompt=false
    this.mode=page
    this.controls.unlock()
    this.charge=0
    this.hud.set(false)
    this.ui.draw()
    this.sound.pause(true)
    if(old!=='loading')this.sound.play('open')
    this.data.save()
  }
  back(){
    if(this.ui.clearPrompt){this.ui.clearPrompt=false;this.ui.draw();return}
    if(this.mode==='down'){this.returnToCamp();return}
    if(this.mode==='play'){this.menu('pause');return}
    if(this.mode==='home')return
    const earlier=this.previous.pop()||(this.playing?'play':'home')
    if(earlier==='play')this.resume()
    else this.menu(earlier,true)
  }
  action(k){
    if(k==='Escape'){this.back();return}
    if(k==='Blur'){if(this.mode==='play')this.menu('pause');return}
    if(this.mode==='loading')return
    const shortcuts={KeyM:'map',KeyH:'help',KeyJ:'journal'}
    if(this.mode!=='play'){
      if(k==='Enter'&&this.mode==='home')this.begin()
      else if(k==='Enter'&&['pause','trophy','down'].includes(this.mode))this.back()
      else if(shortcuts[k]===this.mode)this.back()
      else if(this.mode==='pause'&&shortcuts[k])this.menu(shortcuts[k])
      return
    }
    if(shortcuts[k]){this.menu(shortcuts[k]);return}
    const player=this.player
    switch(k){
      case 'KeyC':player.low=!player.low;break
      case 'Space':player.jump();break
      case 'KeyB':case 'Digit1':case 'Digit2':
        player.binocular=k==='Digit1'?false:k==='Digit2'?true:!player.binocular
        this.controls.fire=this.controls.shot=this.controls.aim=false;this.charge=0;this.sound.play('binocular')
        break
      case 'ZoomIn':case 'Equal':case 'NumpadAdd':
      case 'ZoomOut':case 'Minus':case 'NumpadSubtract':
        if(player.binocular){
          const n=['ZoomIn','Equal','NumpadAdd'].includes(k)?1:-1
          player.zoom=zoomStops[clamp(zoomStops.indexOf(player.zoom)+n,0,zoomStops.length-1)]
          this.sound.play('click')
        }
        break
      case 'KeyQ':this.scan();break
      case 'KeyV':this.s.hud=!this.s.hud;this.data.save();break
      case 'KeyP':this.snapshot=true;break
      case 'KeyE':this.interact();break
      case 'KeyR':
        if(player.energy<.97&&this.recharging<=0){
          this.recharging=.88;this.controls.fire=false;this.charge=0;this.sound.play('ready')
        }
        break
      case 'press':
        if(player.binocular){this.tag();return false}
        if(this.readyIn>0||this.recharging>0||player.energy<.215){
          if(player.energy<.215)this.action('KeyR')
          return false
        }
        return true
    }
  }
  notify(text,icon='check',duration=2.8){
    if(this.popups[0]?.text===text){this.popups[0].ttl=duration;return}
    this.popups.unshift({text,icon,ttl:duration,stamp:this.t})
    this.popups.length=Math.min(3,this.popups.length)
  }
  award(){
    this.data.award(done=>{
      this.badge={name:done.map(e=>e.name).join(' · '),points:done.reduce((sum,c)=>sum+c.bonus,0),ttl:4.15}
      this.sound.play('reward')
    })
    this.data.save()
  }
  event(key,e){
    const a=e.animal
    if(key==='attack'){
      this.player.hurt(e);this.attacker=a.kind
      this.damageYaw=Math.atan2(-e.dx,e.dz)
      this.charge=0;this.controls.fire=false;this.controls.shot=false
      if(this.player.hp<=0)this.player.hp=0
    }else if(key==='wake'){
      this.notify(species[a.kind].short+' ist wieder wach','danger')
      this.hitMeta.delete(a.id)
    }else if(key==='call'){
      this.sound.play('call',e)
      if(dist(a,this.player)<118&&e.type!=='pulse')this.lastCall={kind:a.kind,x:a.x,z:a.z,ttl:3.85}
    }else if(key==='alert'){
      if(this.t-this.lastAlert>5&&dist(a,this.player)<42&&a._counter<=0){this.lastAlert=this.t;this.notify(species[a.kind].short+' ist aufmerksam','eye',2.2)}
    }else if(key==='bearsArrive'){
      this.bearNotice=8
      this.sound.play(key,e);this.notify('Die Gummibärenbande ist auf der Jagd!','spark',5)
    }else if(key==='bearHit'){
      this.herd.daze(e.animal);this.sound.play(key,e)
    }else this.sound.play(key,e)
  }
  waypoint(point){
    this.p.waypoint=point;this.sound.play('ping');this.data.save()
  }
  mapMarkers(){
    const out=[]
    for(const a of this.herd.animals){
      if(!a.visible)continue
      const type=ready(a)?'stasis':this.counter===a?'danger':this.marked===a?'sight':null
      if(type)out.push({x:a.x,z:a.z,type,label:species[a.kind].short})
    }
    const b=this.bears.actors.find(b=>b.visible)
    if(b)out.push({x:b.x,z:b.z,type:'bear',label:'Gummibärenbande'})
    if(this.trace)out.push({...(this.compactTrack||this.trace),type:'trace',label:species[this.trace.kind].short})
    return out
  }
  travel(index){
    if(!Number.isInteger(index)||!camps[index])return
    const c=camps[index]
    this.player.warp(c.x,c.z,DIRECTIONS[index])
    this.p.lastCamp=index;this.camp=index
    if(!this.p.unlocked.includes(index)){
      this.p.unlocked.push(index);this.p.score+=95;this.award()
    }
    this.marked=null;this.trace=this.compactTrack=null
    this.ping=0;this.lastCall=null;this.counter=null;this.bearNotice=0
    this.p.hour=(this.p.hour+.138)%24
    this.resume();this.notify('Angekommen · '+c.name,'camp')
  }
  rest(hour){
    this.p.hour=hour
    this.herd.seed=(this.herd.seed+193)>>>0;this.herd.reset()
    this.hitMeta.clear();this.marked=null;this.trace=this.compactTrack=null;this.counter=null
    this.ping=this.pingReady=this.bearNotice=0;this.lastCall=null;this.popups.length=0
    this.player.hp=100;this.player.stamina=100;this.player.energy=1;this.player.blink=.89
    this.player.damageFlash=0;this.bears.reset()
    this.resume();this.notify('Ausgeruht · '+clockText(hour)+' Uhr',hour>19?'moon':'sun')
  }
  returnToCamp(){
    this.player.hp=100;this.player.energy=1;this.player.damageFlash=0
    this.travel(this.p.lastCamp)
  }
  encounter(){
    this.resume()
    if(!this.bears.summon(this.player))this.notify('Auf einer freien Wiese ist mehr Platz.','spark')
  }
  scan(){
    if(this.pingReady>0){this.notify('Fährtensuche in '+Math.ceil(this.pingReady)+' s bereit','track',1.45);return}
    this.ping=11;this.pingReady=13;this.sound.play('ping')
    if(this.trace&&this.compactTrack){
      this.traceTime=78
      this.notify(species[this.trace.kind].short+' · Nächster Abdruck in '+Math.round(dist(this.player,this.compactTrack))+' m','track')
      return
    }
    let closest=null,l=150
    for(const f of this.herd.tracks){
      if(f.read||f.animalId===this.trace?.animalId)continue
      if(dist(f,this.player)<l){l=dist(f,this.player);closest=f}
    }
    if(closest){this.trace=null;this.compactTrack=closest;this.notify('Nächste Fährte · '+Math.max(1,Math.round(l))+' m','track')}
    else this.notify('Keine frische Fährte in der Nähe','track')
  }
  tag(){
    if(!this.sight){this.notify('Halte einen Dino im Fernglas','lens');return}
    const a=this.sight
    this.marked=a;this.tagTime=68;this.discover(a)
    this.sound.play('ping');this.notify(species[a.kind].short+' markiert','pin')
  }
  discover(a){
    if(!this.p.observed.includes(a.kind)){
      this.p.observed.push(a.kind)
      if(!this.p.seen.includes(a.kind))this.p.seen.push(a.kind)
      this.notify('Im Feldbuch · '+species[a.kind].name,'book')
      this.sound.play('discover');this.award()
    }
  }
  interact(){
    const c=this.context,p=this.player
    if(p.binocular){this.tag();return}
    if(!c){
      if(this.sight)this.notify('Mit B durchs Fernglas schauen','lens',2.4)
      else this.scan()
      return
    }
    if(c.type==='claim'){
      const a=c.item,record=this.hitMeta.get(a.id)
      if(!ready(a)||!record)return
      this.lastTrophy=collect(this.p,a,record,this.p.hour)
      this.herd.claim(a);this.hitMeta.delete(a.id)
      if(this.trace?.animalId===a.id||this.compactTrack?.animalId===a.id)this.trace=this.compactTrack=null
      if(this.marked===a)this.marked=null
      this.context=null;this.sound.play('claim');this.award();this.menu('trophy')
    }else if(c.type==='track'){
      const trace=c.item
      if(!trace.read){trace.read=true;this.p.traces++}
      this.trace=trace;this.traceTime=78;this.ping=7;this.compactTrack=null
      this.sound.play('track')
      this.award()
      const direction=['N','NO','O','SO','S','SW','W','NW'][(Math.round(Math.atan2(Math.sin(trace.yaw),-Math.cos(trace.yaw))*4/PI)+8)%8]
      this.notify(species[trace.kind].name+' · '+(trace.age<52?'Frische Fährte':'Ältere Fährte')+' nach '+direction,'track',3.2)
    }else if(c.type==='camp'){
      this.camp=c.item;this.menu('camp')
    }else if(c.type==='tower'){
      const tower=c.item
      p.warp(tower.top.x,tower.top.z,-1.42,tower.top.y);p.tower=tower;p.pitch=-.174
      this.sound.play('land');this.notify('Aussichtsturm · '+camps[tower.index].name,'mountain')
    }else if(c.type==='descend'){
      const b=p.tower.base
      p.warp(b.x,b.z,p.yaw);this.sound.play('land')
    }
  }

  fire(){
    const pl=this.player,aim=this.camera.getWorldDirection(v3()),start=this.camera.position.clone()
    const amount=this.charge,lethal=this.s.mode==='hunt'
    this.charge=0
    if(pl.binocular||this.readyIn>0||this.recharging>0||pl.energy<.215)return
    this.p.shots++
    this.lastFire=this.t;this.readyIn=.38
    pl.energy=Math.max(0,pl.energy-(.203+.122*amount));pl.shake+=.008+.017*amount
    this.gear.fire();this.sound.play('pulse',{power:amount})
    const range=129+119*amount
    const cap=this.space.march(start,aim,range)
    const result=this.dinos.trace(start,aim,cap)
    const point=result?.point||start.clone().addScaledVector(aim,cap)
    const hit=result?.animal
    this.fx.pulse(point,.414+amount*.61,!!hit,lethal,this.gear.tip())
    if(hit&&goodTarget(hit)){
      this.p.hits++
      const distance=Math.max(1,Math.round(dist(hit,pl)))
      const record=this.hitMeta.get(hit.id)
      if(!record||record.generation!==hit.generation||hit.progress<=0){
        this.hitMeta.set(hit.id,{generation:hit.generation,pulses:1,range:distance,
          tracked:this.trace?.animalId===hit.id,alerted:hit.alert>.62||hit.state==='charge'||hit.state==='stalk'||hit.state==='flee'})
      }else{record.pulses++;record.range=Math.max(distance,record.range)}
      const power=(.434+.731*smooth(0,1,amount))*(1-smooth(88,247,distance)*.204)
      const finished=this.herd.hit(hit,power,pl,lethal)
      this.flash=1
      this.lastHit=hit
      if(finished){
        this.sound.play('stasis',{...point,power:amount})
        this.notify(species[hit.kind].short+(lethal?' erlegt':' in Stasis')+' · '+distance+' m',lethal?'medal':'stasis',3.3)
        this.marked=hit;this.tagTime=90
      }else{
        this.sound.play('impact',{...point,power:amount})
        this.notify('Treffer · '+species[hit.kind].short+' greift an','danger',2.45)
        this.marked=hit;this.tagTime=45
      }
    }else if(!hit){
      const almost=nearShot(this.herd.animals,start,aim,cap)
      if(almost&&this.herd.provoke(almost,pl)){
        this.notify('Knapp vorbei · '+species[almost.kind].short+' greift an','danger',2.8)
        this.marked=almost;this.tagTime=23
      }else this.notify('Daneben','cross',1.18)
      this.sound.play('miss',point)
    }
    this.herd.scare(pl.x,pl.z,26)
    this.herd.scare(point.x,point.z,18)
  }
  observe(dt){
    const player=this.player,cam=this.camera,direction=cam.getWorldDirection(v3())
    const delta=v3(),target=v3(),location=v3()
    let sight=null,bear=null,closest=Infinity,bs=Infinity
    this.onBody=false
    for(const d of this.dinos.all.values()){
      if(!d.mesh.visible||!d.a?.visible)continue
      const a=d.a,S=species[a.kind],distance=dist(player,a)
      if(distance>(player.binocular?385:player.aim>.5?149:50))continue
      const r=S.view*a.size
      const scorePoint=(x,y,z,reach)=>{
        target.set(x,y,z);delta.subVectors(target,cam.position)
        const along=direction.dot(delta)
        if(along<=0)return
        const score=Math.sqrt(Math.max(0,delta.lengthSq()-along*along))/(reach+Math.max(1,along)*.00096*cam.fov)
        if(score>=closest||score>1)return
        if(this.space.occluded(cam.position,target))return
        closest=score;sight=a
        this.onBody=delta.lengthSq()-along*along<reach*reach*.68
      }
      scorePoint(a.x,a.y+(a.state==='fallen'?.42:1)*r,a.z,r*.629)
      if(distance<138||player.binocular){
        d.rig.head.getWorldPosition(location)
        scorePoint(location.x,location.y,location.z,r*.523)
      }
    }
    for(const b of this.bears.actors)if(b.visible){
      target.set(b.x,b.y+b.height*.59,b.z)
      delta.subVectors(target,cam.position)
      const along=direction.dot(delta)
      if(along<.04||along>(player.binocular?124:44))continue
      const score=Math.sqrt(Math.max(0,delta.lengthSq()-along**2))/(b.height*.62+along*.00097*cam.fov)
      if(score>=bs||score>1||this.space.occluded(cam.position,target))continue
      bs=score;bear=b
    }
    if(bear){
      if(this.watchedBear!==bear){this.bearTimer=0;this.watchedBear=bear}
      this.bearTimer+=dt
      this.bearNotice=Math.max(this.bearNotice,1.33)
      if(this.bearTimer>.33&&!this.p.bears.includes(bear.id)){
        const name=BEARS.find(k=>k.id===bear.id)?.name
        this.p.bears.push(bear.id);this.p.score+=175
        this.notify(name+' entdeckt · +175 Punkte','spark',3)
        this.sound.play('discover');this.data.save()
        if(this.p.bears.length===6)this.notify('Alle sechs Bären entdeckt · Ruf im Feldbuch verfügbar','spark',4.63)
      }
      sight=null
    }else this.watchedBear=null
    this.sight=sight
    if(sight!==this.watched){this.watchTime=0;this.watched=sight}
    if(sight&&player.binocular){
      this.watchTime+=dt
      if(this.watchTime>.54)this.discover(sight)
    }
  }
  nearby(dt){
    const p=this.player
    let best=null,priority=Infinity, nearestAttack=null,attackRange=203,closestTrack=Infinity
    const put=(n,type,item,text)=>{if(n<priority){priority=n;best={type,item,text}}}
    if(p.tower)put(-5,'descend',p.tower,'Hinabsteigen')
    else{
      for(const tower of this.campSystem.towers)if(dist(p,tower.base)<2.78)put(-4,'tower',tower,'Aussichtsturm besteigen')
      for(let i=0;i<camps.length;i++){
        const c=camps[i],d=dist(p,c)
        if(d<9.91){
          if(!this.p.unlocked.includes(i)){
            this.p.unlocked.push(i);this.p.score+=95
            this.notify('Lager '+c.name+' entdeckt · +95 Punkte','camp',4)
            this.sound.play('discover');this.award()
          }
          this.p.lastCamp=i
          if(d<6.28)put(6,'camp',i,'Rasten und reisen')
        }
      }
      for(const tr of this.herd.tracks){
        if(tr.read||this.trace?.animalId===tr.animalId)continue
        const d=dist(tr,p)
        if(d>4.45||d>closestTrack)continue
        const facing=((tr.x-p.x)*Math.sin(p.yaw)-(tr.z-p.z)*Math.cos(p.yaw))/Math.max(.001,d)
        if(d>2&&facing<.07)continue
        closestTrack=d
        put(d+.6,'track',tr,'Fährte untersuchen')
      }
    }
    let collecting=0,tag=null
    for(const a of this.herd.animals)if(a.visible){
      const d=dist(p,a)
      if(ready(a)){
        if(!p.tower&&d<5.43+species[a.kind].radius*1.35)put(-15+d,'claim',a,a.state==='fallen'?'Trophäe sichern':'Probe nehmen und freilassen')
        collecting++;if(!tag||dist(p,tag)>d)tag=a
      }
      if((a.state==='charge'||a.state==='stalk')&&d<attackRange){
        nearestAttack=a;attackRange=d
      }
      if(d<47&&a.speed>.19){
        const beat=((this.t*(1.15+Math.min(3,a.speed*.33)))|0)
        if(a._lastBeat!==beat&&this.stompTime<=0&&species[a.kind].mass>900){
          this.stompTime=.19;this.sound.play('stomp',{animal:a,power:clamp(.19+a.speed*.104)})
        }
        a._lastBeat=beat
      }
    }
    this.collecting=collecting;this.closestTrophy=tag
    this.context=best
    this.counter=nearestAttack
    this.danger=damp(this.danger,nearestAttack?.47+.53*smooth(44,4,attackRange):0,3.54,dt)
    if(this.p.waypoint&&dist(p,this.p.waypoint)<4.4){this.notify('Wegpunkt erreicht','flag');this.waypoint(null)}
    if(this.marked&&(!this.marked.visible||this.tagTime<=0))this.marked=null
    if(this.trace){
      const route=followTracks(this.herd.tracks,this.trace,p)
      if(this.trace!==route.step){this.trace=route.step;this.traceTime=78}
      this.compactTrack=route.target
      if(this.traceTime<=0||this.trace.age>=150)this.trace=this.compactTrack=null
    }else if(!this.ping)this.compactTrack=null
  }
  update(dt){
    const p=this.player
    this.t+=dt;this.p.playtime+=dt;this.hintAge+=dt;this.scoreClock+=dt
    const speed=this.p.hour>18.75||this.p.hour<5.35?.0164:.0074
    this.p.hour=(this.p.hour+speed*dt)%24
    for(const name of ['ping','pingReady','recharging','stompTime','tagTime','traceTime','bearNotice','readyIn'])this[name]=Math.max(0,this[name]-dt)
    if(this.lastCall&&(this.lastCall.ttl-=dt)<=0)this.lastCall=null
    if(this.badge&&(this.badge.ttl-=dt)<=0)this.badge=null
    if(this.popups.length)this.popups=this.popups.filter(msg=>(msg.ttl-=dt)>0)
    this.flash=Math.max(0,this.flash-dt*3.07)
    this.windSpeed=.54+.25*Math.sin(this.t*.063)+.119*Math.cos(this.t*.152)
    const wa=1.227+.837*Math.sin(this.t*.034)+.0228*this.t
    this.wind.x=Math.sin(wa);this.wind.z=Math.cos(wa)
    p.update(dt,this.controls,this.herd.animals,this.t,this.s)
    this.p.walked+=dt*p.speed
    this.herd.update(dt,p,this.wind)
    this.bears.update(dt,p,this.herd.animals)
    if(p.hp<=0){this.p.downs++;this.sound.play('faint');this.menu('down');return}
    if(this.recharging>0)p.energy=clamp(p.energy+dt*1.51)
    else if(this.t-this.lastFire>.928&&!this.controls.fire)p.energy=clamp(p.energy+dt*.244)
    if(this.controls.fire&&!p.binocular)this.charge=clamp(this.charge+dt*1.285)
    if(!this.controls.fire&&!this.controls.shot)this.charge=0
    p.camera(this.camera,this.t,this.s,this.charge)
    this.nearby(dt)
    this.sound.update(dt,p,{hour:this.p.hour,biome:p.zone,water:clamp(1-Math.max(0,p.y)/5),wind:this.windSpeed,danger:this.danger,charge:this.charge,fires:this.campSystem.fires})
    if(this.scoreClock>6){this.scoreClock=0;this.data.save()}
  }
  render(dt){
    const cam=this.camera,pl=this.player
    const menu=!this.playing||this.mode==='home'||this.previous[0]==='home'
    const t=menu?this.titleTime:this.t
    const p=menu?intro:pl,hour=menu?7.43:this.p.hour,animals=menu?this.titleAnimals:this.herd.animals
    this.bearGroup.visible=!menu
    if(menu)this.titleCamera()
    else pl.camera(cam,t,this.s,this.charge)
    this.renderer.info.reset()
    this.env.updateSky(t,hour,.14+.081*Math.sin(t*.028))
    this.terrain.update?.(dt,p)
    this.flora.update(dt,p,animals,this.wind)
    this.campSystem.update(dt,p,this.wind)
    this.dinos.update(dt,animals,t,menu)
    this.flight.update(dt,p);this.air.update(dt,p)
    const noGear=this.snapshot||menu
    this.gear.update(dt,{hunt:this.s.mode==='hunt',time:t,speed:p.speed,crouch:!!p.crouch,aim:pl.aim,charge:this.charge,energy:pl.energy,
      hidden:noGear||pl.binocular,sprint:!!p.sprint,lookX:pl.velocityX,lookY:pl.velocityZ,aspect:cam.aspect,
      daylight:this.env.daylight.value,quality:this.quality,sunDir:this.env.sunDir.clone().transformDirection(cam.matrixWorldInverse)})
    if(!menu&&this.mode==='play'){
      if(this.controls.shot){this.controls.shot=false;this.fire()}
      this.observe(dt)
    }
    this.fx.update(dt,t,p,animals,this.dinos.all,menu?[]:this.herd.tracks,menu?0:this.ping,menu?-1:this.trace?.animalId)
    this.water.reflect(this.renderer,p,animals)
    const s=this.sight
    const focus=menu?14.6:s?Math.max(1,dist(pl,s)):26
    const aperture=menu?2.54:this.snapshot?2.71:pl.binocular?.963:pl.aim*1.15
    this.lens(this.scene,{focus,aperture,exposure:.817+(1-this.env.daylight.value)*.479,vignette:menu?1.32:1.04+pl.aim*.256})
    if(this.snapshot){
      this.snapshot=false;cameraControl(this.canvas,'Urspur-'+(zoneNames[pl.zone]||'Nebeltal')+'-'+Math.round(t))
      this.notify('Foto gespeichert','camera',1.67)
    }
    if(!noGear)this.gear.render(this.renderer)
    if(this.mode==='play')this.hud.update(dt)
  }
  frame(now){
    if(document.hidden)return
    this.controls.poll()
    if(this.mode!=='home'&&this.mode!=='play')return
    const delta=this.lastTime?(now-this.lastTime)*.001:.016
    const frameLimit=this.mode==='home'?1/45:1/116
    if(delta<frameLimit-.001)return
    const dt=clamp(delta,.001,.083);this.lastTime=now
    if(this.mode==='play'){
      this.update(dt)
      if(this.mode!=='play')return
      this.qualitySeconds+=delta;this.elapsedFrames++
      if(this.qualitySeconds>=5){
        this.fps=this.elapsedFrames/this.qualitySeconds
        if(this.s.auto&&this.fps<35&&this.quality>0){
          this.quality--;this.env.setSkyQuality(this.quality);this.renderer.shadowMap.enabled=this.quality>0
          this.flora.setQuality(this.quality);this.resize()
        }
        this.elapsedFrames=this.qualitySeconds=0
      }
    }else this.titleTime+=dt
    this.render(dt)
  }
  bearPicture(id){
    if(!this.bearPhotos.has(id)){
      const world=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
      const {obj,height:h}=makeBear(id,new T.MeshLambertMaterial({vertexColors:true}),true)
      const d=new T.DirectionalLight(0xffe6c6,2.77);d.position.set(1,2,2)
      world.add(obj,new T.HemisphereLight(0xdff4ff,0xdac6af,2.276),d)
      obj.position.y=-.17*h;camera.position.set(0,h*.48,5);camera.lookAt(0,h*.48,0)
      camera.zoom=1.66/h;camera.updateProjectionMatrix()
      const m=new T.WebGLRenderTarget(196,196,{samples:4})
      m.texture.colorSpace=T.SRGBColorSpace
      const r=this.renderer,bg=r.getClearColor(new T.Color()),alpha=r.getClearAlpha(),previous=r.getRenderTarget()
      r.setRenderTarget(m);r.setClearColor(0,0);r.render(world,camera)
      const canvas=document.createElement('canvas');canvas.width=canvas.height=196
      const ctx=canvas.getContext('2d'),image=ctx.createImageData(196,196),pixels=new Uint8Array(196*196*4)
      r.readRenderTargetPixels(m,0,0,196,196,pixels);r.setRenderTarget(previous);r.setClearColor(bg,alpha)
      for(let i=0;i<196;i++)image.data.set(pixels.subarray(784*i,784*(i+1)),784*(195-i))
      ctx.putImageData(image,0,0);this.bearPhotos.set(id,canvas.toDataURL());m.dispose()
      obj.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();o.skeleton?.dispose()}})
    }
    return '<img src="'+this.bearPhotos.get(id)+'" alt="">'
  }
}

new Game().init().catch(fail)
