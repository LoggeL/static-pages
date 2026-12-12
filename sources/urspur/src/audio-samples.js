// The animal voices use two irregular vibrating sources, breath and a bank
// of moving resonances. These are designed voices, not historical recordings.
const tau = Math.PI * 2
const rate = 24000
const limit = x => Math.min(1, Math.max(0, x))
const blend = (a,b,t) => a+(b-a)*t
const noise = () => Math.random()*2-1
const sine = x => Math.sin(tau*x)

const voices = {
  // pitch, length, roughness, throat resonances, pitch over the call
  tri:    [ 70, 1.53, .59, [240, 460, 1070, 1980], [.65, 1.04, .89, .95, .75, .61, .46] ],
  para:   [161, 2.15, .16, [300, 610,  926, 1680], [.72, 1.05, 1.33, 1.35, 1.18, .99, .72] ],
  stego:  [ 83, 1.73, .81, [289, 617, 1550, 2600], [.73, 1.13, .72, .92, .74, .55, .44] ],
  raptor: [422,  .98, .51, [790, 1630, 2570, 4290],[.54, 1.24, 1.57, 1.24, .81, .92, .48] ],
  hypsi:  [326, 1.09, .12, [495, 1150, 1880, 3490],[.66, 1.07, 1.21, 1.14, 1.08, .89, .78] ],
  rex:    [ 71, 2.65, .95, [202, 442, 827, 1660], [.56, 1.22, 1.37, 1.24, .92, .74, .41] ],
  plesio: [213, 2.19, .08, [405, 810, 1610, 2840], [.71, .87, 1.24, 1.56, 1.81, 1.57, .82, .93, 1.25, 1.08, .73] ],
  mosa:   [ 56, 2.39, .86, [152, 319, 658, 1340], [.55, .91, 1.42, 1.29, .71, .86, 1.02, .72, .49] ],
  brachio:[ 44, 3.28, .23, [129, 281, 415, 1050], [.72, .93, 1.23, 1.26, 1.11, .83, .67] ],
  spino:  [ 89, 2.31, .76, [244, 545, 1030, 2290], [.55, .96, 1.29, .83, 1.14, .82, .67] ]
}
// Jaw opening, pressure and length of the release are different for each
// species. A double bark, an extended whistle and a bellow breathe differently.
const phrasing = {
  tri:    [[0,.85,1,.97,.72,.54,.67,.4,.22,0], [0,1,.89,.76,.96,.42,.71,.43,.24,0]],
  para:   [[0,.21,.56,.72,.92,1,.97,.98,.91,.72,.46,.17,0], [0,.38,.72,.86,.97,1,.93,.97,.89,.78,.5,.21,0]],
  stego:  [[0,.77,.94,.64,.41,.69,.97,.71,.39,.2,0], [0,1,.87,.62,.34,.81,.94,.56,.46,.27,0]],
  raptor: [[0,.68,1,.81,.73,.92,.72,.49,.25,0], [0,.92,1,.71,.68,.85,.58,.35,.19,0]],
  hypsi:  [[0,.41,.81,1,.88,.79,.64,.36,.15,0], [0,.72,.97,.99,.87,.68,.53,.27,.12,0]],
  plesio: [[0,.28,.84,.97,.85,.91,.73,.39,.04,.32,.82,.92,.72,.32,0], [0,.26,.88,1,.91,.95,.77,.31,.06,.36,.79,.86,.64,.27,0]],
  mosa:   [[0,.41,.94,1,.98,.79,.74,.46,.54,.73,.57,.34,.19,0], [0,.58,.94,1,.82,.96,.78,.62,.44,.74,.84,.62,.29,0]],
  rex:    [[0,.24,.92,1,.99,.78,.71,.89,.85,.78,.81,.73,.67,.41,.52,.36,.19,.09,0],
           [0,.21,.95,1,.91,.74,.66,.92,.96,.91,.96,.72,.63,.36,.44,.28,.27,.12,0]],
  brachio:[[0,.32,.61,.89,.92,.97,.98,.94,.86,.74,.55,.42,.19,0], [0,.51,.73,.82,.98,1,.97,.91,.76,.72,.59,.53,.21,0]],
  spino:  [[0,.54,.7,.88,.92,.56,.47,.68,.86,.64,.39,.24,.19,0], [0,.74,.88,1,.83,.34,.31,.89,.95,.77,.54,.44,.19,0]]
}

