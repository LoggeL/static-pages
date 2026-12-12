import {makeBank} from './audio-samples.js'

const rand=(a,b)=>a+(b-a)*Math.random()
const choose=items=>items[Math.floor(Math.random()*items.length)]
const cap=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
const pitch=(n)=>146.83238 * 2**(n/12) // D3
const tune=(param,value,time,smooth=.044)=>param.setTargetAtTime(value,time,smooth)
// Relative mass, footfall rate and acoustic radius in metres.
const voices={
  brachio:[1.29,.75,45],rex:[1.34,.83,41],spino:[1.17,.9,36],
  plesio:[.76,1.15,32],mosa:[1.16,.85,42],
  tri:[1,1,29],para:[.78,1.12,26],stego:[.97,1.01,28],raptor:[.43,1.73,15],hypsi:[.35,1.95,19]
}
const score=[
  [-12,0,7,14,15,19],[-17,-5,2,10,14,17],[-16,-4,3,7,12,15],
  [-19,-7,0,7,9,14],[-12,-5,2,7,15,22],[-14,-2,5,12,14,17]
]

/** Starts lazily inside the player's first gesture. Audio is optional. */
export class Soundscape{
  constructor(){
    this.ctx=null
    this.master=.82; this.music=.48
    this.paused=false; this.frozen=false
    this.player={x:0,z:0,y:1,yaw:0}
    this.env={hour:8,biome:'lake',wind:.4,water:0,danger:0,charge:0}
    this.spots=[]
    this.timers={}
    this.cooldowns=new Map()
    this.stepDist=0; this.leg=1
    this.bar=0; this.elapsed=0; this.charge=0
  }
  start(){
    if(!this.ctx){
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if(!Audio) return false
      try{
        this.ctx = new Audio({latencyHint:'interactive'})
        this._build()
      }catch(error){
        console.warn('Urspur: Audio konnte nicht starten.',error)
        this.dispose()
        return false
      }
    }
    const c=this.ctx
    if(this.frozen) this.freeze(true)
    else if(c.state==='suspended' || c.state==='interrupted') c.resume().catch(()=>{})
    return true
  }
  _gain(value,output){
    const g=this.ctx.createGain()
    g.gain.value=value
    if(output) g.connect(output)
    return g
  }
  _filter(type,hz,Q,out){
    const f=this.ctx.createBiquadFilter()
    f.type=type;f.frequency.value=hz;f.Q.value=Q
    if(out) f.connect(out)
    return f
  }
  _pan(value,out){
    if(!this.ctx.createStereoPanner) return out
    const node=this.ctx.createStereoPanner()
    node.pan.value=cap(value,-1,1)
    node.connect(out)
    return node
  }
  _build(){
    const c=this.ctx
    this.bank=makeBank(c)
    this.main=this._gain(this.master,c.destination)
    // Keep headroom for several nearby animals calling at once.
    const soft=c.createWaveShaper()
    soft.curve=Float32Array.from({length:4097},(_,i)=>{
      const x=i/2048-1
      return .8*x*(1.5-.5*x*x)
    })
    soft.connect(this.main)
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-8;limiter.knee.value=7;limiter.ratio.value=7
    limiter.attack.value=.003;limiter.release.value=.24
    limiter.connect(soft)
    const room=this._filter('highpass',29,.72,limiter)
    // Cinematic cues have their own bus. Ordinary scenery and music can
    // recede into the distance without dulling the foreground event.
    this.film=this._gain(1,room)
    this.cinematic=this._gain(1,limiter)
    this.background=this._gain(1,room)
    this.distance=this._filter('lowpass',c.sampleRate*.48,0,this.background)
    const reverb=c.createConvolver()
    reverb.normalize=false
    reverb.buffer=this.bank.reverb
    reverb.connect(room)
    const airLoss=this._filter('lowpass',3900,.45,reverb)
    this.wet=this._filter('highpass',142,.25,airLoss)
    this.amb=this._gain(0,this.distance)
    this.chorus=this._gain(1,this.amb)
    this.wild=this._gain(0,this.distance)
    this.wildWet=this._gain(0,this.wet)
    this.actions=this._gain(0,this.distance)
    this.score=this._gain(0,this.distance)
    this.calm=this._gain(1,this.score)
    this.ui=this._gain(.88,room)
    this._gainFrom(this.score,.37,this.wet)
    this._gainFrom(this.actions,.16,this.wet)
    this._gainFrom(this.ui,.115,this.wet)
    this._gainFrom(this.film,.19,this.wet)
    this._mix()
    this.bed={
      windL:this._stream(-.63,315,.65,.063,.17),
      windR:this._stream(.63,402,.58,.051,.23),
      leavesL:this._stream(-.74,1950,.59,.14,.12),
      leavesR:this._stream(.74,2480,.69,.085,.2),
      river:this._stream(-.2,1160,.64,.27,.15),
      ripple:this._stream(.37,4530,.49,.59,.33),
      insects:this._stream(.25,5940,4,.34,.45,this.chorus)
    }
    const makeOsc=(f,type,out)=>{
      const osc=c.createOscillator()
      osc.type=type;osc.frequency.value=f;osc.connect(out);osc.start()
      return osc
    }
    this.chargeGain=this._gain(0,this.actions)
    this.chargeLow=makeOsc(113,'triangle',this.chargeGain)
    this.chargeHi=makeOsc(170,'sine',this._gain(.52,this.chargeGain))
    this.chargeFifth=makeOsc(227,'sine',this._gain(.14,this.chargeGain))
    this.stress=this._gain(0,this.score)
    makeOsc(46.24,'triangle',this._pan(.18,this.stress))
    makeOsc(69.31,'sine',this._pan(-.21,this.stress))
    this.timers={embers:.21,bird:1.55,cricket:.8,frog:2.9,music:2.4,water:1.9,branch:8,heart:0}
    this.elapsed=1; this.charge=0
    // Warm up the nearest voices and the costliest cinematic sample in idle
    // slots. A busy renderer can still create each sound on first use.
    if(globalThis.requestIdleCallback && c.close){
      const queue=['hypsi','tri','brachio','para','rex','plesio','mosa']
      const warm=deadline=>{
        if(this.ctx!==c || deadline.timeRemaining()<11) return
        const kind=queue.shift()
        this.bank.voice(kind,kind==='rex'?'roar':'ambient')
        if(queue.length) globalThis.requestIdleCallback(warm)
      }
      globalThis.requestIdleCallback(warm)
    }
  }
  _gainFrom(source,value,output){
    const g=this._gain(value,output)
    source.connect(g)
    return g
  }
  _stream(pan,hz,Q,frequency,movement,output=this.amb){
    const c=this.ctx
    const volume=this._gain(0,this._pan(pan,output))
    const mod=this._gain(1,volume)
    const filter=this._filter('bandpass',hz,Q,mod)
    const hiss=c.createBufferSource()
    hiss.buffer=this.bank.noise;hiss.loop=true
    hiss.playbackRate.value=rand(.82,1.22);hiss.connect(filter);hiss.start(0,rand(0,4))
    const lfo=c.createOscillator()
    lfo.frequency.value=frequency
    lfo.connect(this._gain(movement,mod.gain)); lfo.start()
    return volume.gain
  }
  _mix(){
    if(!this.ctx) return
    const t=this.ctx.currentTime, p=this.paused
    tune(this.main.gain,this.master,t,.018)
    tune(this.amb.gain,p ? .19 : 1,t,.28)
    tune(this.wild.gain,p ? .13 : 1,t,.09)
    tune(this.wildWet.gain,p ? .13 : 1,t,.09)
    tune(this.actions.gain,p ? .11 : 1,t,.09)
    tune(this.film.gain,p ? .18 : 1,t,.12)
    tune(this.score.gain,this.music*(p ? .42 : 1),t,.27)
  }
  volume(master=this.master,music=this.music){
    this.master=cap(master);this.music=cap(music)
    this._mix()
  }
  pause(value){
    this.paused=!!value
    if(this.paused && this.ctx){
      if(this.predator){
        const h=this.predator
        for(const bus of [h.vocal,h.pulse,h.unease]) tune(bus.gain,0,this.ctx.currentTime,.031)
      }
      if(this.ride) tune(this.ride.out.gain,0,this.ctx.currentTime,.028)
      tune(this.chargeGain.gain,0,this.ctx.currentTime)
      tune(this.stress.gain,0,this.ctx.currentTime)
      this.charge=0;this.stepDist=0
    }
    this._mix()
  }
  // Unlike menu ducking this really stops the sample clock, preserving the
  // position of the score, all pending cues and the reverb tail together.
  async freeze(value){
    this.frozen=!!value
    const c=this.ctx
    if(!c || c.state==='closed' || c.startRendering) return false
    try{
      if(this.frozen) await c.suspend()
      else await c.resume()
      return true
    }catch{ return false }
  }
  skipScene(){
    if(!this.ctx || !this.sceneGate) return
    const t=this.ctx.currentTime, gate=this.sceneGate
    this.sceneGate=null
    if(this.frozen) gate.disconnect()
    else{
      const current=gate.gain.value
      gate.gain.cancelScheduledValues(t)
      gate.gain.setValueAtTime(current,t)
      gate.gain.linearRampToValueAtTime(0,t+.016)
    }
    for(const [param,normal] of [[this.background.gain,1],[this.distance.frequency,this.ctx.sampleRate*.48]]){
      const current=param.value
      param.cancelScheduledValues(t)
      param.setValueAtTime(current,t)
      tune(param,normal,t,.054)
    }
  }
  dispose(){
    if(this.ctx?.close) this.ctx.close().catch(()=>{})
    this.ride=null;this.frozen=false
    this.predator=this.chorus=this.calm=null;this.roarEnd=0
    this.film=this.cinematic=this.sceneGate=this.background=this.distance=this.brass=null
    this.spots.length=0;this.cooldowns.clear()
    this.ctx=null;this.bank=null;this.fire=null;this.firePan=null;this.fireLevel=0
    this.amb=this.wild=this.wildWet=this.actions=this.score=this.ui=this.bed=this.main=this.wet=null
    this.chargeGain=this.chargeLow=this.chargeHi=this.chargeFifth=this.stress=null
  }

