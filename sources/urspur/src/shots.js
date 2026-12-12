import {createCrystal} from './crystal.js'
import {createXray,xrayDuration} from './xray.js'
import {rexFinale,finaleDuration} from './rex-finale.js'
import {goodTarget,nearShot} from './player.js'
import {gearOf,canHunt,crystalPower,highlights,tierFor} from './progression.js'
import {species} from './species.js'
import {evaluateImpact,zoneName,maxShots} from './impact.js'
import {clamp,smooth,v3} from './math.js'
import {el,icon} from './symbols.js'

export class Shots{
  constructor(g){
    this.g=g
    this.crystal=createCrystal(g.scene,g.env,g.space)
    this.xray=createXray(g.scene,g.env)
    this.ongoing=null
    const box=document.createElement('div')
    box.id='cut';box.hidden=true
    box.innerHTML=`<div id="cutBurn"></div><div id="cutRed"></div><div id="cutBlack"></div><div id="cinemaTop"></div><div id="cinemaBase"><div id="cutText"></div><button id="cutSkip" aria-label="Szene überspringen"><kbd>Leertaste</kbd> Überspringen ${icon('more',17)}</button></div><i id="cutTimer"></i>`
    el('app').insertBefore(box,el('overlay'));this.box=box
    el('cutSkip').onclick=()=>this.end(true)
  }
  shoot(){
    const g=this.g,p=g.player
    if(p.binocular||g.readyIn>0||g.recharging>0||g.ammo<1||this.ongoing||g.film||g.quad.riding)return
    const dir=g.camera.getWorldDirection(v3()),start=g.camera.position.clone(),lethal=g.s.mode==='hunt'
    const spec=gearOf(g.p)
    g.p.shots++;g.ammo--;p.energy=g.ammo/5
    g.lastFire=g.t;g.readyIn=spec.delay
    p.shake+=.031;g.gear.fire();g.sound.play('crystal',{power:1})
    const surface=dir.y<-.00001?-start.y/dir.y:Infinity
    const cap=Math.min(surface,g.space.march(start,dir,spec.reach))
    const result=g.dinos.trace(start,dir,cap)
    const end=result?.point??start.clone().addScaledVector(dir,cap)
    const hit=result?.animal
    const distance=Math.max(1,Math.round(result?.distance??cap))
    const shot={start,end,dir,lethal,hit,distance,water:!hit&&cap===surface,almost:!hit?nearShot(g.herd.animals,start,dir,cap):null,
      generation:hit?.generation,power:crystalPower(g.p,distance),time:0,duration:.122+.282*clamp(distance/232)}
    if(hit&&goodTarget(hit)){
      const previous=g.hitMeta.get(hit.id)
      shot.record=previous&&hit.progress>0&&previous.generation===hit.generation?
        {...previous,pulses:previous.pulses+1,range:Math.max(distance,previous.range)}:
        {generation:hit.generation,pulses:1,range:distance,tracked:g.trace?.animalId===hit.id,alerted:hit.alert>.62||['charge','stalk','flee'].includes(hit.state)}
      const r=shot.record
      r.level=g.p.level
      if(canHunt(g.p,hit.kind)){
        const {report,power}=evaluateImpact(result,dir,shot.power,r.level,distance)
        shot.power=power
        r.shots=[...(r.shots||[]),report].slice(-maxShots)
        const final=hit.progress+power/species[hit.kind].resistance>=1-1.e-6
        r.epic=!!(final&&lethal&&highlights(g.s.cinema,g.p,hit,r))
      }
    }
    // The sound carries even on a complete miss. The animal directly
    // involved responds to the actual hit or near miss at the end of flight.
    g.herd.startle(start.x,start.z,70,hit||shot.almost)
    const epic=shot.record?.epic
    const launch=epic||p.aim>.75?start:g.gear.tip()
    if(launch!==start){launch.z=.82;launch.unproject(g.camera)}
    this.crystal.begin(launch,end,hit?.kind==='hypsi'||hit?.kind==='raptor',lethal)
    if(epic){
      const duration=1.135+.462*clamp(distance/78)
      this.start({kind:'crystal',t:0,shot,duration,total:duration+xrayDuration,d:g.dinos.all.get(hit.id)})
      g.sound.play('bulletTime',{duration})
    }else{
      this.ongoing=shot
    }
  }
  advance(dt,finish=false){
    const s=this.ongoing
    if(!s)return
    s.time+=dt
    if(s.time>=s.duration||finish){
      this.ongoing=null;this.crystal.end()
      this.impact(s)
    }else this.crystal.update(this.g.camera,s.time/s.duration,dt,false)
  }
  impact(shot){
    const g=this.g,p=g.player
    const {hit,distance,almost,end,dir,power,record,lethal}=shot
    if(shot.water){
      g.water.splash(end.x,end.z,.92)
      g.debris.burst(end.x,end.z,.72,true)
      g.sound.play('splash',end)
    }else g.fx.pulse(end,hit?.68:.325,!!hit,lethal,dir)
    if(hit&&record&&hit.generation===shot.generation&&goodTarget(hit)){
      const id=hit.kind,name=species[id].short
      g.p.hits++
      if(species[id].aquatic&&end.y<.35){
        g.water.splash(end.x,end.z,.66,.28);g.debris.burst(end.x,end.z,.32,true)
      }
      if(!canHunt(g.p,id)){
        g.herd.provoke(hit,p)
        g.flash=.6
        g.notify(name+' · Stufe '+tierFor(id)+' nötig · Werkstatt mit U','danger',3.84)
        g.marked=hit;g.tagTime=32
        g.sound.play('miss',end)
      }else{
        const speed=hit.speed||0
        g.hitMeta.set(hit.id,record)
        const detail=record.shots.at(-1)
        detail.before=Math.min(999,Math.round(hit.progress*1000))
        const finished=g.herd.hit(hit,power,p,lethal)
        detail.after=finished?1000:Math.min(999,Math.round(hit.progress*1000))
        g.flash=1;g.lastHit=hit;g.marked=hit;g.tagTime=finished?241:45
        if(finished){
          if(lethal)hit.fall={x:end.x,y:end.y,z:end.z,dx:dir.x,dy:dir.y,dz:dir.z,speed}
          g.sound.play(lethal?'impact':'stasis',{...end,power:1})
          g.notify(name+(lethal?' erlegt':' in Stasis')+' · '+zoneName(detail)+' · '+distance+' m',lethal?'medal':'stasis',3.3)
        }else{
          g.sound.play('impact',{...end,power:.74})
          g.notify(zoneName(detail)+' · '+name+' überlebt und greift an','danger',2.65)
        }
      }
    }else if(!hit){
      if(almost&&goodTarget(almost)&&g.herd.provoke(almost,p)){
        g.notify('Knapp vorbei · '+species[almost.kind].short+' greift an','danger',2.8)
        g.marked=almost;g.tagTime=30
      }else if(!shot.water)g.notify('Daneben','cross',1.18)
      if(!shot.water)g.sound.play('miss',end)
    }
    g.herd.scare(end.x,end.z,18)
    if(!g.ammo)g.reload()
    g.data.save()
  }
  start(film){
    const g=this.g
    g.film=film
    film.near=g.camera.near
    this.box.hidden=false
    this.box.className=film.kind==='rex'?'bite':''
    const s=film.shot
    el('cutText').innerHTML=film.kind==='rex'?'':`<small>ZEITLUPE</small><span>${species[s.hit.kind].name}</span> <b>${s.distance} m</b>`
    for(const n of ['cutBurn','cutBlack','cutRed'])el(n).style.opacity=0
    el('cutTimer').style.transform='scaleX(0)'
    g.controls.reset();g.hud.set(false)
    g.quad.layer.visible=false
    g.bearGroup.visible=false
    g.env.uni.lamp.value.w=0
    g.camera.near=.019;g.camera.updateProjectionMatrix()
    g.lastTime=0
  }
  bite(animal){
    const g=this.g
    if(!g.s.frights||!animal||g.film)return false
    const d=g.dinos.all.get(animal.id)
    if(!d)return false
    this.ongoing=null;this.crystal.end()
    this.start({kind:'rex',animal,d,t:0,total:finaleDuration})
    g.sound.play('rexFinale',{duration:finaleDuration})
    return true
  }
  tick(dt){
    const g=this.g,f=g.film
    if(!f)return
    const c=g.camera
    f.t+=dt
    if(f.t>=f.total){this.end(false);return}
    let lens
    if(f.kind==='rex'){
      const pass=rexFinale(f.d,f.animal,c,f.t,dt,g.player)
      el('cutRed').style.opacity=pass.red
      el('cutBlack').style.opacity=pass.black
      lens={aperture:0,sun:false,grade:.41,vignette:1.55,exposure:.927+(1-g.env.daylight.value)*.59}
    }else if(f.t<f.duration){
      lens=this.crystal.update(c,f.t/f.duration,dt,true)
      el('cutBurn').style.opacity=clamp(lens.flash)
    }else{
      const s=f.shot,t=f.t-f.duration
      if(!f.cutaway){
        f.cutaway=true;this.crystal.end()
        const report=s.record.shots.at(-1)
        this.xray.begin(f.d,s.end,s.dir,s.start,report.end)
        g.sound.play('xray',{duration:xrayDuration})
        el('cutText').querySelector('small').textContent='Röntgenansicht · '+zoneName(report)
      }
      this.xray.update(c,t,dt)
      el('cutBurn').style.opacity=smooth(.212,0,t)
      el('cutBlack').style.opacity=smooth(xrayDuration-.163,xrayDuration,t)
      lens={aperture:0,sun:false,exposure:.87,vignette:1.23}
    }
    el('cutTimer').style.transform='scaleX('+(f.t/f.total).toFixed(4)+')'
    g.renderer.info.reset()
    if(!f.cutaway)g.water.reflect(g.renderer,g.player,g.herd.animals,g.dinos.all)
    g.lens(g.scene,lens)
  }
  end(skip){
    const g=this.g,f=g.film
    if(!f)return
    if(skip)g.sound.skipScene()
    if(f.cutaway)this.xray.end()
    if(f.d?.vapor)f.d.vapor.visible=false
    this.crystal.end()
    g.film=null;this.box.hidden=true
    g.camera.near=f.near;g.camera.updateProjectionMatrix()
    g.lastTime=0;g.controls.reset()
    if(f.kind==='rex'){
      g.sound.play('faint');g.menu('down')
      return
    }
    g.player.aim=0;g.player.shake=.014;g.player.blink=skip?.261:.952
    g.player.camera(g.camera,g.t,g.s,0)
    this.impact(f.shot)
    g.hud.set(true)
    g.render(.001)
  }
}
