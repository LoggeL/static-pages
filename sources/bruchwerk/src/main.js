import binary from '../engine/bruchkern.wasm'
import {V,clamp} from './math.js'
import {Kernel} from './kernel.js'
import {Simulation,H,tools} from './simulation.js'
import {Renderer} from './render.js'
import {Effects} from './effects.js'
import {Camera} from './camera.js'
import {Controls} from './input.js'
import {Sound} from './sound.js'
import {FrameBudget} from './quality.js'
import {Replay} from './replay.js'
import {DistrictMap} from './map.js'
import {getJob,Contract,route,pathFor,chapters} from './campaign.js'
import {HUD,byId} from './ui.js'

const asset=key=>globalThis.__BRUCHWERK_ASSETS__?.[key]??'assets/'+key
const qualityNames=['Sparsam','Normal','Hoch','Ultra']
function readProfile(){
  try{return JSON.parse(localStorage.getItem('bruchwerk-v1'))||{}}catch{return {}}
}
export class Game{
  constructor(){
    const profile=readProfile()
    this.canvas=byId('view')
    this.renderer=new Renderer(this.canvas,asset)
    this.fx=new Effects(this.renderer)
    this.camera=new Camera()
    this.sound=new Sound()
    this.replay=new Replay()
    this.sim=new Simulation(new Kernel(binary),{
      onPiece:p=>this.renderer.batch.part(p),
      onEffect:e=>{
        this.fx.event(e)
        this.sound.event(e,this.camera.frame,this.rate)
        if(e.kind==='hit'||e.kind==='wave'||e.kind==='slice'||e.kind==='gate')this.ui.hit()
      }
    })
    this.awards=profile.awards||{}
    this.prefs={quality:-1,light:0,volume:.57,shake:!matchMedia('(prefers-reduced-motion: reduce)').matches,
      hints:true,stats:false,details:true,...profile.preferences}
    this.qualityNames=qualityNames
    this.budget=new FrameBudget(this.renderer.mobile)
    this.tool=0;this.power=1;this.interval=.5
    this.accumulator=0;this.clock=0;this.dirty=true
    this.slow=false;this.paused=false;this.planning=false
    this.sequence=[];this.index=0;this.tick=0
    this.applySettings(false)
    this.ui=new HUD(this,asset)
    this.map=new DistrictMap(this.sim,this.camera,lot=>{
      this.address(lot)
      if(lot){this.camera.visit(lot);this.ui.toast(lot.code+' · '+lot.label,900)}
      this.dirty=true
    },this.ui)
    this.loop=this.frame.bind(this)
  }
  async start(){
    await this.renderer.init(n=>{byId('loadingBar').style.width=Math.round(100*n)+'%'})
    this.ui.bind()
    this.readAddress()
    this.controls=new Controls(this)
    window.addEventListener('resize',()=>this.resize())
    window.addEventListener('hashchange',()=>this.readAddress())
    document.addEventListener('visibilitychange',()=>{
      this.clock=0
      this.controls.cancel()
      this.audio()
      this.dirty=true
    })
    this.canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.stopped=true
      problem(new Error('Der Browser hat den Grafikspeicher freigegeben. Lade das Spiel neu.'))
    })
    byId('loading').classList.add('out')
    setTimeout(()=>{if(!this.stopped)byId('loading').hidden=true},300)
    requestAnimationFrame(this.loop)
    if(__DEV__){
      window.app=this
      this.still=i=>{
        this.load(2,i)
        this.paused=true
        this.ui.visible(false)
        byId('restore').hidden=true
        byId('loading').hidden=true
        this.render(0)
      }
    }
  }
  get modal(){return byId('dialog').open}
  get rate(){return this.slow?.22:1}
  get runningPlan(){return this.sequence.length>0&&!this.planning}
  get blocked(){return this.paused||this.modal||this.planning||this.replay.active||document.hidden}
  get slots(){return this.contract.phase==='won'?5:Math.min(5,this.contract.remaining)}
  audio(){
    this.sound.suspended=this.blocked
    this.sound.mix()
  }
  save(){
    try{
      localStorage.setItem('bruchwerk-v1',JSON.stringify({awards:this.awards,preferences:this.prefs}))
    }catch{this.ui.storage=false}
  }
  applySettings(save=true){
    const prefs=this.prefs,r=this.renderer
    const q=Number(prefs.quality)
    r.quality=q<0?this.budget.quality:clamp(q,0,3)
    r.resScale=q<0?this.budget.scale:1
    this.budget.reset()
    this.camera.shake=prefs.shake?1:0
    this.sound.volume=prefs.volume
    this.sound.mix()
    r.light(prefs.light)
    if(r.frame)this.resize()
    if(save){this.save();this.ui.settingsChanged()}
  }
  resize(){
    this.renderer.resize()
    this.camera.resetNeeded=true
    this.dirty=true
    this.ui?.resize()
  }
  // A city link carries the starting block, never the state of the map.
  // Scores are keyed only by the mission so every viewpoint shares progress.
  readAddress(){
    const [chapter,stage]=route(location.hash)
    const code=location.hash.split('/')[2]?.toUpperCase()
    this.load(chapter,stage,false,code)
  }
  address(lot){
    this.entry=lot?.code
    let link=this.path
    if(lot)link+=(this.chapter===0?'/kampagne/':'/')+lot.code
    if(location.hash!==link)try{history.replaceState(null,'',link)}catch{}
  }
  home(){
    this.camera.home(this.sim.site)
    this.address()
  }
  load(chapter,stage,reset=false,code){
    this.controls?.cancel()
    this.ui.close()
    this.sequence=[];this.index=0;this.planning=false
    this.replay.clear()
    this.paused=false
    if(!reset)this.slow=false
    this.sound.stop()
    this.chapter=chapter
    this.stage=stage
    const job=getJob(chapter,stage)
    if(!job)return
    this.job=job
    this.path=pathFor(chapter,stage)
    this.fx.clear()
    this.renderer.zero()
    this.sim.load(job.site)
    this.renderer.environment(this.sim.water,this.sim.site)
    this.contract=new Contract(job,this.sim)
    this.contract.update()
    this.lastPhase=this.contract.phase
    this.camera.home(this.sim.site,true)
    this.map.change()
    const block=code&&this.sim.site.city?this.map.cells.find(l=>l.code===code):null
    this.address(block)
    if(block)this.camera.visit(block)
    this.camera.update(block?4:0,0)
    this.map.draw(true)
    if(!reset&&this.sim.site.city&&job.tools.includes(1))this.tool=1
    else if(!job.tools.includes(this.tool))this.tool=job.tools[0]
    this.ui.load()
    this.audio()
    this.tick=0;this.accumulator=0;this.clock=0
    this.budget.reset()
    this.tapeEnd=-1;this.cue=0;this.lastRecord=-1
    this.dirty=true
    if(reset)this.ui.toast('Neu aufgebaut',680)
    this.render(0)
  }
  reset(){this.load(this.chapter,this.stage,true,this.entry)}
  next(){
    if(this.contract.phase==='lost')return this.reset()
    const n=this.stage+1
    if(n<chapters[this.chapter].length)this.load(this.chapter,n)
    else if(this.chapter===0)this.load(1,0)
    else this.ui.browser()
  }
  changeTool(n){
    if(!this.job.tools.includes(n)){this.ui.toast('Dieses Werkzeug ist im Auftrag gesperrt.');return}
    const changed=this.tool!==n
    this.tool=n
    this.ui.tools()
    if(changed)this.sound.play('tick',.2,1.14)
  }
  action(tool,hit,options){
    if(this.runningPlan||this.modal||this.replay.active)return false
    if(!this.contract.allowed){
      this.ui.toast(this.contract.phase==='lost'?'Neu aufbauen, um es noch einmal zu versuchen.':'Warte auf die Auswertung.')
      return false
    }
    if(!hit){this.ui.toast('Ziele auf die Baustelle.');return false}
    const op={tool,hit,options,power:this.power}
    if(this.planning){
      if(this.sequence.length>=this.slots){this.ui.toast('Alle Plätze belegt. Mit Start ausführen.');return false}
      this.sequence.push(op)
      this.ui.plan();this.dirty=true
      return true
    }
    if(this.paused){this.paused=false;this.ui.time();this.audio()}
    this.cue=this.sim.time
    return this.fire(op)
  }
  fire(op){
    const sim=this.sim
    if(!this.contract.allowed||!this.job.tools.includes(op.tool))return false
    if(!this.replay.frames.length||sim.time-this.replay.last>.049)this.replay.record(sim,this.renderer,true)
    if(!sim.act(op.tool,op.hit,op.hit.dir,op.power,op.options)){
      this.ui.toast('Kein Treffer im Spielfeld.')
      return false
    }
    if(op.tool===3&&op.options.end)sim.drag(op.options.end)
    this.tapeEnd=sim.time+this.replay.window-.24
    this.contract.start()
    this.check()
    this.ui.result()
    this.dirty=true
    return true
  }
  check(){
    const c=this.contract
    c.update()
    if(c.phase===this.lastPhase)return
    this.lastPhase=c.phase
    if(c.phase==='won'||c.phase==='lost'){
      if(this.runningPlan)this.cancelPlan()
      if(c.phase==='won'){
        const old=this.awards[this.path]
        if(!old||c.moves<old.moves||c.moves===old.moves&&c.seconds<old.seconds){
          this.awards[this.path]={stars:c.stars,moves:c.moves,seconds:c.seconds}
          this.save()
        }
      }
      this.ui.finish()
    }
    this.ui.result()
  }
  togglePlan(){
    if(this.replay.active||!this.contract.allowed)return
    if(this.planning||this.runningPlan)return this.cancelPlan()
    this.planning=true
    this.audio();this.ui.plan();this.ui.time();this.ui.hints()
    this.ui.toast('Bis zu '+this.slots+(this.slots===1?' Ziel setzen':' Ziele setzen')+' und Start drücken.',2200)
  }
  undo(){if(this.planning){this.sequence.pop();this.ui.plan()}}
  cancelPlan(){
    this.sequence=[];this.index=0;this.planning=false
    this.ui.plan();this.ui.time();this.ui.hints();this.audio()
  }
  execute(){
    if(!this.planning||!this.sequence.length)return
    this.paused=this.planning=false
    this.nextTime=this.sim.time;this.cue=this.nextTime
    this.audio();this.ui.time();this.ui.toast('')
    this.fireDue()
  }
  fireDue(){
    while(this.runningPlan&&this.sim.time+.000001>=this.nextTime){
      const op=this.sequence[this.index++]
      this.fire(op)
      this.nextTime+=this.interval
      if(this.index>=this.sequence.length)this.cancelPlan()
      else this.ui.plan()
    }
  }
  pause(){
    if(this.replay.active)return this.tapePause()
    if(this.planning)return this.execute()
    this.paused=!this.paused
    this.audio();this.ui.time()
  }
  speed(){
    if(this.replay.active)return this.tapePause()
    this.slow=!this.slow
    if(this.paused)this.paused=false
    this.audio();this.ui.time()
  }
  tapePause(){
    const r=this.replay
    if(!r.running&&r.cursor>=r.last-.005)r.cursor=r.start
    r.running=!r.running;this.dirty=true
  }
  toggleTape(){
    const r=this.replay
    if(this.runningPlan||this.planning)return
    if(r.active){
      r.active=r.running=false
      this.renderer.water=this.sim.water
    }else if(!r.open(this.cue)){
      this.ui.toast('Führe zuerst einen Zug aus.');return
    }
    this.controls?.cancel()
    this.dirty=true
    this.audio();this.ui.time();this.ui.hints();this.ui.result()
  }
  visitWall(wall){
    this.camera.focus(V(0,wall<0?7:4,21.8*wall),wall<0?64:58,.38)
    this.camera.yawTarget=Math.round(this.camera.yaw/(Math.PI*2))*Math.PI*2+.11
  }
  aim(...args){this.ui.aim(...args)}
  line(...args){this.ui.line(...args)}
  key(e){
    if(e.code==='Escape'){
      if(this.replay.active)this.toggleTape()
      else if(this.planning||this.runningPlan)this.cancelPlan()
      else if(byId('hud').hidden)this.ui.visible(true)
      else this.ui.browser()
      return true
    }
    if(/^[1-5]$/.test(e.key)){this.changeTool(+e.key-1);return true}
    const commands={
      Space:()=>this.speed(),KeyP:()=>this.pause(),KeyR:()=>this.reset(),
      KeyC:()=>this.home(),KeyB:()=>this.togglePlan(),
      Enter:()=>this.planning?this.execute():this.contract.phase==='won'?this.next():this.action(this.tool,this.camera.hit(this.sim.k,innerWidth/2,innerHeight/2,this.tool),{right:this.camera.frame.right.clone()}),
      Backspace:()=>this.undo(),KeyV:()=>this.toggleTape(),KeyT:()=>this.ui.stress(),
      KeyM:()=>this.ui.mute(),KeyF:()=>this.ui.fullscreen(),KeyH:()=>this.ui.visible(byId('hud').hidden),
      KeyG:()=>this.map.open(),KeyL:()=>this.ui.browser(),KeyI:()=>this.ui.help(),KeyK:()=>this.ui.picture()
    }
    if(e.key==='?'){this.ui.help();return true}
    if(!commands[e.code])return false
    commands[e.code]()
    return true
  }

  simulate(elapsed){
    const s=this.sim
    if(!s.actions&&!this.runningPlan)return false
    const dirty=s.canal?.last>=0||s.tanks.some(t=>t.active)||s.cast?.active||s.graph.dirty||s.fields.length||s.objects.length||s.looseBodies>0
    const active=this.contract.phase==='settling'||this.contract.phase==='open'&&this.job.duration
    if(!dirty&&!active&&!this.runningPlan&&!s.water&&s.time>this.fx.expiry+.3&&s.time-s.lastAction>3.1)return false
    this.accumulator=Math.min(this.accumulator+elapsed*this.rate,H*6)
    const begin=performance.now()
    let steps=0
    while(this.accumulator>=H){
      if(this.runningPlan)this.fireDue()
      s.step()
      this.tick++
      if(this.tick%3===0)this.check()
      // Water keeps moving after the last operation. Archive the decisive
      // seconds, so the breach is still available at the end of a long job.
      if(s.time<=this.tapeEnd||s.time-s.lastBreak<1.6){
        this.replay.record(s,this.renderer)
      }
      this.accumulator-=H
      steps++
      if(performance.now()-begin>15.5)break
    }
    this.physicsMS=performance.now()-begin
    return steps>0
  }
  render(elapsed){
    const r=this.replay
    const data=r.active?r.update(elapsed):this.renderer.sync(this.sim.k.parts)
    const liquid=r.active?r.water:this.sim.water||this.sim.cast
    this.renderer.canal=r.active?r.canal:this.sim.canal
    this.renderer.tanks=r.active?r.tanks:this.sim.tanks
    this.renderer.water=liquid?.casting?null:liquid
    this.renderer.casting=liquid?.casting?liquid:null
    const t=r.active?r.cursor:this.sim.time
    this.fx.advance(t)
    this.camera.update(elapsed,t,this.fx.kick)
    this.renderer.render(this.camera.frame,data,this.fx,elapsed)
    if(!r.active)this.map.draw()
    this.ui.draw()
    this.dirty=false
  }
  frame(now){
    if(this.stopped)return
    requestAnimationFrame(this.loop)
    const ms=now-(this.clock||now-16.66)
    const elapsed=clamp(ms/1000,.0001,.085)
    this.clock=now
    if(this.modal||document.hidden)return
    this.physicsMS=0
    const moved=this.blocked?false:this.simulate(elapsed)
    const s=this.sim
    const ambient=!this.blocked&&!moved&&(
      !s.actions&&(s.water||s.train)||s.rotors.length&&(!s.actions||!s.looseBodies&&s.time-s.lastAction>3.1)&&
      s.rotors.some(a=>!a.free&&this.camera.visible(a.origin,14))
    )
    if(ambient)s.time+=elapsed*this.rate
    const draw=moved||this.dirty||this.replay.running||this.camera.moving||ambient&&now-(this.lastDraw||0)>43
    if(this.prefs.quality<0&&this.budget.sample(!!draw,ms,this.physicsMS)){
      this.renderer.quality=this.budget.quality
      this.renderer.resScale=this.budget.scale
      this.renderer.resize()
    }
    if(draw){
      if(ambient&&s.rotors.length)s.wind()
      this.render(elapsed)
      this.lastDraw=now
    }
    this.ui.stats(now,draw)
  }
}

function problem(e){
  console.error(e)
  const l=byId('loading')
  l.hidden=false;l.classList.remove('out')
  byId('loadText').textContent=e.message||'Die Baustelle konnte nicht geladen werden.'
  if(!l.querySelector('button')){
    const button=document.createElement('button')
    button.textContent='Erneut laden'
    button.onclick=()=>location.reload()
    l.querySelector('.splash').append(button)
  }
}

try{new Game().start().catch(problem)}catch(e){problem(e)}