  // Pan relative to the view direction. Attenuate highs behind the listener.
  _position(s,initial=false){
    const dx=(s.animal?.x??s.x)-this.player.x, dz=(s.animal?.z??s.z)-this.player.z
    const d=Math.max(.001,Math.hypot(dx,dz))
    const yaw=this.player.yaw||0, right=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/d
    const front=(dx*Math.sin(yaw)-dz*Math.cos(yaw))/d
    const level=cap(1-d/s.far)/Math.hypot(1,d/s.radius)
    const cut=cap(13900/(1+d*.018)*(front<0 ? 1+.64*front : 1),1050,14300)
    const apply=(param,x)=>{
      if(initial) param.value=x
      else tune(param,x,this.ctx.currentTime,.042)
    }
    apply(s.gain.gain,level)
    apply(s.low.frequency,cut)
    if(s.pan.pan) apply(s.pan.pan,right*.91)
  }
  _world(o,radius,wet=.3,seconds=2){
    const {x,z}=o.animal||o, far=Math.max(47,radius*6)
    if(!Number.isFinite(x) || !Number.isFinite(z)) return this.wild
    if(Math.hypot(x-this.player.x,z-this.player.z)>=far || this.spots.length>=40) return null
    const pan=this._pan(0,this.wild)
    const gain=this._gain(1,pan)
    this._gainFrom(gain,wet,this.wildWet)
    const low=this._filter('lowpass',8000,.6,gain)
    const s={x,z,animal:o.animal,radius,far,pan,gain,low,end:this.ctx.currentTime+seconds}
    this.spots.push(s)
    this._position(s,true)
    return low
  }
  _envelope(out,vol,t,length,a=.004,s=.15){
    const g=this._gain(0,out), end=t+length
    const attack=Math.min(length*.5,a)
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(vol,t+attack)
    g.gain.linearRampToValueAtTime(vol*.59,t+attack+(length-attack)*s)
    g.gain.exponentialRampToValueAtTime(.000025,end)
    g.gain.linearRampToValueAtTime(0,end+.009)
    return g
  }
  _tone(out,hz,to,length,vol,delay=0,wave='sine',attack=.005,hold=.18){
    if(!out || vol<.00005) return
    const c=this.ctx, src=c.createOscillator(),t=c.currentTime+delay
    if(typeof wave==='string') src.type=wave
    else src.setPeriodicWave(wave)
    src.frequency.setValueAtTime(hz,t)
    if(to!==hz) src.frequency.exponentialRampToValueAtTime(to,t+length)
    src.connect(this._envelope(out,vol,t,length,attack,hold))
    src.start(t);src.stop(t+length+.012)
  }
  _air(out,f0,f1,Q,length,vol,delay=0,attack=.008){
    if(!out || vol<.00005) return
    const c=this.ctx, src=c.createBufferSource(), t=c.currentTime+delay
    const filter=this._filter('bandpass',f0,Q,this._envelope(out,vol,t,length,attack,.26))
    filter.frequency.setValueAtTime(f0,t)
    filter.frequency.exponentialRampToValueAtTime(f1,t+length)
    src.buffer=this.bank.noise;src.connect(filter)
    src.start(t,rand(0,Math.max(0,4.9-length)),length+.01)
  }
  _sample(out,buf,vol,rate=1,delay=0){
    if(!out || vol<.00005) return
    const c=this.ctx, src=c.createBufferSource()
    src.buffer=buf;src.playbackRate.value=rate
    src.connect(this._gain(vol,out))
    src.start(c.currentTime+delay)
  }
  _bell(out,hz,vol,length,delay=0){
    this._tone(out,hz,hz*.998,length,vol,delay,'sine',.006,.17)
    this._tone(out,hz*2.013,hz*2,length*.59,vol*.32,delay+.003)
    this._tone(out,hz*3.92,hz*3.89,length*.28,vol*.14,delay)
  }
  _notes(out,pattern,vol=.09,time=.095,length=.92){
    pattern.forEach((note,i)=>{
      const where=this._pan((i%2 ? 1 : -1)*.18,out)
      this._bell(where,pitch(note),vol*(1-i*.045),length+i*.073,i*time)
    })
  }
  _curve(param,keys){
    if(!param) return
    const now=this.ctx.currentTime
    param.setValueAtTime(keys[0][1],now+keys[0][0])
    for(let i=1;i<keys.length;i++) param.linearRampToValueAtTime(keys[i][1],now+keys[i][0])
  }
  _scene(duration,level,cutoff){
    this.skipScene()
    const c=this.ctx, t=c.currentTime
    for(const [param,target,normal] of [
      [this.background.gain,level,1],[this.distance.frequency,cutoff,c.sampleRate*.48]
    ]){
      const start=param.value
      param.cancelScheduledValues(t)
      param.setValueAtTime(start,t)
      tune(param,target,t,.028)
      tune(param,normal,t+duration-.036,.18)
    }
    // The dry mix and its reflections all pass through this gate. Skipping
    // a sequence therefore also silences its scheduled cues and echo tails.
    const gate=this.sceneGate=this._gain(1,this.cinematic)
    // Keep low-frequency filter history upstream of the gate as well.
    const body=this._filter('highpass',29,.72,gate)
    const out=this._gain(1,body)
    for(const [time,pan,level] of [[.049,-.46,.154],[.111,.53,.098],[.193,-.17,.064]]){
      const delay=c.createDelay(.3)
      delay.delayTime.value=time
      out.connect(delay)
      delay.connect(this._filter('lowpass',2390,.61,this._gain(level,this._pan(pan,body))))
    }
    this._curve(gate.gain,[[0,1],[duration-.18,1],[duration,0]])
    return out
  }
  // Inharmonic glass resonances connect the crystal, recharge and reward cues.
  _gem(out,f,vol,length,delay=0){
    this._tone(out,f*1.012,f,length,vol,delay,'sine',.003,.24)
    this._tone(out,f*2.39,f*2.37,length*.68,vol*.31,delay+.002)
    this._tone(out,f*3.71,f*3.62,length*.38,vol*.13,delay+.006)
  }
  _crystal(){
    // Keep the crystal in front of the slow-motion mix. The tail has no
    // feedback loop, so another shot cannot build up a continuous rumble.
    const out=this._gain(1.23,this.film)
    this.charge=0
    tune(this.chargeGain.gain,0,this.ctx.currentTime,.015)
    this._tone(out,187,39,.384,.238,0,'sine',.003,.37)
    this._tone(out,354,62,.227,.162,.002,'triangle')
    this._tone(out,103,42,.49,.182,.014,'sine',.019,.41)
    this._air(out,4070,515,.83,.25,.262,.004,.002)
    this._air(out,523,190,.81,.41,.53,.005,.006)
    this._air(out,1540,275,.96,.62,.345,.011,.013)
    this._air(out,339,110,.74,.71,.42,.013,.024)
    this._tone(out,578,2558,.102,.069,.012,'sine',.008,.46)
    this._gem(out,pitch(31),.071,.563,.032)
    this._gem(this._pan(.31,out),pitch(36),.054,.43,.048)
    // Reflections of the actual attack, darkening as they cross the valley.
    const field=this._filter('highpass',188,.4)
    out.connect(field)
    this._gainFrom(field,.42,this.wet)
    for(const [time,pan,level,hz] of [[.153,-.59,.31,2180],[.296,.64,.203,1670],
        [.528,-.33,.133,1160],[.824,.38,.064,815]]){
      const echo=this.ctx.createDelay(1)
      echo.delayTime.value=time
      field.connect(echo)
      echo.connect(this._filter('lowpass',hz,.42,this._gain(level,this._pan(pan,this.film))))
    }
  }
  _surfaceVoice(out,heavy,level){
    // Breath at the waterline followed by a few irregular droplets.
    this._air(out,heavy?460:1240,279,.64,heavy?.55:.31,level*(heavy?.95:.53),0,.017)
    const delay=heavy?.23:.08
    for(let i=0;i<5;i++){
      const f=rand(371,984)*(heavy?.58:1)
      this._tone(out,f,f*1.82,.094,level*rand(.038,.082),delay+rand(.01,.24))
    }
  }
  _recharge(duration){
    const out=this.actions, d=duration
    this._tone(out,84,290,d*.88,.076,0,'triangle',d*.29,.78)
    this._air(out,499,4690,1.56,d*.9,.14,0,d*.39)
    for(const [i,n] of [7,14,19,24].entries()){
      const side=this._pan(i%2?.28:-.28,out), delay=d*(.017+i*.206)
      this._air(side,2380,732,.87,.084,.144,delay,.002)
      this._gem(side,pitch(n),.052+i*.004,.43,delay+.02)
    }
    this._tone(out,294,109,.26,.081,d*.82,'triangle')
    this._gem(out,pitch(31),.077,.61,d*.856)
    this._gem(out,pitch(38),.044,.44,d*.881)
  }
  _upgrade(){
    const out=this.ui
    if(!this.brass){
      this.brass=this.ctx.createPeriodicWave(new Float32Array(10),
        new Float32Array([0,1,.62,.41,.326,.214,.123,.082,.043,.01]))
    }
    this._air(out,392,4010,1.17,1.27,.101,0,.4)
    this._tone(out,81,73,.53,.112,0,'triangle',.018,.45)
    for(const [offset,note,len] of [[0,0,.38],[.197,7,.35],[.36,9,.27],[.53,14,1.47]]){
      const f=pitch(note)
      for(const sign of [-1,1]){
        const side=this._pan(sign*.37,out)
        this._tone(side,f*.976,f*(1+sign*.004),len,.082,offset,this.brass,.036,.64)
      }
      this._gem(out,f*2,.056,len+.62,offset+.014)
    }
    this._tone(out,pitch(-12),pitch(-12),1.79,.138,.526,'triangle',.048,.57)
    for(const [i,n] of [0,7,16,19,24,31,38].entries()){
      this._gem(this._pan(i%2?.47:-.47,out),pitch(n),.062,1.84-i*.118,.526+i*.085)
    }
  }
  _bulletTime(d){
    const out=this._scene(d,.155,624)
    const fly=this._pan(-.81,out)
    this._curve(fly.pan,[[0,-.81],[.36*d,-.57],[.545*d,-.08],[.67*d,.68],[d,.88]])
    // Drop into slow motion, cross the listener and converge on the impact.
    this._tone(out,379,44,d*.358,.118,0,'triangle',.017,.31)
    this._air(out,3100,167,.62,d*.399,.193,0,.044)
    this._tone(out,76,39,d,.111,0,'sine',d*.24,.87)
    this._air(out,286,611,.73,d,.173,0,d*.41)
    this._air(fly,216,953,.69,d,.293,0,d*.43)
    this._air(fly,651,3200,2.1,d*.67,.186,.08*d,.281*d)
    this._air(fly,4910,588,.79,d*.51,.167,.395*d,.124*d)
    for(const [f,v] of [[781,.044],[1151,.034],[1691,.027],[2385,.017]]){
      this._tone(fly,f*1.12,f,d*.39,v*.66,d*.16,'sine',d*.118,.91)
      this._tone(fly,f,f*.49,d*.404,v,d*.493,'sine',d*.047,.53)
    }
    for(let i=0;i<8;i++){
      const glint=this._pan(.67-i*.17,out)
      this._gem(glint,pitch([36,31,26,38][i%4]),.023,d*.28,d*(.07+i*.094))
    }
    this._air(out,176,2482,1.16,d*.311,.236,d*.793,d*.139)
    this._tone(out,47,114,d*.318,.087,d*.761,'triangle',d*.131,.62)
  }
  _xray(duration){
    const crack=this.bank.crack()
    const out=this._scene(duration,.13,811), s=duration/2.65
    this._air(out,3610,205,.6,.353*s,.26,0,.003)
    this._tone(out,189,42,.53*s,.192,0,'triangle',.004,.34)
    this._gem(out,pitch(31),.074,.796*s)
    this._air(out,470,3960,2.5,1.05*s,.13,.11*s,.321*s)
    this._tone(out,469,69,1.09*s,.066,.06*s,'sine',.055,.62)
    this._tone(out,45,79,1.12*s,.12,.167*s,'triangle',.51*s,.82)
    // The scan reaches the skeleton at 1.15 s in the full 2.65 s sequence.
    const hit=1.15*s
    this._sample(out,crack,.382,.84,hit)
    this._air(out,1640,253,.67,.34,.201,hit+.003,.002)
    this._tone(out,166,35,.681*s,.203,hit,'sine',.003,.217)
    this._tone(out,312,87,.413*s,.082,hit+.004,'triangle')
    for(const [i,delay] of [1.207,1.32,1.43,1.655,1.8,1.94,2.16].entries()){
      const side=this._pan((i%2?1:-1)*(.18+.097*i),out)
      const t=delay*s
      this._sample(side,crack,.152/(1+i*.36),rand(.96,1.68),t)
      this._gem(side,pitch([14,24,31,38,33,26,19][i]),.046/(1+i*.28),.63*s,t+.013)
    }
    this._air(out,3481,911,1.23,.444*s,.15,1.645*s,.008)
    this._gem(out,pitch(31),.054,.946*s,1.65*s)
    this._tone(out,98,41,.824*s,.104,1.713*s,'triangle',.036,.441)
  }
  _boss(){
    const out=this.film
    this._air(out,193,671,.82,1.39,.171,0,.473)
    this._tone(out,47,39,1.74,.139,0,'triangle',.491,.39)
    this._tone(this._pan(-.32,out),87,73,1.62,.052,.061,'sine',.436,.45)
    this._tone(this._pan(.32,out),93,77,1.54,.054,.126,'sine',.451,.45)
    this._tone(out,135,49,.46,.115,.59,'sine',.009)
    this._tone(out,122,42,.33,.079,.812,'sine',.009)
  }
  // The throat closes on the same synthesized voice as the full roar.
  // Vary the starting point to avoid a regular breathing loop.
  _growl(out,level,length,delay=0){
    const c=this.ctx, src=c.createBufferSource()
    src.buffer=this.bank.voice('rex','roar')
    const t=c.currentTime+delay, rate=rand(.54,.727)
    const shape=this._envelope(out,level,t,length,.052,.59)
    const filter=this._filter('lowpass',587,.7,shape)
    filter.frequency.setValueAtTime(434,t)
    filter.frequency.exponentialRampToValueAtTime(1170,t+.34*length)
    filter.frequency.exponentialRampToValueAtTime(277,t+length)
    src.playbackRate.setValueAtTime(rate,t)
    src.playbackRate.linearRampToValueAtTime(rate*1.094,t+length*.31)
    src.playbackRate.linearRampToValueAtTime(rate*.67,t+length)
    src.connect(filter)
    src.start(t,rand(.486,.836));src.stop(t+length+.016)
  }
  _inhale(out,level,length){
    const c=this.ctx,t=c.currentTime
    // A little laryngeal flutter breaks up the filtered air.
    const throat=this._gain(1,out),flutter=c.createOscillator()
    flutter.frequency.setValueAtTime(rand(19,27),t)
    flutter.frequency.linearRampToValueAtTime(rand(37,49),t+length)
    flutter.connect(this._gain(.31,throat.gain))
    flutter.start(t);flutter.stop(t+length)
    this._air(throat,310,972,.93,length,.321*level,0,.36*length)
    this._air(throat,1130,2361,1.36,length*.87,.147*level,length*.046,.317*length)
    this._air(out,2284,326,.85,.079,.153*level,0,.002)
    this._tone(out,377,128,.096,.048*level,.006,'triangle')
    this._air(out,1191,439,1.77,.101,.142*level,length*.55,.006)
  }
  _rexFinale(duration){
    const roar=this.bank.voice('rex','roar'), crack=this.bank.crack()
    const s=duration/3.2, mix=this._scene(duration,.073,419)
    const out=this._filter('lowpass',15600,.52,mix)
    const marks=(param,keys)=>this._curve(param,keys.map(([u,x])=>[u*s,x]))
    marks(out.frequency,[[0,10580],[.36,13420],[.81,15970],[1.16,11220],[1.26,1890],
      [1.47,6770],[2.12,8080],[2.45,14600],[2.6,2690],[2.77,919],[2.91,282],[3.2,134]])
    // Low breath and ground movement before the first lunge.
    this._growl(this._pan(.13,out),.231,.302*s,.008*s)
    this._inhale(out,.89,.29*s)
    this._air(out,288,886,.72,.52*s,.162,0,.172*s)
    this._tone(out,49,86,.526*s,.093,0,'triangle',.19*s,.74)
    this._tone(out,121,41,.37*s,.079,.092*s)
    const head=this._pan(0,out)
    const throat=this._gain(0,head), jaw=this._filter('lowpass',6200,.6,throat)
    const voice=this.ctx.createBufferSource()
    voice.buffer=roar
    voice.connect(jaw)
    marks(head.pan,[[.36,.174],[.82,-.08],[1.16,-.16],[1.47,.16],[1.71,.32],
      [1.86,-.47],[1.984,-.34],[2.12,.52],[2.31,.24],[2.45,.07],[2.76,-.08]])
    marks(voice.playbackRate,[[.36,1.14],[.7,1.055],[.99,.91],[1.16,.71],[1.47,.838],
      [1.74,1.073],[1.9,.832],[2.1,1.04],[2.33,1.19],[2.45,.84],[2.81,.49]])
    marks(throat.gain,[[.36,0],[.425,.453],[.726,.478],[.95,.434],[1.14,.334],[1.17,.094],
      [1.32,.132],[1.47,.251],[1.6,.416],[1.79,.215],[1.93,.334],[2.12,.238],[2.34,.426],
      [2.46,.121],[2.6,.219],[2.77,.102],[2.91,0]])
    marks(jaw.frequency,[[.36,2810],[.49,6180],[.82,9130],[1.139,8120],[1.16,636],
      [1.4,888],[1.51,2930],[1.8,1420],[2.2,2460],[2.37,7750],[2.45,585],[2.91,213]])
    voice.start(this.ctx.currentTime+.36*s)
    voice.stop(this.ctx.currentTime+2.94*s)
    this._air(out,457,1510,1.04,.81*s,.216,.36*s,.114*s)
    this._tone(out,88,41,.93*s,.086,.36*s,'triangle',.138*s,.49)
    this._air(out,298,2811,.88,.492*s,.291,.622*s,.181*s)
    this._tone(out,149,43,.41*s,.151,.82*s,'sine',.017,.33)
    // Two jaw closures with different pitch, weight and lateral reflection.
    for(const [u,rate,pan] of [[1.16,1.12,-.17],[2.45,.817,.13]]){
      const t=u*s, side=this._pan(pan,out)
      this._sample(side,crack,.323,rate,t)
      this._sample(this._pan(-pan,out),crack,.176,rate*.69,t+.034*s)
      this._tone(out,201,38,.375*s,.226,t,'sine',.002,.277)
      this._air(side,2960,439,.81,.237*s,.208,t,.001)
      this._air(out,732,283,.65,.311*s,.21,t+.011,.005)
    }
    this._tone(out,53,163,.378*s,.114,1.387*s,'triangle',.089*s,.66)
    this._air(out,394,2430,1.5,.527*s,.21,1.34*s,.138*s)
    for(const [u,dir] of [[1.83,-1],[2.1,1]]){
      const side=this._pan(-dir*.56,out)
      marks(side.pan,[[u-.095,-dir*.56],[u,dir*.44],[u+.073,dir*.91]])
      this._air(side,1110,286,.75,.344*s,.243,(u-.098)*s,.099*s)
      this._tone(side,108,49,.24*s,.111,u*s,'triangle')
      this._sample(side,crack,.143,dir===1?1.32:.93,u*s)
    }
    this._air(out,441,108,.78,.431*s,.279,2.77*s)
    this._tone(out,95,36,.424*s,.172,2.77*s,'sine',.012,.56)
  }
  _step(){
    if(this.env.quad) return
    const p=this.player
    const ground=p.y<0?'water':p.surface||(this.env.biome==='ridge'?'rock':p.cover>.2?'grass':this.env.biome==='swamp'?'mud':'grass')
    const amount=p.crouch ? .058 : .117+.038*cap((p.speed||0)/6.7)+.031*cap(p.noise||0)
    const out=this._pan(this.leg*.18,this.actions)
    this.leg=-this.leg
    this._sample(out,this.bank.foot(ground),amount,rand(.87,1.12))
    this._air(out,3900,1390,.75,.22,amount*(.07+.21*(p.cover||0)),.069)
    if(p.cover>.25){
      const pan=this._pan(rand(-.81,.81),this.actions)
      this._air(pan,2340,5930,.7,rand(.29,.57),amount*.53*p.cover,.05,.083)
    }
  }
  _startQuad(speed){
    const c=this.ctx, t=c.currentTime, out=this._gain(0,this.actions)
    const sources=[]
    function loop(buffer,rate,offset=0){
      const src=c.createBufferSource()
      src.loop=true;src.buffer=buffer;src.playbackRate.value=rate
      src.start(t,offset)
      sources.push(src)
      return src
    }
    const layer=(source,pan,type,hz,q)=>{
      const gain=this._gain(0,this._pan(pan,out))
      const filter=this._filter(type,hz,q,gain)
      source.connect(filter)
      return {gain:gain.gain,freq:filter.frequency}
    }
    const hiss=(pan,hz,q)=>layer(loop(this.bank.noise,rand(.85,1.12),rand(0,4)),pan,'bandpass',hz,q)
    const motor=loop(this.bank.engine(),.09)
    this.ride={
      out,sources,rate:motor.playbackRate,started:t,elapsed:1,shift:0,bump:.28,
      gear:speed>18?3:speed>12?2:speed>6?1:0,
      exhaust:layer(motor,-.13,'lowpass',700,.31),
      chamber:layer(motor,.04,'bandpass',143,1.6),
      intake:hiss(.21,569,1.23),windL:hiss(-.7,311,.71),windR:hiss(.7,429,.65),
      tires:hiss(-.2,1590,.84),skid:hiss(.22,860,2.1)
    }
    this._air(out,2420,536,.84,.114,.171,0,.002)
    this._tone(out,104,213,.29,.041,.016,'triangle',.023,.57)
    this._air(out,884,1310,2.5,.319,.121,.023,.021)
    this._tone(out,138,63,.29,.066,.136,'triangle')
    tune(out.gain,1,t,.009)
  }
  _stopQuad(){
    const ride=this.ride, t=this.ctx.currentTime
    this.ride=null
    tune(ride.rate,.05,t,.116)
    tune(ride.out.gain,0,t,.119)
    this._air(ride.out,1520,331,.86,.201,.154,0,.003)
    this._air(ride.out,2770,845,1.26,.141,.174,.108,.002)
    for(const src of ride.sources) src.stop(t+.71)
  }
  _drive(dt,quad){
    if(!quad){
      if(this.ride) this._stopQuad()
      return
    }
    const speed=cap(Math.abs(quad.speed||0),0,23), v=speed/23
    if(!this.ride) this._startQuad(speed)
    const r=this.ride, t=this.ctx.currentTime
    r.elapsed+=dt
    if(r.elapsed<.029) return
    r.bump-=r.elapsed;r.elapsed=0
    // Hysteresis keeps a small speed variation from repeatedly shifting.
    const gear=r.gear
    if(speed>[6.7,12.7,18.3,Infinity][gear]) r.gear++
    else if(speed<[0,5.25,10.6,16.3][gear]) r.gear--
    if(r.gear!==gear){
      r.shift=t+.112
      this._air(r.out,493,206,.93,.133,.121,0,.002)
      this._tone(r.out,118,66,.109,.032)
    }
    const slip=cap(quad.slip||0), gas=cap(quad.gas||0)*(quad.brake?.16:1)
    const load=gas*(t<r.shift?.21:1)
    const age=t-r.started, ratio=[644,349,240,217][r.gear]
    const rise=load*(1740-970*v)+slip*704
    const surge=710*Math.exp(-((age-.29)**2)/.022)
    const jitter=1+.009*Math.sin(t*21)+.006*Math.sin(t*43)+rand(-.007,.007)
    const rpm=age<.1 ? 526 : cap(1340+speed*ratio+rise+surge,1260,8010)
    const rev=cap((rpm-1320)/6680)
    tune(r.rate,rpm/3600*jitter,t,load>.1?.074:.137)
    tune(r.out.gain,1,t,.064)
    tune(r.exhaust.gain,.106+.065*load+.024*rev,t,.047)
    tune(r.exhaust.freq,524+1550*load+751*rev,t,.086)
    tune(r.chamber.gain,.047+.047*load,t)
    tune(r.intake.freq,410+756*rev,t)
    tune(r.intake.gain,.016+.061*load+.021*rev,t)
    const travel=v**1.65, wet=this.player.y<0
    tune(r.windL.gain,travel*(.162+.026*Math.sin(t*4.3)),t,.15)
    tune(r.windR.gain,travel*(.154+.025*Math.cos(t*3.1)),t,.15)
    tune(r.tires.freq,wet?2580:this.player.surface==='rock'?1120:1680,t)
    tune(r.tires.gain,Math.sqrt(v)*(wet?.118:.072),t,.08)
    tune(r.skid.freq,602+283*v+137*Math.cos(t*6.86),t)
    tune(r.skid.gain,(.14*slip+(quad.brake?.076:0))*cap(speed/3),t,.034)
    if(speed>1.2 && r.bump<=0){
      // Vary the ground texture independently of the revs and wheel speed.
      const side=this._pan(rand(-.55,.55),r.out)
      this._air(side,wet?3140:954,wet?837:219,.88,rand(.118,.281),(.052+.069*v)*rand(.68,1.12))
      if(!wet) this._air(side,3470,1730,.86,.103,.057*v,.023,.003)
      r.bump=rand(.146,.392)/(v+.4)
    }
  }
  _bird(day,forest){
    const out=this._pan(rand(-.93,.93),this.chorus)
    // Short, curved whistles mixed with the rasp of a beak.
    const high=day>.35
    const a=high ? rand(1350,3220) : rand(510,850)
    const vol=rand(.004,.016)*(.54+forest*.46)
    const pattern=choose([[.83,1.13,1.36,1.04],[1.14,.91,.86],[.91,1.25],[.73,1.26,.9,.95,1.24]])
    let t=0
    for(const n of pattern){
      const f=a*n, length=high?rand(.083,.2):rand(.26,.41), end=rand(.7,1.08)
      this._tone(out,.88*f,f,length*.41,vol*.8,t,'sine',length*.12,.91)
      this._tone(out,f,f*end,length*.75,vol,t+length*.26,'sine',.009,.75)
      this._tone(out,2.01*f,2*f*end,length*.78,vol*.12,t+length*.26)
      this._air(out,f*1.6,f*1.36,3,.105,vol*.43,t)
      t+=length+rand(.025,.135)
    }
  }
  _music(day,danger){
    const chord=score[this.bar++%score.length]
    const len=rand(10.3,15.1)
    const level=(1-.84*danger)*(.7+.3*day)
    for(let i=0;i<4;i++){
      const target=this._pan([-.19,.22,-.45,.53][i],this.calm)
      const freq=pitch(chord[i]), amplitude=level*[.05,.031,.023,.018][i]
      const start=i*.66
      this._tone(target,freq,freq*1.003,len,amplitude,start,'sine',3.3,.57)
      this._tone(target,freq*1.004,freq*.999,len*.96,amplitude*.58,start+.26,'sine',3,.63)
      this._tone(target,freq*2.001,freq*2,len*.8,amplitude*.19,start+.83,'sine',2.4,.48)
    }
    if(Math.random()<.77){
      let t=rand(2,5)
      const phrase=choose([[2,4,5,3],[5,4,2],[4,3],[2,3,5,4,2]])
      for(const i of phrase){
        const pan=this._pan(rand(-.41,.41),this.calm)
        this._bell(pan,pitch(chord[i]+12),rand(.019,.032)*level,rand(2.4,4.4),t)
        t+=choose([.68,1.36,2.04])
      }
    }
    return len+rand(-2.2,5.6)
  }
  _camp(fires){
    let nearest=23, right=0
    const p=this.player
    for(const f of fires||[]){
      const dx=f.x-p.x, dz=f.z-p.z, d=Math.hypot(dx,dz)
      if(d<nearest){
        nearest=d
        right=(dx*Math.cos(p.yaw||0)+dz*Math.sin(p.yaw||0))/Math.max(.5,d)
      }
    }
    if(!this.fire && nearest<23){
      this.firePan=this._pan(0,this.amb)
      this.fire=this._gain(0,this.firePan)
      this._stream(-.09,308,.61,.41,.42,this.fire).value=.161
      this._stream(.11,2550,.79,1.34,.33,this.fire).value=.043
    }
    if(!this.fire) return
    this.fireLevel=(1-nearest/23)**2
    const t=this.ctx.currentTime
    tune(this.fire.gain,this.fireLevel,t,.17)
    if(this.firePan.pan) tune(this.firePan.pan,right*.86,t,.054)
  }
  _embers(){
    const loud=Math.random()<.17
    const count=1+Math.floor(Math.random()*(loud?5:3))
    for(let i=0;i<count;i++){
      const t=i*.025+rand(0,.015)
      const energy=rand(.051,.119)*(loud?1.26:.87)
      this._air(this.fire,rand(1850,6400),rand(590,2050),1.25,rand(.018,.049),energy,t,.0006)
      this._air(this.fire,rand(515,1100),rand(171,398),.83,rand(.046,.091),energy*1.14,t,.0013)
    }
    if(loud) this._air(this.fire,2320,832,.6,.21,.091,.032,.011)
  }
  _predator(){
    // Breathing follows the animal. The heartbeat stays with the listener.
    const vocal=this._gain(0,this.wild)
    this._gainFrom(vocal,.183,this.wildWet)
    const pan=this._pan(0,vocal), gain=this._gain(1,pan)
    const mouth={x:0,z:0,radius:45,far:168,pan,gain,low:this._filter('lowpass',7200,.4,gain)}
    return {mouth,vocal,pulse:this._gain(0,this.actions),unease:this._gain(0,this.score),
      active:false,quiet:false,intensity:0}
  }
  _heartbeat(h){
    const stress=h.intensity, level=.026+.091*stress
    const pause=.232-.083*stress+rand(-.008,.008)
    for(const [t,f,v] of [[0,94,level],[pause,116,level*.68]]){
      this._tone(h.pulse,f,39,.249,v,t,'sine',.009,.193)
      this._tone(h.pulse,f*1.76,73,.158,v*.26,t+.004,'triangle',.012)
      this._air(h.pulse,207,86,.88,.213,v*1.58,t,.012)
    }
    return 1.074-.601*stress+rand(-.029,.029)
  }
  _watchRex(dt,rex,refresh){
    const t=this.ctx.currentTime
    if(!rex || ['fallen','stasis','hidden','released','dazed'].includes(rex.state)){
      const h=this.predator
      if(!h?.active) return
      h.active=h.quiet=false;h.intensity=0
      for(const bus of [h.vocal,h.pulse,h.unease]) tune(bus.gain,0,t,.089)
      tune(this.chorus.gain,1,t,1.34);tune(this.calm.gain,1,t,1.69)
      this.timers.bird=rand(1.7,3.8)
      return
    }
    const h=this.predator??=this._predator()
    const state=rex.state||'roam', p=this.player
    const dist=Number.isFinite(rex.dist)?rex.dist:Math.hypot(rex.x-p.x,rex.z-p.z)
    const near=cap(1-(Number.isFinite(dist)?dist:90)/92)
    const stalk=state==='stalk'||state==='alert'||state==='stare'
    const charge=state==='charge', focused=!!rex.watching
    const enter=!h.active, changed=enter || state!==h.state
    if(enter){
      h.active=true;h.stare=0;h.seen=false;h.hush=0
      h.dissonance=.451;h.breath=rand(.54,1.29)
      h.exhale=false
    }
    if(changed){
      h.state=state;h.age=Number.isFinite(rex.age)?Math.max(0,rex.age-dt):0
      if(stalk || charge){
        h.hush=rand(3.7,5.2)
        this.timers.heart=Math.min(this.timers.heart,.14)
      }
    }
    const prior=h.age
    h.age=Number.isFinite(rex.age)?rex.age:h.age+dt
    h.intensity=cap(near*(.56+(rex.behind?.194:0))+(stalk?.358:charge?.607:0)+(focused?.132:0))
    h.hush-=dt;h.stare-=dt;h.dissonance-=dt;h.breath-=dt
    const caught=focused&&!h.seen&&h.stare<=0
    if(caught && (stalk || near>.21)){
      h.hush=Math.max(h.hush,rand(3.2,5.9));h.stare=7.6
      h.dissonance=0
      if(!stalk) h.breath=Math.min(h.breath,.34)
    }
    h.seen=focused
    const quiet=charge||stalk||h.hush>0
    if(quiet!==h.quiet){
      h.quiet=quiet
      if(!quiet) this.timers.bird=rand(.91,2.38)
      tune(this.chorus.gain,quiet?0:1,t,quiet?.081:.93)
    }
    if(refresh || changed){
      const sign=rex.behind?-1:1, d=Number.isFinite(dist)?dist:90
      h.mouth.x=rex.x??p.x+sign*d*Math.sin(p.yaw||0)
      h.mouth.z=rex.z??p.z-sign*d*Math.cos(p.yaw||0)
      this._position(h.mouth,enter)
      tune(h.vocal.gain,cap(.54+.44*near+(rex.behind?.15:0)),t,.087)
      tune(h.pulse.gain,cap((h.intensity-.14)*4.6),t,.085)
      tune(h.unease.gain,h.intensity,t,.34)
      tune(this.calm.gain,quiet?.035:1-h.intensity*.78,t,quiet?.23:.91)
    }
    // During a full call, let the quieter sounds stay in the background.
    const level=(rex.call>.08 || t<this.roarEnd ? .29 : 1)
    const out=h.mouth.low
    if(stalk && prior<.28 && h.age>=.28){
      this._growl(out,.28*level,.623)
      this._air(out,777,179,1.23,.237,.251*level,.017,.007)
      h.breath=1.48
    }
    if(stalk && prior<1.29 && h.age>=1.29){
      this._inhale(out,level,.727)
      h.breath=.844;h.exhale=true
    }
    if(h.breath<=0 && !(stalk&&h.age<1.52)){
      if(h.exhale){
        const length=charge?.648:rand(1.02,1.47)
        this._growl(out,level*rand(.204,.289),length)
        this._air(out,883,249,.93,length*.92,.29*level,.035,.086)
        this._air(out,1842,561,1.34,length*.82,.119*level,.03,.072)
        h.breath=length+rand(.514,1.26)+(charge?0:1.88*(1-near))
        if(!h.quiet && near>.29) h.hush=rand(1.57,3.71)
      }else{
        const length=charge?.43:rand(.638,.967)
        this._inhale(out,level*.91,length)
        h.breath=length+rand(.146,.279)
      }
      h.exhale=!h.exhale
    }
    if(h.dissonance<=0 && this.music>.001 && h.intensity>.18){
      const left=this._pan(-.47,h.unease),right=this._pan(.47,h.unease)
      this._tone(left,142,126,3.94,.054,0,'triangle',.85,.62)
      this._tone(right,144.1,130.3,4.19,.041,.09,'sine',1.14,.65)
      this._tone(h.unease,304,298,2.6,.017,.41,'sine',.88,.55)
      this._air(right,821,170,1.61,3.01,.087,.19,.94)
      h.dissonance=rand(5.2,8.4)
    }
  }
  _nature(dt,day,forest,nearWater,danger){
    const timers=this.timers, h=this.predator
    for(const name in timers) timers[name]-=dt
    if(this.fireLevel>.016 && timers.embers<=0){
      this._embers()
      timers.embers=rand(.085,.44)
    }
    if(timers.bird<=0 && danger<.35 && !h?.quiet){
      this._bird(day,forest)
      timers.bird=rand(2.3,8.5)*(1.43-.5*forest)*(1.52-day*.72)
    }
    if(timers.cricket<=0 && !h?.quiet){
      const vol=.0018+.005*(1-day)
      const where=this._pan(rand(-1,1),this.chorus), freq=rand(3830,5200)
      for(let i=0;i<5;i++){
        this._tone(where,freq,freq*.97,.042,vol,i*.059,'sine',.01,.63)
      }
      timers.cricket=rand(.62,2.9)*(1+day*2)
    }
    if(timers.frog<=0 && nearWater>.25 && !h?.quiet){
      const where=this._pan(rand(-1,1),this.chorus), f=rand(229,381)
      for(let i=0;i<2;i++){
        this._tone(where,f*1.13,f*.65,.24,.013*nearWater,i*.19,'triangle',.046,.39)
        this._air(where,710,410,3,.27,.07*nearWater,i*.19,.035)
      }
      timers.frog=rand(6,23)*(1+day*.92)
    }
    if(timers.branch<=0){
      const where=this._pan(rand(-1,1),this.amb)
      this._air(where,2550,1110,.53,.98,.054*forest,0,.25)
      this._air(where,686,320,.94,.13,.075*forest,.35)
      timers.branch=rand(8,28)
    }
    if(timers.water<=0 && nearWater>.19){
      const where=this._pan(rand(-.9,.9),this.amb)
      for(let i=0;i<3;i++){
        const f=rand(590,1450)
        this._tone(where,f,f*1.79,.084,.013*nearWater,i*.068,'sine',.014)
      }
      this._air(where,3120,1330,.51,.5,.057*nearWater,.04,.077)
      timers.water=rand(1.63,6.83)
    }
    if(timers.music<=0 && danger<.6 && this.music>.001 && !h?.quiet) timers.music=this._music(day,danger)
    if(timers.heart<=0 && h?.intensity>.17) timers.heart=this._heartbeat(h)
    else if(timers.heart<=0 && danger>.26){
      this._tone(this.actions,91,37,.32,danger*.073)
      this._tone(this.actions,98,42,.27,danger*.059,.16)
      timers.heart=1.28-.7*danger
    }
  }
  update(dt,player,environment={}){
    this.player=player
    this.env=environment
    if(!this.ctx || this.paused || this.frozen) return
    dt=cap(dt,0,.33)
    const t=this.ctx.currentTime
    const {hour=8,biome='valley',wind=.42,water=0,danger=0,charge=0}=environment
    const day=cap((Math.cos((hour-12)*Math.PI/12)+.19)*2.9)
    const forest=biome==='forest'?1:biome==='swamp'?.84:biome==='ridge'?.21:.65
    const nearWater=player.y<0 ? 1 : cap(water)
    const speed=Math.max(0,player.speed||0)
    this._drive(dt,environment.quad)
    if(environment.quad || player.grounded===false || player.airborne) this.stepDist=0
    else if(speed>.16){
      this.stepDist+=speed*dt
      const step=player.crouch?.62:.72+speed*.111
      if(this.stepDist>=step){
        this.play('step'); this.stepDist%=step
      }
    }else this.stepDist=Math.min(this.stepDist,.27)
    this.elapsed+=dt
    this._watchRex(dt,environment.rex,this.elapsed>.046)
    if(this.elapsed>.046){
      this.elapsed=0
      const tension=this.predator?.intensity||0
      const b=this.bed, air=(cap(wind)*.61+.31)*(1-.52*tension)
      tune(b.windL,.119*air,t,.73);tune(b.windR,.105*air,t,.92)
      tune(b.leavesL,.048*forest*air,t,.45);tune(b.leavesR,.045*forest*air,t,.55)
      tune(b.river,.085*nearWater,t,.55);tune(b.ripple,.036*nearWater,t,.61)
      tune(b.insects,(.004+.028*(1-day))*forest,t,.72)
      tune(this.stress.gain,cap(danger)*.09*(1-.63*tension),t,.21)
      this._camp(environment.fires)
      for(let i=this.spots.length-1;i>=0;i--){
        const s=this.spots[i]
        if(s.end<=t) this.spots.splice(i,1)
        else this._position(s)
      }
    }
    const level=cap(charge)
    if(Math.abs(level-this.charge)>.01 || (!level && this.charge)){
      const freq=87+192*level**1.54
      tune(this.chargeLow.frequency,freq,t)
      tune(this.chargeHi.frequency,freq*1.5+3*(1-level),t)
      tune(this.chargeFifth.frequency,freq*2.005,t)
      tune(this.chargeGain.gain,level ? .016+.052*Math.sqrt(level) : 0,t,level ? .07 : .022)
      if(level>=.986 && this.charge<.986) this._bell(this.actions,pitch(31),.047,.62)
      this.charge=level
    }
    this._nature(dt,day,forest,nearWater,cap(danger))
  }
  play(name,o={}){
    const c=this.ctx
    if(!c || this.frozen) return
    const t=c.currentTime
    const gap = name==='call' ? .087 : name==='step' ? .105 : name==='stomp' ? .065
      : name==='bounce' ? .23 : name==='bearFire' ? .082 : name==='bearHit' ? .078 : .035
    if(t<(this.cooldowns.get(name)||0)) return
    // An inaudible animal should never silence a nearby call in the same frame.
    if(name==='call' || name==='stomp'){
      const source=o.animal||o
      const radius=(voices[source.kind]||voices.tri)[2]
      const max=radius*6*(name==='stomp'?.68:o.type==='roar'?1.68:1)
      if(Math.hypot(source.x-this.player.x,source.z-this.player.z)>max) return
    }
    this.cooldowns.set(name,t+gap)
    const power=cap(o.power??1), kind=o.kind||o.animal?.kind
    const world=(radius,wet,seconds)=>this._world(o,radius,wet,seconds)
    const ui=this.ui, act=this.actions
    switch(name){
      case 'crystal': this._crystal();break
      case 'recharge': this._recharge(cap(o.duration||1.15,.45,2.7));break
      case 'upgrade': this._upgrade();break
      case 'bulletTime': this._bulletTime(cap(o.duration||1.38,.75,2.3));break
      case 'xray': this._xray(cap(o.duration||2.42,1.5,3.55));break
      case 'rexFinale': this._rexFinale(cap(o.duration||3.2,2.5,4.2));break
      case 'boss': this._boss();break
      case 'step': this._step();break
      case 'jump':
        this._air(act,1150,2650,.75,.32,.115)
        this._sample(act,this.bank.foot(this.player.y<0?'water':'grass'),.12,1.3)
        break
      case 'land':
        this._tone(act,141,42,.27,.12)
        this._sample(act,this.bank.foot(this.player.y<0?'water':this.player.surface||'grass'),.19,.88)
        this._air(act,1730,805,.61,.41,.13,.057)
        break
      case 'splash': {
        const out=world(13,.2)
        if(!out) break
        this._sample(out,this.bank.foot('water'),.165,.7)
        this._air(out,2170,430,.51,.88,.196,0,.08)
        for(let i=0;i<8;i++){
          const f=rand(281,1085)
          this._tone(out,f,f*1.76,.109,rand(.018,.04),rand(.02,.35))
        }
        break
      }
      case 'call': {
        const [mass,,radius]=voices[kind]||voices.tri
        const type=o.type||'ambient'
        const strength=type==='roar'? .411:type==='alarm'?.283:type==='pulse'?.265:.198
        const out=world(radius*(type==='roar'?1.68:1),.39,4.35)
        if(!out) break
        const voice=this.bank.voice(kind,type)
        const speed=rand(.906,1.084)
        if(kind==='rex') this.roarEnd=t+voice.duration*.8/speed
        this._sample(out,voice,strength*Math.sqrt(mass),speed)
        if(kind==='plesio'||kind==='mosa')this._surfaceVoice(out,kind==='mosa',strength)
        this._air(out,440,209,.94,voice.duration*.86,strength*.54,.008,.072)
        if(type==='roar'){
          this._air(out,2310,730,.92,voice.duration*.98,strength*.312,.055,.14)
          this._tone(out,75,38,voice.duration*.82,strength*.121,.09,'triangle',.13,.46)
        }
        break
      }
      case 'stomp': {
        const [mass,rate,radius]=voices[kind]||voices.tri
        const out=world(radius*.68,.27)
        if(!out) break
        const level=mass*(.112+.112*power)
        const surface=kind==='mosa'||kind==='plesio'?'water':mass<.5?'grass':'stomp'
        this._sample(out,this.bank.foot(surface),level,rate*rand(.88,1.1))
        if(mass>.7) this._tone(out,88*rate,33,.52,level*.46,0,'sine',.009)
        break
      }
      case 'click':
        this._tone(ui,1130,773,.061,.045)
        this._air(ui,4140,1450,1.3,.049,.093)
        break
      case 'open':
      case 'close': {
        const up=name==='open'
        this._air(ui,up?760:2620,up?3290:615,.89,.26,.081,0,.027)
        this._tone(ui,up?267:433,up?426:238,.18,.051)
        this._bell(ui,pitch(up?19:12),.026,.36,.047)
        break
      }
      case 'binocular':
        this._air(act,1580,4770,1.4,.28,.092,0,.052)
        this._tone(act,179,379,.17,.052,0,'triangle',.048,.56)
        this._air(act,2850,983,1.13,.086,.173,.102)
        this._tone(act,747,565,.093,.047,.108)
        break
      case 'look': this._notes(ui,[24,31],.038,.052,.45);break
      case 'ping':
        this._bell(ui,pitch(31),.075,.84)
        this._tone(ui,349,367,.19,.037)
        break
      case 'pulse': {
        const energy=.6+.4*power
        tune(this.chargeGain.gain,0,t,.013)
        this.charge=0
        this._air(act,4130,660,.6,.35,.33*energy)
        this._air(act,689,2650,1.9,.61,.136*energy,.045)
        this._tone(act,235,41,.54,.253*energy,0,'sine',.004,.32)
        this._tone(act,427+power*200,96,.31,.138*energy,.001,'triangle')
        this._tone(act,1823,642,.27,.074*energy,.009)
        this._bell(act,pitch(19),.061*energy,.89,.056)
        break
      }
      case 'impact': {
        const out=world(49,.28)
        if(!out) break
        this._tone(out,168,41,.33,.23)
        this._air(out,3860,510,.87,.31,.31)
        this._air(out,571,231,.61,.58,.235,.018)
        this._tone(out,632,1497,.12,.052,.023)
        this._notes(ui,[26,31],.036,.039,.41)
        break
      }
      case 'miss':
        this._air(world(24,.23),1920,727,.62,.32,.159)
        this._air(act,417,1600,.84,.27,.077)
        break
      case 'stasis': {
        const out=world(65,.49,3.8)
        if(out){
          this._tone(out,96,44,1.02,.198)
          this._air(out,392,3980,1.74,1.09,.17,0,.3)
          this._tone(out,282,835,.36,.077,0,'sine',.063,.59)
          this._notes(out,[7,14,24,31,38],.097,.082,1.21)
        }
        this._bell(ui,pitch(24),.049,1.42,.156)
        break
      }
      case 'ready':
        this._air(act,817,4190,1.32,.22,.076)
        this._notes(ui,[19,26],.039,.078,.42)
        break
      case 'track':
        this._air(act,1600,3380,.69,.43,.096,0,.079)
        this._notes(ui,[12,19,26],.054,.104,.77)
        break
      case 'claim':
        this._tone(ui,pitch(-12),pitch(-12),1.78,.106,0,'sine',.066,.51)
        this._notes(ui,[0,7,14,19,26],.086,.096,1.48)
        this._air(ui,3100,7300,.72,1.44,.036,.073,.18)
        break
      case 'reward':
        this._notes(ui,[7,12,16,19,26,31],.075,.119,1.66)
        this._tone(ui,pitch(0),pitch(0),1.43,.125,.23,'triangle',.1,.59)
        break
      case 'discover':
        this._notes(ui,[12,14,21,26],.075,.136,1.36)
        this._air(ui,4520,1800,1.02,1.47,.05,.06,.15)
        break
      case 'hurt':
        this._tone(act,157,39,.63,.24,0,'triangle',.003,.24)
        this._sample(act,this.bank.foot('stomp'),.21,.89)
        this._air(act,2230,155,.78,.92,.238)
        this._tone(act,2780,2610,1.07,.014,.021,'sine',.051,.66)
        break
      case 'faint':
        this._tone(act,253,41,1.61,.189,0,'triangle',.06,.46)
        this._air(act,2130,143,.57,1.75,.219,0,.078)
        this._notes(ui,[7,2,0,-12],.069,.25,1.48)
        break
      case 'bearsArrive':
        this._notes(ui,[19,23,26,31,30,26,35],.065,.104,1.04)
        this._tone(act,231,888,.31,.069,.17,'triangle',.038,.62)
        break
      case 'bounce': {
        const out=world(21,.17)
        if(!out) break
        const f=rand(217,411)
        this._tone(out,f*.72,f*2.52,.194,.096,0,'triangle',.008,.62)
        this._tone(out,f*1.78,f*1.53,.21,.057,.127)
        break
      }
      case 'bearFire': {
        const out=world(33,.31)
        if(!out) break
        this._tone(out,342,112,.18,.152,0,'triangle')
        this._tone(out,443,2387,.49,.088,.021,'sine',.029,.54)
        this._air(out,312,4180,.84,.61,.22,0,.052)
        break
      }
      case 'bearHit': {
        const out=world(38,.31)
        if(!out) break
        this._air(out,3380,617,.9,.52,.256)
        this._tone(out,247,56,.41,.174,0,'triangle')
        this._notes(out,[24,31,35,38,43],.084,.057,.89)
        break
      }
    }
  }
}
