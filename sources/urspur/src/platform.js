import * as T from 'three'
import {el} from './symbols.js'
import {species} from './species.js'
import {createDinosaur,dinosaurMaterial,pose} from './dinosaurs.js'
export function fail(error){
  console.error(error)
  const screen=el('splash')
  if(!screen)return
  screen.className='fail';screen.hidden=false
  el('loadText').textContent=/webgl|context/i.test(String(error))?'WebGL 2 ist nicht verfügbar. Öffne die HTML-Datei in einem aktuellen Browser mit eingeschalteter Grafikbeschleunigung.':'Fehler beim Laden. '+(error.message||error)
}
export async function loading(percent,label){
  el('loading').style.width=percent+'%'
  el('loadText').textContent=label
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,1)))
  if(percent===100){el('splash').className='done';setTimeout(()=>{if(el('splash').className==='done')el('splash').hidden=true},430)}
}
export function gpu(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.outputColorSpace=T.SRGBColorSpace
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('WebGL context lost')})
  canvas.addEventListener('webglcontextrestored',()=>location.reload())
  return renderer
}
export function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{})
  else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{})
  else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen()
}
export const cameraControl=(selector,documentName)=>{
  const a=document.createElement('a')
  a.href=selector.toDataURL('image/png');a.download=documentName+'.png';a.click()
}

// Generate transparent side profiles directly from the actual skinned meshes.
// Reading a small offscreen target leaves the current view entirely untouched.
export function portraits(renderer){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
  const side=264,h=148
  const screen=document.createElement('canvas')
  screen.width=side;screen.height=h
  const ctx=screen.getContext('2d')
  const target=new T.WebGLRenderTarget(side,h,{samples:4})
  target.texture.colorSpace=T.SRGBColorSpace
  const material=dinosaurMaterial({time:{value:0},decorate(m,k,hook){m.onBeforeCompile=hook;m.customProgramCacheKey=()=>k+'portrait'}})
  const key=new T.DirectionalLight(0xffedce,2.77),fill=new T.DirectionalLight(0xc5efff,2)
  key.position.set(6,7,5);fill.position.set(-5,5,-4)
  scene.add(key,fill,new T.HemisphereLight(0xcbecff,0xd5a376,1.76))
  const results={}
  function get(id){
    if(results[id])return results[id]
    const d=createDinosaur(id,false,material)
    pose(d,{id:5,size:1,x:0,y:0,z:0,speed:0,state:'alert',call:species[id].temper===1?.4:0,lean:0,strike:0,yaw:.212,age:1},1.42,.015,true)
    scene.add(d.mesh)
    d.mesh.geometry.computeBoundingBox()
    const box=d.mesh.geometry.boundingBox,size=box.getSize(new T.Vector3()).multiplyScalar(species[id].size)
    const center=box.getCenter(new T.Vector3()).multiplyScalar(species[id].size)
    const v=Math.max(size.y,size.z*h/side)*.56,hor=v*side/h
    camera.position.set(35,center.y+3,center.z+.5)
    camera.lookAt(0,center.y,center.z)
    Object.assign(camera,{top:v,bottom:-v,left:-hor,right:hor});camera.updateProjectionMatrix()
    const current=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),bg=renderer.getClearColor(new T.Color())
    renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,camera)
    const pixel=new Uint8Array(side*h*4)
    renderer.readRenderTargetPixels(target,0,0,side,h,pixel)
    renderer.setRenderTarget(current);renderer.setClearColor(bg,alpha)
    const img=ctx.createImageData(side,h)
    for(let i=0;i<h;i++)img.data.set(pixel.subarray(4*side*i,4*side*(i+1)),4*side*(h-1-i))
    ctx.putImageData(img,0,0)
    scene.remove(d.mesh);d.mesh.skeleton.dispose()
    return results[id]=screen.toDataURL('image/png')
  }
  return {get,dispose(){material.dispose();target.dispose()}}
}
