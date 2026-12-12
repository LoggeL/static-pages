import {el,icon} from './symbols.js'
import {clamp} from './math.js'

export class Controls{
  constructor(canvas,allowed,action){
    this.canvas=canvas;this.allowed=allowed;this.action=action
    this.keys=new Set();this.reset()
    this.touch=matchMedia('(pointer:coarse)').matches
    this.gamepad=false
    const panel=el('touch')
    panel.innerHTML=`
      <button data-touch="KeyX" aria-label="Quad">${icon('quad',23)}</button>
      <div id="stick" data-touch="move"><span></span></div>
      <button data-touch="run" aria-label="Sprinten">${icon('walk',24)}</button>
      <button data-touch="KeyC" aria-label="Ducken">${icon('crouch',22)}</button>
      <button data-touch="KeyB" aria-label="Fernglas">${icon('lens',23)}</button>
      <button data-touch="aim" aria-label="Anvisieren">${icon('cross',25)}</button>
      <button data-touch="KeyE" aria-label="Interagieren">E</button>
      <button data-touch="Space" aria-label="Springen">${icon('jump',21)}</button>
      <button data-touch="fire" aria-label="Schießen">${icon('bolt',33)}</button>`
    const touches=new Map()
    const touchMove=e=>{
      const item=touches.get(e.pointerId)
      if(!item||!allowed())return
      if(item.type==='move'){
        const x=e.clientX-item.x,y=e.clientY-item.y, r=Math.max(item.r,Math.hypot(x,y))
        this.forward=-y/r;this.side=x/r
        el('stick').firstChild.style.transform='translate('+x*item.r/r+'px,'+y*item.r/r+'px)'
      }else if(item.type==='look'){
        const k=2.643
        this.lookX+=(e.clientX-item.x)*k;this.lookY+=(e.clientY-item.y)*k
        item.x=e.clientX;item.y=e.clientY
      }
    }
    const touchStart=e=>{
      if(!allowed())return
      e.preventDefault()
      this.touch=true;document.body.classList.add('touch')
      const target=e.target.closest('[data-touch]')||canvas,type=target.dataset.touch||'look'
      target.setPointerCapture(e.pointerId)
      const box=target.getBoundingClientRect()
      const item={target,type,x:e.clientX,y:e.clientY}
      if(type==='move'){item.x=box.x+box.width*.5;item.y=box.y+box.height*.5;item.r=box.width*.326}
      touches.set(e.pointerId,item)
      if(type==='Space')this.braking=true
      if(type==='aim'||type==='run'){this[type]=!this[type];target.classList.toggle('on',this[type])}
      else if(type==='fire')this.press()
      else if(type==='move')touchMove(e)
      // A second finger (for example while moving) does not generate a click.
      else if(type!=='look'&&(type!=='KeyE'||!e.isPrimary))action(type)
    }
    const touchEnd=(e,cancel=false)=>{
      const item=touches.get(e.pointerId)
      if(!item)return
      if(item.type==='move'){this.forward=this.side=0;el('stick').firstChild.style.transform=''}
      if(item.type==='Space')this.braking=false
      if(item.type==='fire'){if(cancel)this.fire=false;else this.release()}
      touches.delete(e.pointerId)
    }
    panel.addEventListener('pointerdown',touchStart)
    // Interacting can replace the overlay. On mobile WebKit, hiding the
    // original surface on pointerdown sends the tap to the new menu below.
    panel.querySelector('[data-touch="KeyE"]').onclick=e=>{
      e.preventDefault()
      if(allowed())action('KeyE')
    }
    canvas.oncontextmenu=e=>e.preventDefault()
    canvas.onpointerdown=e=>{
      if(!allowed())return
      if(e.pointerType==='touch'||e.pointerType==='pen'){touchStart(e);return}
      if(this.touch&&!matchMedia('(pointer:coarse)').matches){this.touch=false;document.body.classList.remove('touch')}
      if(document.pointerLockElement!==canvas){
        this.lock()
        this.drag={x:e.clientX,y:e.clientY,moved:0,button:e.button}
        try{canvas.setPointerCapture(e.pointerId)}catch{}
      }
    }
    // Pointer events only fire when the first button goes down or the last
    // goes up. Mouse events retain both controls while aiming and firing.
    canvas.onmousedown=e=>{
      if(!allowed())return
      if(e.button===0){
        // A drag is a look gesture on browsers without pointer lock.
        if(this.drag&&!this.locked)this.pendingClick=true
        else this.press()
      }
      if(e.button===2)this.aim=true
      if(e.button===1)action('KeyB')
    }
    this.locked=false
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        if(!allowed()){document.exitPointerLock?.();return}
        this.locked=true;this.fallback=false;this.drag=null
      }
      else{
        const pause=this.locked&&allowed()&&performance.now()-this.unlockTime>300
        this.locked=false
        if(pause)action('Escape')
      }
    })
    document.addEventListener('pointerlockerror',()=>this.failedLock())
    window.addEventListener('pointermove',e=>{
      if(!allowed())return
      if(touches.has(e.pointerId)){touchMove(e);return}
      if(document.pointerLockElement===canvas){
        if(Math.abs(e.movementX)<1024&&Math.abs(e.movementY)<830){this.lookX+=e.movementX;this.lookY+=e.movementY}
      }else if(this.drag){
        const x=e.clientX-this.drag.x,y=e.clientY-this.drag.y
        this.drag.moved+=Math.hypot(x,y)
        if(this.drag.button===0&&this.drag.moved>6)this.pendingClick=false
        this.lookX+=x*1.41;this.lookY+=y*1.41
        this.drag.x=e.clientX;this.drag.y=e.clientY
      }
    })
    window.addEventListener('pointerup',e=>{
      if(touches.has(e.pointerId)){touchEnd(e);return}
      this.drag=null
    })
    window.addEventListener('mouseup',e=>{
      if(e.button===0){if(this.pendingClick)this.press();this.pendingClick=false;this.release()}
      if(e.button===2)this.aim=false
    })
    window.addEventListener('pointercancel',e=>{touchEnd(e,true);this.drag=null;this.pendingClick=this.fire=false})
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey&&['KeyW','KeyR','KeyL','KeyT'].includes(e.code)&&!allowed()||e.metaKey||e.altKey)return
      if(e.target.matches('input:not([type=button]), select, textarea')&&!allowed()&&e.code!=='Escape')return
      if(allowed()||e.code==='Escape')e.preventDefault()
      if(e.repeat)return
      this.keys.add(e.code)
      if(allowed()&&(e.code==='KeyF'||e.code==='Enter'))this.press()
      else if(allowed()&&(e.code==='KeyZ'||e.code==='KeyY'))this.aim=true
      else action(e.code)
    })
    window.addEventListener('keyup',e=>{
      this.keys.delete(e.code)
      if(e.code==='KeyF'||e.code==='Enter')this.release()
      if((e.code==='KeyZ'||e.code==='KeyY'))this.aim=false
    })
    canvas.addEventListener('wheel',e=>{
      if(!allowed())return
      e.preventDefault();action(e.deltaY<0?'ZoomIn':'ZoomOut')
    },{passive:false})
    window.addEventListener('blur',()=>{this.reset();touches.clear();if(allowed())action('Blur')})
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&allowed())action('Blur')})
    if(this.touch)document.body.classList.add('touch')
    this.previousButtons=[];this.unlockTime=-500
    window.addEventListener('gamepaddisconnected',()=>{this.gamepad=false;this.reset()})
  }
  failedLock(){
    this.fallback=true
    // Escape can put the browser into a temporary re-lock cooldown.
    // Permit a new, explicit click once the cooldown has expired.
    this.retryLock=performance.now()+1550
  }
  lock(){
    if(this.touch||this.fallback&&performance.now()<this.retryLock||document.pointerLockElement===this.canvas)return
    if(!this.canvas.requestPointerLock){this.fallback=true;return}
    try{const attempt=this.canvas.requestPointerLock();attempt?.catch(()=>this.failedLock())}catch{this.failedLock()}
  }
  unlock(){
    this.unlockTime=performance.now()
    this.reset()
    if(document.pointerLockElement===this.canvas)document.exitPointerLock?.()
  }
  reset(){
    this.keys.clear();this.pendingClick=this.fire=this.aim=this.run=this.shot=false
    this.padAim=this.padRun=this.padBrake=this.braking=false
    this.forward=this.side=this.lookX=this.lookY=this.stickRX=this.stickRY=0
    this.drag=null
    document.querySelectorAll('#touch .on').forEach(b=>b.classList.remove('on'))
    if(el('stick'))el('stick').firstChild.style.transform=''
  }
  press(){
    if(!this.allowed())return
    if(this.action('press')!==false)this.fire=true
  }
  release(){
    if(this.fire&&this.allowed())this.shot=true
    this.fire=false
  }
  poll(){
    if(!navigator.getGamepads)return
    const g=navigator.getGamepads()[0]
    if(!g||g.mapping!=='standard')return
    const btn=g.buttons.map(b=>b.pressed)
    this.gamepad=true
    const down=i=>btn[i]&&!this.previousButtons[i]
    if(this.allowed()){
      const axis=k=>Math.sign(k)*clamp((Math.abs(k)-.145)/.855)
      this.side=axis(g.axes[0]);this.forward=-axis(g.axes[1])
      this.stickRX=axis(g.axes[2]);this.stickRY=axis(g.axes[3])
      this.padAim=btn[6];this.padRun=btn[10];this.padBrake=btn[0]
      if(down(7))this.press()
      if(!btn[7]&&this.previousButtons[7])this.release()
      for(const [i,code] of [[0,'Space'],[15,'KeyX'],[1,'KeyC'],[2,'KeyE'],[3,'KeyB'],[4,'KeyQ'],[5,'KeyR'],[8,'KeyM'],[9,'Escape'],[12,'ZoomIn'],[13,'ZoomOut']])if(down(i))this.action(code)
    }else if(down(9)||down(1))this.action('Escape')
    this.previousButtons=btn
  }
}