function contour(values,x){
  const u = limit(x)*(values.length-1)
  const i = Math.min(values.length-2,Math.floor(u)), f = u-i
  return blend(values[i],values[i+1],f*f*(3-2*f))
}

// Stable, tunable band pass. The update rate for moving formants is 250 Hz.
class Resonator {
  constructor(f,q){
    this.a = this.b = 0
    this.tune(f,q)
  }
  tune(f,q){
    const w = tau*f/rate
    const r = Math.exp(-w/(q*2))
    this.p = 2*r*Math.cos(w)
    this.q = -r*r
    this.g = (1-r)*2*Math.sin(w)
  }
  sample(x){
    const y = this.g*x + this.p*this.a + this.q*this.b
    this.b = this.a
    this.a = y
    return y
  }
}

function normalize(data, peak){
  let m = .00001
  for(let i=0;i<data.length;i++) m = Math.max(m,Math.abs(data[i]))
  const gain = peak/m
  for(let i=0;i<data.length;i++) data[i] *= gain
}

function vocal(ctx,kind,type){
  const [base,duration,grit,formants,shape] = voices[kind] || voices.tri
  const [jaw,pressure] = phrasing[kind] || phrasing.tri
  const loud = type === 'roar', alarm = type === 'alarm', mild = type === 'ambient'
  const length = duration * (loud ? 1 : alarm ? .75 : mild ? .68 : .43)
  const buf = ctx.createBuffer(1, Math.ceil(rate*length), rate)
  const out = buf.getChannelData(0)
  const throat = formants.map(f => new Resonator(f,4))
  const rough = grit * (mild ? .68 : 1)
  const pitch = base * (mild ? .77 : alarm ? 1.22 : loud ? 1 : 1.4)
  const fast = kind === 'raptor'
  const chestLevel = kind === 'rex' ? .14 : kind==='mosa' ? .185 : kind==='brachio' ? .086 : .073
  const horn = kind === 'para' || kind === 'brachio' || kind === 'hypsi' || kind==='plesio'
  const close = fast ? .127 : horn ? .082 : .033
  const callSteps = alarm || (mild && (fast || kind === 'tri' || kind === 'stego' || kind === 'hypsi')) ? 2 : 1
  const wobble = 4.3 + base*.009
  let p = 0, q = 0, glottis = 0, jitter = 0, breath = 0, filter = 0
  let open = 0, freq = 0, amp = 0, envelope = 0
  for(let i=0;i<out.length;i++){
    const t = i/rate
    if(i%96 === 0){
      const progress = i/out.length
      const part = progress*callSteps
      const first = callSteps>1 && part<1
      const f = part-Math.floor(part)
      const u = first ? limit(f*1.28) : f
      const throatPitch = contour(shape,u) * (first ? 1.13 : 1)
      open = contour(jaw,u)
      freq = pitch * throatPitch * (1+.024*sine(t*wobble)+.011*sine(t*11.3))
      for(let j=0;j<throat.length;j++){
        const formant = formants[j]*(.66+.36*open+.012*sine(t*3.1+j*.31))
        throat[j].tune(formant, 7.9 - j*.63 - rough*3.7)
      }
      amp = contour(pressure,u)
      if(kind==='spino') amp *= .83 + .17*sine(t*15.3+sine(2.4*t))
      if(kind==='mosa') amp *= .79+.21*sine(t*10.4+.68*sine(1.43*t))
      if(fast) amp *= .86+.14*sine(t*22.2)
    }
    envelope += (amp-envelope)*.011
    const n = noise()
    jitter += (n-jitter)*.016
    breath += (n-breath)*.53
    p += freq*(1+rough*(1.6*jitter+.079*sine(31*t)))/rate
    q += freq*(.495+rough*(.231+.058*sine(13*t)+1.2*jitter))/rate
    // Fast closure of the vocal folds supplies upper harmonics.
    const cycle = p-Math.floor(p)
    const flow = cycle<.52 ? 1-Math.cos(cycle*Math.PI/.52)
      : cycle<.52+close ? 1+Math.cos((cycle-.52)*Math.PI/close) : 0
    const closure = (flow-glottis)*rate/Math.max(1,freq)*.043
    glottis = flow
    const rasp = 1+rough*(.57*sine(q*.52)+.34*sine(29*t)+.21*sine(39*t))
    const fold = sine(p)
    const sub = sine(q)
    const turbulence = breath*(.16+1.23*rough)*(1.12-.33*open+rough*.36*sub)
    const source = (closure+.17*rough*sub)*rasp*(kind==='plesio'?.31:1)+turbulence
    const f0 = throat[0].sample(source), f1 = throat[1].sample(source)
    const f2 = throat[2].sample(source), f3 = throat[3].sample(source)
    const chest = chestLevel*(fold+.62*sub)*rasp
    // A clear, gliding overtone for the long neck and a rattling undertone
    // for the heavy swimmer. Follow the moving pitch in both mouth shapes.
    const howl = kind === 'rex' ? .19*sine(q*3.7+.23*sine(16*t))*open
      : kind==='plesio' ? (.31*fold+.36*sine(p*1.99+.12*sine(4*t))+.15*sine(p*3.006))*open
      : kind==='mosa' ? .17*sine(1.57*p+.61*sine(19.2*t))*rasp*open
      : fast ? .127*sine(p*2.7+.08*sine(19*t))*open : 0
    const voiced = chest + 1.41*f0 + 1.35*f1 + (horn ? 1.38 : 1.1)*f2 + .55*f3 + howl
    const output = Math.tanh(voiced*(.82+rough*.43))
    filter += (output-filter)*(fast ? .78 : .51)
    out[i] = filter*envelope*limit((out.length-i)/500)
  }
  normalize(out,.88)
  return buf
}

