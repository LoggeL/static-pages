import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const shots=process.env.SHOTS
if(shots)await mkdir(shots,{recursive:true})
const url=(process.env.URL||'http://127.0.0.1:4287/').split('#')[0]
const browser=process.env.WK?await webkit.launch():await chromium.launch({
  args:['--mute-audio','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const p=await browser.newPage({viewport:{width:1440,height:900}})
await p.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;HTMLMediaElement.prototype.play=()=>Promise.resolve()})
try{
  await p.goto(url+'#nordstadt')
  await p.waitForFunction(()=>window.app)
  console.log(await p.evaluate(()=>{
    const a=window.app
    a.paused=true;a.stopped=true;a.ui.visible(false)
    document.querySelector('#loading').hidden=true
    a.sim.time=0;a.sim.wind()
    document.querySelector('#restore').hidden=true
    const r=a.renderer,g=r.g
    const tri=m=>m.icount/3
    return {scene:tri(r.sceneMesh),street:tri(r.district),trees:tri(r.avenue),multi:!!g.getExtension('WEBGL_multi_draw')}
  }))
  for(const name of ['Nordturm','A8','C4','H10','N18','Stadtplan']){
    const result=await p.evaluate(async([name,count,disable])=>{
      const a=window.app,r=a.renderer,k=a.sim.k,cam=a.camera,gl=r.g
      cam.home(a.sim.site,true)
      if(name==='Stadtplan')cam.overview()
      else if(name!=='Nordturm')cam.visit(a.sim.lots.find(l=>l.code===name))
      cam.update(4,0)
      function frame(i){
        cam.yaw=cam.yawTarget+.034*Math.sin(i*.065)
        cam.yawTarget=cam.yaw
        cam.update(0,0)
        r.render(cam.frame,r.sync(k.parts),a.fx,1/60)
        cam.yawTarget-=.034*Math.sin(i*.065)
      }
      const pixels=new Uint8Array(4)
      const vis=r.visibility
      const full=function(vp,yard,scene,trees){
        yard.draw();scene.draw();trees?.draw()
        this.sent=yard.icount+scene.icount+(trees?.icount||0)
        return trees?3:2
      }
      const capture=fn=>{
        vis.city=fn
        frame(0)
        const {width:w,height:h}=r.frame
        const rgb=new Uint8Array(w*h*4)
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgb)
        return rgb
      }
      const culled=Object.getPrototypeOf(vis).city
      const a1=capture(full),a2=capture(culled)
      const diff=a1.reduce((n,x,i)=>n+(Math.abs(x-a2[i])>2),0)
      vis.city=disable?full:culled
      frame(0);gl.readPixels(720,450,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const start=performance.now()
      for(let i=0;i<count;i++){
        frame(i)
        if(i%8===7)gl.readPixels(720,450,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      }
      gl.readPixels(720,450,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const ms=(performance.now()-start)/count
      frame(0)
      return {diff,ms:+ms.toFixed(2),...r.frameStats,error:gl.getError()}
    },[name,Number(process.env.FRAMES||72),!!process.env.FULL])
    console.log(name,JSON.stringify(result))
    assert.equal(result.error,0)
    assert.equal(result.diff,0,'Die Sichtbarkeitsprüfung darf kein sichtbares Detail entfernen')
    if(shots)await p.screenshot({path:shots+'/'+name+'.png'})
  }
}finally{await browser.close()}
