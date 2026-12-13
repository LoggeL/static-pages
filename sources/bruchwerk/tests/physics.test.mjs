import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Kernel,piece} from '../src/kernel.js'
import {V,rng,Y} from '../src/math.js'
import {fracture,ringSector,boxFaces,solid,cleave} from '../src/fracture.js'
const binary=readFileSync(new URL('../engine/bruchkern.wasm',import.meta.url))
const k=new Kernel(binary),step=1/90
const box=(x,y,z,a=1,b=1,c=1)=>k.add(piece(V(x,y,z),V(a,b,c),{density:1800}))
const near=(x,w,tol)=>assert.ok(Math.abs(x-w)<tol,x+' != '+w+' ± '+tol)
const advance=(n,g)=>{for(let i=0;i<n;i++)k.step(step,null,g);assert.equal(k.api.errors(),0)}
test('Freier Fall und Energieverlust beim Aufprall',()=>{
  k.reset()
  let b=k.assemble([box(0,6,0)])
  advance(90)
  near(b.pos.y,6-4.905,.06)
  advance(270)
  near(b.pos.y,.5,.005)
  assert.ok(b.sleeping)
})
test('Kontaktflächen tragen einen Stapel ohne sichtbare Drift',()=>{
  k.reset()
  const stack=Array.from({length:8},(_,i)=>k.assemble([box(0,.5+i,0)]))
  advance(600)
  for(const [i,b] of stack.entries()){
    near(b.pos.y,i+.5,.045)
    near(b.pos.x,0,.03)
    assert.ok(b.sleeping)
  }
})
test('Kraft außerhalb des Schwerpunkts erzeugt Rotation',()=>{
  k.reset()
  const b=k.assemble([box(0,4,0)])
  k.impulse(b,V(1800,0,0),V(0,4.5,0))
  near(b.vel.x,1,.0001);near(b.omega.z,-3,.0001)
  advance(14,0)
  assert.ok(b.rot.z<-.21)
})
test('Voronoi-Bruch und ebener Schnitt erhalten Volumen und Schwerpunkt',()=>{
  k.reset()
  const rand=rng(5)
  for(let i=0;i<80;i++){
    const p=box(0,0,0,rand()*3+.12,rand()*3+.12,rand()*3+.12)
    const pieces=fracture(p,V(),9,rand)
    const center=V()
    for(const s of pieces)center.addScaledVector(s.center,s.volume)
    near(pieces.reduce((v,s)=>v+s.volume,0),p.volume,.0001)
    near(center.length(),0,.0001)
    const halves=cleave(boxFaces(p.size),V(1,.1,.7).normalize(),V())
    near(halves[0].volume,p.volume/2,.00001)
  }
})
test('Konvexe Trümmer bleiben auf ihrer Bruchfläche liegen',()=>{
  k.reset()
  const p=piece(V(),V(2,2,2),{density:2000})
  const chunks=fracture(p,V(),16,rng(143))
  const bodies=chunks.map((s,i)=>{
    const part=k.add(piece(V(i*4,2+i*.125,0),s.size,{solid:s,density:2100}))
    part.rot.setFromAxisAngle(V(.3,.4,.7).normalize(),i)
    return k.assemble([part])
  })
  advance(720)
  for(const b of bodies){
    const points=b.parts[0].faces.flatMap(f=>f.points)
    const h=Math.min(...points.map(v=>v.clone().applyQuaternion(b.rot).y+b.pos.y))
    near(h,0,.014)
    assert.ok(b.sleeping)
  }
  assert.equal(k.proxies,0)
})
test('Kugel überträgt Impuls auf losen Quader',()=>{
  k.reset()
  const b=k.assemble([box(0,3,0)])
  const s=k.assemble([k.add(piece(V(-3,3,0),V(1,1,1),{mass:1800,radius:.5}))])
  k.impulse(s,V(18000,0,0))
  advance(30,0)
  near(b.vel.x+s.vel.x,10,.11)
  assert.ok(b.vel.x>5)
})
test('Sichtstrahl schneidet echte Hohlräume und trifft die Innenseiten',()=>{
  k.reset()
  for(let i=0;i<12;i++){
    const s=ringSector(2,2,.22,1,i*Math.PI/6,(i+1)*Math.PI/6)
    k.add(piece(s.center.clone().add(Y),s.size,{density:2300,solid:s}))
  }
  let hit=k.ray(V(0,3,0),V(0,-1,0))
  assert.equal(hit.part,null)
  hit=k.ray(V(0,1,0),V(0,0,1))
  near(hit.distance,1.78,.01)
  assert.ok(hit.normal.z<-.9)
})

test('Schlafende Körper werden beim Aufwecken und Entfernen sofort neu gezählt',()=>{
  k.reset()
  const b=k.assemble([box(0,1.3,0)])
  advance(240)
  assert.equal(k.api.asleep(),1)
  k.wake(b.pos,2)
  assert.equal(k.api.asleep(),0)
  advance(240)
  k.impulse(b,V(4,0,0))
  assert.equal(k.api.asleep(),0)
  advance(240)
  assert.equal(k.api.asleep(),1)
  k.remove(b)
  assert.equal(k.api.asleep(),0)
})
test('Auch eine lange, dünne Wehrkante wird bei der Kollision berücksichtigt',()=>{
  k.reset()
  box(0,2,0,48,4,1.54)
  const b=k.assemble([box(22,6,0)])
  advance(310)
  near(b.pos.y,4.5,.008)
  assert.equal(k.api.errors(),0)
})
test('Getrennte Verbundkörper behalten den lokalen Dreh- und Translationsimpuls',()=>{
  k.reset()
  const pieces=[box(-1,4,0),box(1,4,0)]
  const b=k.assemble(pieces)
  k.impulse(b,V(300,0,7200),V(-1,4.5,0))
  advance(29,0)
  const velocities=pieces.map(p=>k.velocity(b,p.pos))
  k.remove(b)
  const children=pieces.map(p=>k.assemble([p],b))
  const momentum=V()
  for(const [i,t] of children.entries()){
    near(t.vel.distanceTo(velocities[i]),0,.0001)
    near(t.omega.distanceTo(b.omega),0,.0001)
    momentum.addScaledVector(t.vel,t.mass)
  }
  near(momentum.divideScalar(b.mass).distanceTo(b.vel),0,.0001)
})