const grounds = {
  // fall, body, grit, centre band, brittle accents, heel pitch
  grass:[.34,.55,.44,2390,42,128],
  rock: [.28,.78,.39,1310,15,183],
  mud:  [.37,.76,.35, 580,13,107],
  sand: [.32,.45,.53,1670, 8,127],
  wood: [.33,.96,.2,  960, 4,193],
  water:[.51,.5, .76,2460,25,132],
  stomp:[.68,.97,.29, 609,24, 79]
}

function footfall(ctx,surface){
  const [length,weight,grit,hz,count,heel] = grounds[surface] || grounds.grass
  const buf = ctx.createBuffer(1,Math.floor(rate*length),rate)
  const out = buf.getChannelData(0)
  const damp = surface==='water' || surface==='mud'
  const wood = surface==='wood', heavy = surface==='stomp'
  const coarse = new Resonator(hz*(1+.09*noise()), .96)
  const impact = new Resonator(heel*1.45,wood ? 5.2 : 1.76)
  const low = new Resonator(heel*.8,1.31)
  let p=0, q=0
  for(let i=0;i<out.length;i++){
    const x = i/out.length, t = i/rate
    const n = noise(), m = noise()
    const heelDrop = Math.exp(-x*8)
    const toe = Math.max(0,x-.32)
    const sole = heelDrop + toe*Math.exp(-toe*13)*20
    const gritGain = Math.sin(Math.PI*x)*Math.exp(-x*(damp? 1.82 : 3.47))*2.5
    p += heel*(.54+.7*Math.exp(-x*24))/rate
    q += heel*1.73/rate
    const thud = sine(p+.1*sine(t*8))*(heavy ? .51 : .33)*heelDrop + (wood ? .17*sine(q)*heelDrop : 0)
    const body = weight*(thud + (impact.sample(n)*1.46+low.sample(m)*3)*sole)
    const brush = grit*coarse.sample(m)*gritGain
    out[i] = (body+brush)*limit(t/.003)*limit((1-x)*13)
  }
  for(let j=0;j<count;j++){
    const start = Math.floor(out.length*(.04+Math.random()*.73))
    const samples = Math.floor((.006+Math.random()*(damp ? .063 : .018))*rate)
    const strength = grit*(.08+Math.random()*.31)*(1-start/out.length)
    const f = hz*(.43+.75*Math.random())/rate
    for(let i=0;i<samples && i+start<out.length;i++){
      const x = i/samples
      const tone = damp ? sine(i*f*(1+.31*x)) : .54*sine(i*f)+noise()
      out[i+start] += tone*strength*Math.exp(-x*3)*limit(x*30)*limit((1-x)*15)
    }
  }
  normalize(out,.85)
  return buf
}

