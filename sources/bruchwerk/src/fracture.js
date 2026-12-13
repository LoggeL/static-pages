// Convex solids use outward-wound face loops, in the unrotated parent frame.
// Caps remember that they reveal the aggregate instead of the facade finish.
import { V, X, Y, Z, clamp } from './math.js'
const EPS = 1e-6

export function boxFaces(size) {
  const h = size.clone().multiplyScalar(.5)
  const v = Array.from({length:8},(_,i)=>V(i&1?h.x:-h.x,i&2?h.y:-h.y,i&4?h.z:-h.z))
  return [[0,4,6,2],[5,1,3,7],[0,1,5,4],[6,7,3,2],[1,0,2,3],[4,5,7,6]].map(indices=>({points:indices.map(i=>v[i])}))
}

export function normal(points) {
  const a=points[0], b=points[1]
  return b.clone().sub(a).cross(points[2].clone().sub(a)).normalize()
}

function ordered(points,n) {
  const center=V()
  for (const p of points) center.add(p)
  center.divideScalar(points.length)
  const u = V().crossVectors(n,Math.abs(n.y)>.94?X:Y).normalize()
  const v = V().crossVectors(n,u)
  const angle = p => {
    const d=p.clone().sub(center)
    return Math.atan2(d.dot(v),d.dot(u))
  }
  return points.sort((a,b)=>angle(a)-angle(b))
}

// Keep the negative half-space dot(n,x) <= d. All source faces are immutable.
export function clip(faces,n,d) {
  const result=[], seam=[]
  const add = (a,b) => {
    if(!a.length || a[a.length-1].distanceToSquared(b)>EPS*EPS) a.push(b)
  }
  for(const face of faces) {
    const p = face.points
    const points=[]
    let a=p[p.length-1], da=a.dot(n)-d
    for(const b of p) {
      const db=b.dot(n)-d
      if((da<=0)!==(db<=0)) {
        const c=a.clone().lerp(b,da/(da-db))
        add(points,c)
        if(!seam.some(t=>t.distanceToSquared(c)<EPS*EPS)) seam.push(c)
      }
      if(db<=0) add(points,b)
      a=b
      da=db
    }
    if(points.length>2 && points[0].distanceToSquared(points[points.length-1])<EPS*EPS) points.pop()
    if(points.length>=3) result.push({...face,points})
  }
  if(seam.length>=3) result.push({points:ordered(seam,n),inside:true})
  return result
}

// Oriented tetrahedron integration keeps the centroid and volume exact even
// when a Voronoi seed lies near the edge of a tapered sector.
export function solid(faces) {
  const center=V(), min=V(Infinity,Infinity,Infinity), max=V(-Infinity,-Infinity,-Infinity)
  let volume=0
  for(const {points:p} of faces) {
    for(const point of p) { min.min(point); max.max(point) }
    const a=p[0]
    for(let i=2;i<p.length;i++){
      const b=p[i-1], c=p[i]
      const v=a.dot(V().crossVectors(b,c))/6
      volume+=v
      center.addScaledVector(a,v).addScaledVector(b,v).addScaledVector(c,v)
    }
  }
  if(volume<1e-6) return null
  center.divideScalar(volume*4)
  const out=faces.map(f=>({...f,points:f.points.map(v=>v.clone().sub(center))}))
  return {faces:out,center,size:max.clone().sub(min),min:min.sub(center),max:max.sub(center),volume}
}

export function ringSector(r0,r1,thickness,h,a,b) {
  const polar = (r,ang,y)=>V(r*Math.sin(ang),y,r*Math.cos(ang))
  const v=[]
  for(const layer of [0,1]) {
    const y = layer ? h/2 : -h/2
    const r = layer ? r1 : r0
    v.push(polar(r-thickness,a,y),polar(r-thickness,b,y),polar(r,b,y),polar(r,a,y))
  }
  return solid([[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]].map(ids=>({points:ids.map(i=>v[i])})))
}

export function cleave(faces,axis,point) {
  const d = axis.dot(point)
  return [solid(clip(faces,axis,d)),solid(clip(faces,axis.clone().negate(),-d))].filter(Boolean)
}

export function fracture(part, hit, count, random) {
  const parent = part.faces||boxFaces(part.size)
  const half=part.size.clone().multiplyScalar(.47)
  // Farthest-candidate sampling avoids clusters of needle-thin cells on long beams.
  const seeds=[hit.clone().clamp(half.clone().negate(),half).multiplyScalar(.84)]
  const verts = part.faces && [...new Set(parent.flatMap(f=>f.points))]
  for(let i=1;i<count;i++) {
    let best,score=-Infinity
    for(let j=0;j<7;j++) {
      let p
      if(verts){
        p=verts[Math.floor(random()*verts.length)].clone().multiplyScalar(.4+.56*random())
        p.lerp(verts[Math.floor(random()*verts.length)],random()*.4)
      } else {
        p=V(random()*2-1,random()*2-1,random()*2-1).multiply(half)
      }
      const m=Math.min(...seeds.map(s=>s.distanceToSquared(p)))
      const rank=m/(.4+p.distanceTo(seeds[0])*.65)
      if(rank>score){score=rank; best=p}
    }
    seeds.push(best)
  }
  const pieces=[]
  for(const a of seeds) {
    let faces=parent
    for(const b of seeds) {
      if(a===b) continue
      const delta=b.clone().sub(a).normalize()
      const d = a.clone().lerp(b,.5).dot(delta)
      faces=clip(faces,delta,d)
      if(faces.length<4) break
    }
    const piece=solid(faces)
    if(piece && piece.volume>part.volume*.001) pieces.push(piece)
  }
  return pieces
}

// The closest point on an oriented bounding box. The rest-frame bounds
// of tapered fragments are not necessarily symmetric around their centroid.
export function closestPoint(part,point) {
  const local=point.clone().sub(part.pos).applyQuaternion(part.rot.clone().invert())
  return local.clamp(part.min,part.max).applyQuaternion(part.rot).add(part.pos)
}

export function projectedRadius(part,axis) {
  const a=axis.clone().applyQuaternion(part.rot.clone().invert())
  return .5*(Math.abs(a.x)*part.size.x+Math.abs(a.y)*part.size.y+Math.abs(a.z)*part.size.z)
}
