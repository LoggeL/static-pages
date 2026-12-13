import {clamp,rng} from './math.js'

// Synthesize a small sample library locally on the first explicit unmute.
// Modal resonances are combined with a filtered noise transient and delayed
// micro-impacts. The mixer separately handles distance, stereo and peak levels.
const presets={
  boom:[1.82,46,.52,.84,.063,.24,15],
  stone:[.69,128,.32,.49,.21,.128,14],
  brick:[.51,218,.31,.52,.49,.094,16],
  steel:[1.29,235,.81,.21,.27,.15,4],
  glass:[1.04,1560,.36,.19,.81,.167,83],
  grit:[.44,409,.11,.21,.71,.18,22],
  snap:[.38,133,.32,.64,.56,.054,12],
  swish:[.315,62,.13,.89,.24,.192,0],
  magnet:[1.95,76,.32,.264,.063,1.4,2],
  saw:[.72,342,.24,.45,.87,.23,33],
  flow:[1.34,88,.03,.87,.41,1.53,64],
  tick:[.108,640,.22,.52,.35,.032,2],
  rumble:[2.47,33,.43,.83,.07,.87,38]
}
export function synth(key,rate=32000){
  const [length,base,modal,noisy,color,tail,count]=presets[key]
  const n=Math.floor(rate*length),data=new Float32Array(n)
  const r=rng(base*421)
  const modes=[1,1.47,2.117,3.319,5.55,7.23].map((x,i)=>({
    f:Math.PI*2*base*x/rate,a:modal/(1+i*(key==='steel'?.54:1.55)),phase:r()*.7,
    decay:((key==='steel'||key==='glass')?3.7:7.6)*(1+.22*i)/length
  }))
  const drops=Array.from({length:count},(_,i)=>({
    a:(.156+r()*.532)/(1+.073*i),at:Math.floor(n*(.014+r()*.7)**1.39),
    decay:rate*(.009+r()*(key==='glass'?.09:.038)),
    f:Math.PI*2*base*(.73+r()*(key==='glass'?3.76:2.55))/rate
  }))
  let filtered=0,air=0
  for(let i=0;i<n;i++){
    const t=i/rate,v=i/n
    const noise=r()*2-1
    filtered+=color*(noise-filtered)
    air+=.025*(noise-air)
    const attack=clamp(t/(key==='swish'||key==='magnet'?.071:.0025))
    const fall=key==='swish'?Math.sin(v*Math.PI)**1.5:Math.exp(-t/tail)
    const shift=key==='boom'?1+1.86*Math.exp(-32*t):key==='magnet'?1+.36*Math.sin(6*v)+Math.sin(t*84)*.09:key==='saw'?1+.57*Math.sin(4*v):1
    let val=noisy*fall*(filtered*(key==='glass'?.59:1.13)+air*2.7)
    for(const mode of modes){
      mode.phase+=mode.f*shift
      val+=Math.sin(mode.phase)*mode.a*Math.exp(-mode.decay*t)
    }
    data[i]=val*attack
  }
  for(const d of drops){
    for(let j=d.at;j<Math.min(n,d.at+5*d.decay);j++){
      const dt=j-d.at
      data[j]+=clamp(dt/(.00067*rate))*d.a*Math.exp(-dt/d.decay)*(.71*Math.sin(d.f*dt)+(r()-.5)*.8)
    }
  }
  let peak=.25
  for(let i=0;i<n;i++){
    data[i]*=clamp((n-i)/(rate*.045))
    peak=Math.max(peak,Math.abs(data[i]))
  }
  for(let i=0;i<n;i++)data[i]/=peak
  return data
}
export class Sound {
  constructor(){
    this.enabled=false;this.ctx=null;this.volume=.56;this.suspended=false
    this.samples={};this.active=new Set();this.last={}
  }
  init(){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC)return false
    const ctx=this.ctx=new AC()
    const limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-16;limiter.knee.value=7;limiter.ratio.value=8
    limiter.attack.value=.004;limiter.release.value=.24
    this.master=ctx.createGain()
    this.master.gain.value=0
    limiter.connect(this.master);this.master.connect(ctx.destination)
    this.bus=limiter
    const delay=ctx.createDelay(.4),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    filter.type='lowpass';filter.frequency.value=1650
    gain.gain.value=.164;delay.delayTime.value=.138
    delay.connect(filter);filter.connect(gain);gain.connect(limiter);gain.connect(delay)
    this.echo=delay
    return true
  }
  sample(key){
    if(!this.samples[key]){
      const raw=synth(key)
      const b=this.ctx.createBuffer(1,raw.length,32000)
      b.copyToChannel(raw,0)
      this.samples[key]=b
    }
    return this.samples[key]
  }
  async toggle(){
    if(!this.ctx&&!this.init())return false
    this.enabled=!this.enabled
    if(this.enabled){
      await this.ctx.resume()
      this.mix();this.play('tick',.25,1.4)
    }else{
      this.stop();this.mix()
    }
    return this.enabled
  }
  mix(){
    if(!this.ctx)return
    this.master.gain.setTargetAtTime(this.enabled&&!this.suspended?this.volume:0,this.ctx.currentTime,.018)
  }
  stop(){
    for(const s of this.active)try{s.stop()}catch{}
    this.active.clear()
  }
  play(key,gain,rate=1,pan=0,spacing=.04,delay=0){
    if(!this.enabled||this.suspended||gain<.012||this.active.size>=30)return
    const ctx=this.ctx
    const time=ctx.currentTime+delay
    if(time-(this.last[key]??-10)<spacing)return
    this.last[key]=time
    const src=ctx.createBufferSource(),g=ctx.createGain()
    src.buffer=this.sample(key)
    src.playbackRate.value=clamp(rate*(.95+Math.random()*.1),.31,2.25)
    g.gain.value=Math.min(.93,gain)
    src.connect(g)
    let out=g
    if(ctx.createStereoPanner){
      out=ctx.createStereoPanner();out.pan.value=clamp(pan,-.88,.88);g.connect(out)
    }
    out.connect(this.bus);out.connect(this.echo)
    src.onended=()=>this.active.delete(src);this.active.add(src)
    src.start(time)
  }
  event(e,cam,speed=1){
    if(!this.enabled||!cam)return
    const {point,kind,power,mat}=e
    const rel=point.clone().sub(cam.eye)
    const pan=clamp(rel.dot(cam.right)/(Math.max(1,rel.length())*cam.t*cam.aspect),-.94,.94)
    const vol=clamp(39/(22+rel.length()),.22,1)*clamp(power,.14,1.52)
    const pitch=speed<.8?.61:1
    const play=(key,amount=1,rate=1,gap=.075,delay=0)=>this.play(key,vol*amount,pitch*rate,pan,gap,delay)
    if(kind==='flow')play('flow',.65,.83,.44)
    else if(kind==='plunge'){play('flow',.93,.77,.24);play('stone',.38,.56,.34)}
    else if(kind==='splash'){play('flow',.53,1.31,.27);play('grit',.31,1.52,.089)}
    else if(kind==='rail'){play('steel',.39,.59,.041);play('grit',.31,.53,.083,.045)}
    else if(kind==='clack'){play('steel',.41,.84,.03);play('stone',.38,1.15,.03)}
    else if(kind==='roll')play('steel',.29,1.56,.022)
    else if(kind==='gate'){play('steel',.61,.62);play('grit',.62,.49)}
    else if(kind==='hit'||kind==='wave'){
      play('boom',1,kind==='wave'?.76:1,.16)
      play('snap',.53,.81)
      play('stone',.46,.7,.08,.063)
    }else if(kind==='drop'||kind==='swing'){
      play('swish',.56,kind==='drop'?.48:1.22)
      play('steel',.185,.79)
    }else if(kind==='glass')play('glass',.68,1,.115)
    else if(kind==='fall')play('rumble',.97,.94,.46)
    else if(kind==='snap')play('snap',.61,1.12,.154)
    else if(kind==='field')play('magnet',.72)
    else if(kind==='release')play('boom',.51,1.27)
    else if(kind==='slice')play('saw',.62)
    else if(kind==='crack'||kind==='impact'||kind==='chip'){
      play(mat==='steel'||mat==='plate'?'steel':mat==='brick'?'brick':'stone',kind==='crack'?.58:.34,clamp(1.37-.49*power,.57,1.65),.058)
      if(kind==='crack')play('grit',.48,.93,.1,.047)
    }
  }
}