// A dry snap followed by short, increasingly scattered hollow knocks.
function crack(ctx){
  const buf=ctx.createBuffer(1,Math.floor(rate*.425),rate)
  const data=buf.getChannelData(0)
  const times=[0,.006,.017,.031,.047,.072,.089,.129,.19,.228,.304]
  for(let j=0;j<times.length;j++){
    const start=Math.floor(rate*times[j])
    const scale=1+noise()*.29, level=j===0?1:.64*Math.exp(-j*.148)
    const low=new Resonator(392*scale,5.1)
    const mid=new Resonator(1259*scale,13)
    const high=new Resonator(2970*scale,17)
    for(let i=0;i<2000;i++){
      const thwack=noise()*Math.exp(-i/(j===0?138:62))*limit(i/6)
      const x=low.sample(thwack)*3.1+mid.sample(thwack)*2+high.sample(thwack)*.83
      data[start+i]+=level*(x+thwack*.134)
    }
  }
  normalize(data,.89)
  return buf
}

// Uneven twin-cylinder exhaust pulses at a reference speed of 3600 rpm.
// Wrap the tails of the last pulses through frame zero for a seamless loop.
function engine(ctx){
  const cycle=rate/30, length=cycle*54
  const buf=ctx.createBuffer(1,length,rate), out=buf.getChannelData(0)
  const pulse=new Float32Array(960), rush=new Float32Array(960)
  for(let i=0;i<pulse.length;i++){
    const t=i/rate
    const body=sine(112*t+.074*(1-Math.exp(-370*t)))*Math.exp(-99*t)
    const bark=sine(253*t)*Math.exp(-151*t)+.64*sine(511*t)*Math.exp(-264*t)
    pulse[i]=(body+.41*bark)*limit(i/6)
    rush[i]=(.26*Math.exp(-285*t)+.05*Math.exp(-81*t))*limit(i/4)
  }
  for(let j=0;j<54;j++){
    for(let k=0;k<2;k++){
      const start=Math.floor(cycle*(j+.023+.375*k+.008*noise()))
      const pressure=(1+.087*noise())*(k?.87:1)
      let hiss=0
      for(let i=0;i<pulse.length;i++){
        hiss+=(noise()-hiss)*.59
        out[(start+i)%length]+=pressure*(pulse[i]+hiss*rush[i])
      }
    }
  }
  normalize(out,.88)
  return buf
}

// A short open-air reflection field with discrete bounces off distant cliffs.
function reflections(ctx){
  const sr = ctx.sampleRate, size = Math.floor(sr*1.8)
  const buf = ctx.createBuffer(2,size,sr)
  for(let channel=0;channel<2;channel++){
    const data = buf.getChannelData(channel)
    let damp=0, sum=0
    for(let i=0;i<size;i++){
      const t=i/sr
      damp += (noise()-damp)*.48
      const a = damp*limit((t-.031)*8)*Math.exp(-t*3.85)
      data[i]=a;sum+=a*a
    }
    const gain=.64/Math.sqrt(sum)
    for(let i=0;i<size;i++) data[i]*=gain
    for(const [time,level] of [[.038,.24],[.084,.18],[.156,.22],[.275,.12],[.41,.054]]){
      const offset = noise()*.007
      data[Math.floor((time+offset)*sr)] += level
    }
  }
  return buf
}

export function makeBank(ctx){
  const sounds = new Map()
  const noiseBuf = ctx.createBuffer(1,rate*5,rate)
  const data = noiseBuf.getChannelData(0)
  for(let i=0;i<data.length;i++) data[i]=noise()
  function get(key,make){
    if(!sounds.has(key)) sounds.set(key,make())
    return sounds.get(key)
  }
  return {
    noise:noiseBuf,
    reverb:reflections(ctx),
    engine(){return get('quad',()=>engine(ctx))},
    crack(){return get('crack',()=>crack(ctx))},
    voice(kind,type){return get(kind+'-'+type,()=>vocal(ctx,kind,type))},
    foot(ground){return get(ground+(Math.random()*3|0),()=>footfall(ctx,ground))}
  }
}
