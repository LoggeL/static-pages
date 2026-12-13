// Count consecutive full-speed renders only. Background tabs, loading and
// the low-frequency idle camera must not lower an otherwise stable quality.
// Slow physics alone cannot be repaired by throwing away image detail.
export class FrameBudget{
  constructor(mobile){
    this.base=mobile?1:2
    this.step=0
    this.reset()
  }
  reset(){
    this.drawn=false
    this.frames=0
    this.time=0
    this.recovery=0
    this.wait=0
  }
  get scale(){return [1,.86,.72,.72,.66][this.step]}
  get quality(){return this.step<3?this.base:this.step===3?this.base-1:0}
  sample(rendered,ms,physics=0){
    const previous=this.drawn
    this.drawn=rendered
    if(!rendered||!previous||ms<3||ms>130){
      this.frames=this.time=this.recovery=0
      return false
    }
    if(this.wait>0){this.wait-=ms;return false}
    this.frames++
    this.time+=Math.min(83,Math.max(3,ms-Math.max(0,physics-10)))
    if(this.time<1320||this.frames<22)return false
    const avg=this.time/this.frames
    this.time=this.frames=0
    const old=this.step
    if(avg>36.9){
      this.step=Math.min(4,old+1)
      this.recovery=0
    }else if(avg<21.8&&old){
      if(++this.recovery>=3){this.step--;this.recovery=0}
    }else this.recovery=0
    if(old===this.step)return false
    this.wait=this.step>old?540:2370
    return true
  }
}
