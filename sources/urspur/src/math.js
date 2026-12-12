import * as T from "three"

export const PI=Math.PI, TAU=2*PI, DEG=PI/180
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const damp=(a,b,k,dt)=>mix(a,b,1-Math.exp(-dt*k))
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const v3=(x,y,z)=>new T.Vector3(x,y,z)
export const col=c=>new T.Color(c)
export const rand=(seed=42)=>()=>{
  seed=(seed+0x6D2B79F5)|0
  let x=Math.imul(seed^(seed>>>15),1|seed)
  x^=x+Math.imul(x^(x>>>7),61|x)
  return ((x^(x>>>14))>>>0)/4294967296
}

const seed=rand(12345)
const noiseTable=Float32Array.from({length:65536},()=>seed()*2-1)
export function noise(x,z){
  const u=Math.floor(x),v=Math.floor(z),s=x-u,t=z-v
  const i=(u&255), j=(v&255)<<8, k=((u+1)&255),l=((v+1)&255)<<8
  const a=s*s*(3-2*s), b=t*t*(3-2*t)
  return mix(mix(noiseTable[i+j],noiseTable[k+j],a),mix(noiseTable[i+l],noiseTable[k+l],a),b)
}

export function sphereTexture(power=2,side=128){
  const cv=document.createElement('canvas');cv.width=cv.height=side
  const ctx=cv.getContext('2d'),h=side/2,g=ctx.createRadialGradient(h,h,0,h,h,h)
  for(let i=0;i<17;i++) g.addColorStop(i/16,'rgba(255,255,255,'+Math.pow(1-i/16,power)+')')
  ctx.fillStyle=g;ctx.fillRect(0,0,side,side)
  return new T.CanvasTexture(cv)
}
export function geometry(p,c,idx,uv){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  if(c?.length)g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  if(uv?.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(idx?.length)g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function hexMix(a,b,t){return col(a).lerp(col(b),clamp(t))}
export function timer(s){s=Math.ceil(s);return String((s/60)|0).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export const clockText=h=>timer(Math.floor((h%24)*60))
export const fmt=n=>Math.round(n).toLocaleString('de-DE')
