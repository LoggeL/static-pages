import {V} from './math.js'

// Commit a tap on release so the start of an orbit never spends a move.
// Magnet grabs are the exception: a held pointer steers an already active field.
export class Controls{
  constructor(game){
    this.game=game;this.cam=game.camera
    this.canvas=game.canvas;this.pointers=new Map()
    const c=this.canvas
    for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','pointerleave','pointerenter','wheel','contextmenu']){
      c.addEventListener(name,e=>this[name](e),{passive:false})
    }
    window.addEventListener('keydown',e=>this.keydown(e))
    window.addEventListener('keyup',e=>this.cam.keys.delete(e.code))
    window.addEventListener('blur',()=>this.cancel())
    c.addEventListener('dragstart',e=>e.preventDefault())
    c.addEventListener('gesturestart',e=>e.preventDefault())
  }
  cancel(){
    this.cam.keys.clear();this.pointers.clear()
    this.game.line?.();this.canvas.classList.remove('orbit')
  }
  keydown(e){
    if(e.metaKey||e.ctrlKey||e.altKey||this.game.modal)return
    if(e.target.matches('select,textarea,input:not([type="range"])'))return
    if(e.target.matches('input[type="range"]')&&e.code.startsWith('Arrow'))return
    if(e.code==='Enter'&&e.target.matches('button'))return
    if(/^Arrow|^Key[WSADEQ]$|^Equal$|^Minus$|^Numpad(Add|Subtract)$|^ShiftLeft$/.test(e.code)){
      this.cam.keys.add(e.code)
      if(!e.shiftKey)e.preventDefault()
      return
    }
    if(!e.repeat&&this.game.key?.(e))e.preventDefault()
    if(e.code==='Space')e.preventDefault()
  }
  contextmenu(e){e.preventDefault()}
  wheel(e){
    e.preventDefault()
    const scale=e.deltaMode===1?22:e.deltaMode===2?innerHeight:1
    const cam=this.cam
    const old=cam.zoomTarget
    cam.wheel(e.deltaY*scale*(e.ctrlKey?3.5:1))
    if(cam.site.city&&cam.zoomTarget<old){
      const h=cam.hit(this.game.sim.k,e.clientX,e.clientY)
      if(h){
        cam.goal.lerp(h.point,Math.min(.6,1-cam.zoomTarget/old))
        cam.confine()
      }
    }
  }
  pointerleave(e){if(!this.pointers.size)this.game.aim?.(null,null,e.pointerType)}
  pointerenter(e){this.game.aim?.(e.clientX,e.clientY,e.pointerType)}
  pinch(){
    const [a,b]=this.pointers.values()
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,distance:Math.max(3,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  pointerdown(e){
    if(e.button>2||this.game.modal)return
    e.preventDefault()
    const x=e.clientX,y=e.clientY,g=this.game
    this.canvas.focus({preventScroll:true})
    this.canvas.setPointerCapture(e.pointerId)
    const pan=e.button===1||e.shiftKey
    const orbit=e.button===2||g.replay?.active
    const tool=g.tool
    const mode=pan?'pan':orbit?'turn':tool===4?'cut':tool===3?'magnet':'tap'
    const hit=pan||orbit?null:this.cam.hit(g.sim.k,x,y,tool)
    const depth=hit?Math.max(.5,-hit.dir.dot(this.cam.frame.back)*hit.distance):0
    const p={x,y,sx:x,sy:y,mode,hit,depth,drag:false,tool,right:this.cam.frame.right.clone()}
    this.pointers.set(e.pointerId,p)
    if(this.pointers.size>=2){
      for(const a of this.pointers.values())a.mode='pinch'
      g.line?.()
      this.start=this.pinch()
    }
    g.aim?.(x,y,e.pointerType,true)
  }
  pointermove(e){
    const p=this.pointers.get(e.pointerId)
    const x=e.clientX,y=e.clientY,cam=this.cam,g=this.game
    if(!p){g.aim?.(x,y,e.pointerType);return}
    const dx=x-p.x,dy=y-p.y
    p.x=x;p.y=y
    if(p.mode==='pinch'){
      if(this.pointers.size===2){
        const {x,y,distance}=this.pinch()
        cam.wheel(Math.log(this.start.distance/distance)/.00105)
        if((p.tool===3||p.tool===4)&&!g.replay.active)cam.orbit(x-this.start.x,y-this.start.y)
        else cam.pan(x-this.start.x,y-this.start.y)
        this.start={x,y,distance}
      }
      return
    }
    if(!p.drag&&Math.hypot(x-p.sx,y-p.sy)<(e.pointerType==='touch'?8:4))return
    p.drag=true
    if(p.mode==='cut'||p.mode==='magnet'){
      if(p.hit){
        const end=cam.plane(x,y,p.depth)
        if(p.mode==='magnet'&&!g.planning){
          if(!p.sent){p.sent=true;p.fired=g.action(p.tool,p.hit,{right:p.right})}
          if(p.fired)g.sim.drag(end)
        }
        g.line?.(p.sx,p.sy,x,y)
        g.aim?.(x,y,e.pointerType,true)
      }
    }else{
      this.canvas.classList.add('orbit')
      g.aim?.(null,null,e.pointerType)
      if(p.mode==='pan')cam.pan(dx,dy)
      else cam.orbit(dx,dy)
    }
  }
  pointerup(e){
    const p=this.pointers.get(e.pointerId)
    if(!p)return
    const g=this.game,cam=this.cam
    this.pointercancel(e)
    g.aim?.(e.clientX,e.clientY,e.pointerType)
    if(p.mode==='turn'&&!p.drag&&cam.site.city){
      const h=cam.hit(g.sim.k,p.sx,p.sy)
      if(h)cam.focus(h.point,Math.min(56,Math.max(18,cam.site.distance*cam.zoomTarget*.65)),.38)
      return
    }
    if(p.mode==='turn'||p.mode==='pinch'||p.mode==='pan'||p.mode==='tap'&&p.drag||p.sent)return
    const end=p.drag&&p.hit?cam.plane(e.clientX,e.clientY,p.depth):null
    g.action(p.tool,p.hit,{right:p.right,end})
  }
  pointercancel(e){
    this.pointers.delete(e.pointerId)
    if(!this.pointers.size){
      this.canvas.classList.remove('orbit')
      this.game.line?.()
    }
  }
  lostpointercapture(e){if(this.pointers.has(e.pointerId))this.pointercancel(e)}
}
