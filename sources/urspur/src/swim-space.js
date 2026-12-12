// Extents of the animated models at swimming eye level, measured from the
// pivot, in model metres. Include the forward stretch during the lunge,
// the lateral swing of the fluke and the raised paddles during a roll.
const shapes={
  plesio:{nose:4.41,stern:3.24,radius:1.95},
  mosa:{nose:4.90,stern:7.07,radius:2.15}
}
const margin=.21

export const snoutRange=a=>shapes[a.kind].nose*a.size+margin
export const turnRadius=(kind,size)=>Math.max(shapes[kind].nose,shapes[kind].stern)*size

// Signed clearance for both sides of the collision: the moving player and
// a turning, coasting animal. A negative result means their volumes overlap.
export function hullGap(a,x,z,yaw=a.yaw){
  const {nose,stern,radius}=shapes[a.kind],s=a.size
  const dx=x-a.x,dz=z-a.z,u=Math.sin(yaw),v=Math.cos(yaw)
  const along=dx*u+dz*v,side=dx*v-dz*u
  const centre=Math.max((radius-stern)*s,Math.min(along,(nose-radius)*s))
  return Math.hypot(side,along-centre)-radius*s-margin
}
