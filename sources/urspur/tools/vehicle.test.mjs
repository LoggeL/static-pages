import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {Rover, wheelPositions} from '../src/vehicle.js'
import {Explorer, makeSpace} from '../src/player.js'
import {height, camps} from '../src/terrain.js'
import {createCamps} from '../src/camps.js'
import {createFlora} from '../src/flora.js'
import {Herd} from '../src/animals.js'
import {dist, rand, wrap} from '../src/math.js'

const settings={sensitivity:1,invert:false}
const dt=1/60
const campYaw=[0,-.726,-1.23,-1.82,.572]
const keys=(...codes)=>({keys:new Set(codes),forward:0,side:0,stickRX:0,stickRY:0,lookX:0,lookY:0})
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}, tolerance ${tol}`)

function run(x=-7,z=12,yaw=0,space=makeSpace([]),animals=[]){
  const q=new Rover(space), p=new Explorer(space)
  p.warp(x,z,yaw)
  // Fixtures start at a known heading. Camps exercise the real parking search.
  Object.assign(q,{x,z,yaw,parked:true})
  q.suspension(dt,true)
  assert.ok(q.passable(x,z,yaw,animals))
  assert.ok(q.mount(p,animals))
  function drive(input,count=1,step=dt){
    for(let n=0;n<count;n++)q.update(step,p,input,animals,settings)
  }
  return {q,p,drive}
}

test('Throttle builds smoothly, spin follows distance and braking cannot reverse a stopped quad',()=>{
  const {q,p,drive}=run()
  let previous=0
  for(let i=0;i<60;i++){
    drive(keys('KeyW'))
    assert.ok(q.speed>previous&&q.speed-previous<.2)
    if(i===0)assert.ok(q.gas>0&&q.gas<.25)
    previous=q.speed
    close(q.spin,wrap((12-q.z)/.344))
    close(p.x,q.x);close(p.y,q.y);close(p.z,q.z)
    close(p.speed,q.speed)
  }
  assert.ok(q.speed>7&&q.speed<9)
  const moving=q.speed
  drive(keys(),6)
  assert.ok(q.speed<moving&&q.speed>moving-.5)
  drive(keys('Space'),6)
  assert.ok(q.brake&&q.speed<moving-1.6)
  drive(keys('Space'),32)
  assert.equal(q.speed,0)
  const parked=q.z
  drive(keys(),120)
  close(q.z,parked)
  assert.equal(p.speed,0)
})

test('Opposing input slows forward motion before reversing, with a separate reverse speed limit',()=>{
  const {q,drive}=run()
  drive(keys('KeyW'),48)
  const forward=q.speed
  drive(keys('KeyS'))
  assert.ok(q.brake&&q.speed>0&&q.speed<forward)
  drive(keys('KeyS'),40)
  assert.ok(q.speed<0&&!q.brake)
  const start=q.z
  drive(keys('KeyS'),103)
  assert.ok(q.z>start+5&&q.speed>=-6.8&&q.speed< -4)
  drive({...keys(),padBrake:true},40)
  assert.equal(q.speed,0)
})

test('Right steering turns and leans right, analogue input matches keyboard and reverse turns oppositely',()=>{
  const right=run(),analogue=run(),left=run(),reverse=run()
  right.drive(keys('KeyW','KeyD'),60)
  analogue.drive({...keys(),forward:1,side:1},60)
  left.drive(keys('KeyW','KeyA'),60)
  reverse.drive(keys('KeyS','KeyD'),60)
  const q=right.q
  assert.ok(q.x> -6&&q.z<10&&q.yaw>.5)
  assert.ok(q.steer<0&&q.rotation>0&&q.lean>0)
  assert.ok(left.q.x< -8&&left.q.yaw< -.5&&left.q.lean<0)
  assert.ok(reverse.q.yaw<0&&reverse.q.z>12&&reverse.q.steer<0)
  for(const name of ['x','z','yaw','lean','steer','speed'])close(q[name],analogue.q[name])
  right.drive(keys('KeyW'),60)
  assert.ok(Math.abs(q.steer)<.001&&Math.abs(q.rotation)<.01)
})

test('Looking around changes the camera, not the vehicle course, then recentres while driving',()=>{
  const {q,p,drive}=run(45,-180)
  const input={...keys('KeyW'),lookX:230,lookY:-1000}
  drive(input)
  assert.ok(q.viewYaw>.75&&q.viewTilt>=-.102)
  close(q.yaw,0);close(p.yaw,q.viewYaw)
  assert.equal(input.lookX,0);assert.equal(input.lookY,0)
  drive(input,180)
  close(q.viewYaw,0,.001);close(q.x,45)
  assert.ok(q.z< -199)
})

test('On a cross slope each wheel samples its own ground point and damped suspension settles',()=>{
  const {q,drive}=run(0,0,.44)
  const c=Math.cos(q.yaw),s=Math.sin(q.yaw)
  const heights=wheelPositions.map(([x,z])=>height(q.x-c*x+s*z,q.z-s*x-c*z))
  const mean=heights.reduce((n,h)=>n+h,0)/4
  close(q.y,mean)
  assert.ok(Math.abs(q.pitch)+Math.abs(q.roll)>.1)
  assert.ok(Math.max(...q.travel)-Math.min(...q.travel)>.006)
  for(const [i,[x,z]] of wheelPositions.entries()){
    close(q.elevation[i],heights[i])
    close(q.y+Math.sin(q.roll)*x-Math.sin(q.pitch)*z+q.travel[i],heights[i])
  }
  const {pitch,roll}=q
  q.y+=.13;q.pitch-=.15;q.roll+=.15
  drive(keys())
  assert.ok(q.y>mean&&q.y<=mean+.079)
  drive(keys(),120)
  close(q.y,mean,.00001);close(q.pitch,pitch);close(q.roll,roll)
})

test('Across 24, 60 and 120 Hz, five seconds on the same trail yield comparable speed and distance',()=>{
  const results=[24,60,120].map(hz=>{
    const {q,drive}=run(45,-180)
    drive(keys('KeyW'),hz*5,1/hz)
    assert.ok(q.speed>15&&q.speed<23&&q.z< -240)
    return q
  })
  for(const q of results.slice(1)){
    close(q.z,results[0].z,.65);close(q.speed,results[0].speed,.1)
  }
})

for(const target of ['tree','dinosaur']){
  test(`At the longest game frame a ${target} blocks the quad, then reversing clears the obstacle`,()=>{
    const tree=target==='tree'
    const space=makeSpace(tree?[{x:-7,z:-7,r:.7,h:20}]:[])
    const animals=tree?[]:[{x:-7,z:-7,radius:1,visible:true}]
    const {q,drive}=run(-7,12,0,space,animals)
    q.speed=22
    let impact=false
    const frontGap=tree?.7+.635+.51:1+.685+.55
    for(let i=0;i<35;i++){
      drive(keys('KeyW'),1,.083)
      impact||=q.collided
      assert.ok(q.z>=-7+frontGap&&q.passable(q.x,q.z,q.yaw,animals))
    }
    assert.ok(impact&&q.speed===0&&q.z< -7+frontGap+.20)
    const stop=q.z
    drive(keys('KeyS'),80)
    assert.ok(q.z>stop+2&&q.speed<0)
    if(!tree){
      animals[0].visible=false
      drive(keys('KeyW'),150)
      assert.ok(q.z< -8)
    }
  })
}

test('The shoreline allows shallow water but stops the quad before deep water and leaves reverse available',()=>{
  const {q,drive}=run(0,-30,-Math.PI/2)
  let wet=false,impact=false
  for(let n=0;n<60;n++){
    drive(keys('KeyW'),1,.083)
    const h=height(q.x,q.z)
    wet||=h<0;impact||=q.collided
    assert.ok(h>=-.24)
  }
  assert.ok(wet&&impact&&q.speed===0)
  assert.ok(height(-16,-30)<-.31)
  assert.equal(q.passable(-16,-30,q.yaw,[]),false)
  drive(keys('KeyS'),90)
  assert.ok(height(q.x,q.z)>0)
  for(const [x,z] of [[497,0],[-497,0],[0,497],[0,-497]])assert.equal(q.passable(x,z,0,[]),false)
})

test('A swimmer or tower lookout cannot mount, and a blocked exit leaves the player safely seated',()=>{
  const {q,p}=run()
  let imprisoned=true
  q.space=makeSpace([])
  const free=q.space.blocked
  q.space.blocked=(...args)=>imprisoned||free(...args)
  assert.equal(q.unmount(p,[]),false)
  assert.ok(q.riding&&dist(p,q)===0)
  imprisoned=false
  assert.ok(q.unmount(p,[]))
  p.swim=true
  assert.equal(q.mount(p,[]),false)
  p.swim=false;p.tower={}
  assert.equal(q.mount(p,[]),false)
  p.tower=null
  assert.ok(q.mount(p,[]))
  q.reset()
  assert.ok(!q.parked&&!q.riding&&q.travel.every(n=>n===0))
})
test('An approaching animal cannot trap a stopped rider or be driven through',()=>{
  const animals=[]
  const {q,drive}=run(0,0,0,makeSpace([]),animals)
  // The animal itself moves between frames, violating the initial clearance.
  animals.push({x:0,z:-1.6,radius:1,visible:true})
  assert.equal(q.passable(0,0,0,animals),false)
  assert.equal(q.passable(0,.01,0,animals,.04),false)
  drive(keys('KeyW'),60)
  close(q.z,0);close(q.speed,0)
  drive(keys('KeyS'),120)
  assert.ok(q.z>3&&q.speed<0)
  assert.ok(q.passable(q.x,q.z,q.yaw,animals))
})

test('A rider pinned at the flank can move tangentially but must respect a second animal behind',()=>{
  const animals=[]
  const {q,drive}=run(0,0,0,makeSpace([]),animals)
  animals.push({x:1.55,z:0,radius:1,visible:true},{x:0,z:1.65,radius:1,visible:true})
  assert.equal(q.passable(0,0,.2,animals),false)
  assert.equal(q.passable(.01,0,0,animals),false)
  drive(keys('KeyS'),60)
  close(q.z,0)
  drive(keys('KeyW'),90)
  assert.ok(q.z< -3&&q.speed>0&&q.passable(q.x,q.z,q.yaw,animals))
})

// Build actual camp, rock and tree colliders in Node. Only 2D texture painting
// is stubbed. All placement, terrain heights and spatial indexing run as in game.
let cached
function reserve(){
  if(cached)return cached
  const previous=globalThis.document,noop=()=>{}
  const paint={
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createRadialGradient:()=>({addColorStop:noop})
  }
  for(const name of [
    'arc','beginPath','bezierCurveTo','clip','ellipse','fill','fillRect','fillText','lineTo',
    'moveTo','quadraticCurveTo','rect','restore','save','scale','stroke','translate',
    'clearRect','putImageData','rotate','setTransform'
  ])paint[name]=noop
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  try{
    const scene=new Scene(),env={decorate:noop,quality:0}
    const objects=[...createCamps(scene,env).obstacles,...createFlora(scene,env).obstacles]
    const space=makeSpace(objects),herd=new Herd(space)
    cached={space,animals:herd.animals}
    return cached
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
}

test('All five fast-travel camps allow parking, mounting, driving clear, dismounting and remounting',()=>{
  const {space,animals}=reserve()
  const p=new Explorer(space),q=new Rover(space)
  assert.equal(camps.length,campYaw.length)
  for(const [i,c] of camps.entries()){
    p.warp(c.x,c.z,campYaw[i])
    q.reset()
    assert.ok(q.park(p,animals,true),c.name)
    assert.ok(q.parked&&!q.riding&&dist(p,q)>=3&&dist(p,q)<6,c.name)
    assert.ok(q.passable(q.x,q.z,q.yaw,animals,.04),c.name)
    assert.ok(q.mount(p,animals),c.name)
    const start={x:q.x,z:q.z}
    for(let n=0;n<69;n++)q.update(dt,p,keys('KeyW'),animals,settings)
    assert.ok(dist(q,start)>4.8&&q.speed>7,c.name)
    assert.ok(q.unmount(p,animals),c.name)
    assert.ok(!q.riding&&q.parked&&q.speed===0&&dist(q,p)>1.3,c.name)
    assert.ok(!space.blocked(p.x,p.z,.37,p.y)&&height(p.x,p.z)>=-.22,c.name)
    assert.ok(animals.every(a=>!a.visible||dist(a,p)>=a.radius+.35),c.name)
    assert.ok(q.mount(p,animals)&&dist(q,p)===0,c.name)
  }

})

test('14,040 irregular driving frames on the reserve stay finite, on land and outside colliders',()=>{
  const {space,animals}=reserve()
  const p=new Explorer(space),q=new Rover(space)
  const rng=rand(873210)
  let distance=0
  for(const [i,c] of camps.entries()){
    p.warp(c.x,c.z,campYaw[i])
    q.reset()
    assert.ok(q.mount(p,animals))
    for(let n=0;n<72;n++){
      const input={...keys(),forward:rng()<.21?-1:.5+.5*rng(),side:rng()*2-1,braking:rng()<.06}
      for(let j=0;j<39;j++){
        const step=.004+rng()*.079
        const x=q.x,z=q.z
        input.lookX=(rng()-.5)*8;input.lookY=(rng()-.5)*6
        q.update(step,p,input,animals,settings)
        const span=Math.hypot(q.x-x,q.z-z)
        distance+=span
        assert.ok(span<=22.64*step+1e-8)
        // The odometer integrates short steps around bends and obstacles,
        // so its arc length must be at least the straight-line distance.
        assert.ok(p.speed*step+1e-8>=span&&p.speed<=22.64+1e-8)
        assert.ok(Math.abs(q.x)<=496.8&&Math.abs(q.z)<=496.8&&height(q.x,q.z)>=-.24)
        assert.ok(q.speed>=-6.8&&q.speed<=22.64)
        assert.ok(q.travel.every(v=>Math.abs(v)<=.105))
        assert.ok(q.elevation.every(Number.isFinite))
        assert.ok(q.passable(q.x,q.z,q.yaw,animals))
        for(const v of Object.values(q))if(typeof v==='number')assert.ok(Number.isFinite(v))
        for(const v of Object.values(p))if(typeof v==='number')assert.ok(Number.isFinite(v))
      }
    }
  }
  assert.ok(distance>500)
})
