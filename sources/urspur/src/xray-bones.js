// The spectral cast shares each original dinosaur's joint indices and bind pose.
// No fixed screen masks: the same plate, foot or jaw bends with the live model.
import * as T from 'three'
import {Sculpt,spline} from './sculpt.js'
import {rand,clamp,smooth,mix,v3,PI,TAU} from './math.js'
const sides=[-1,1]
const {sin,cos,hypot,min,max,abs,round}=Math
const tag=s=>s<0?'L':'R'
const cache=new WeakMap()
const bone=0,cartilage=1,crystal=2,petal=3,vein=4,teeth=5,plate=6,ventricle=7,rib=8,nerve=9
const cast=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k))
const offset=([x,y,z],a,b,c)=>[x+a,y+b,z+c]

// Single indexed geometry for the entire internal cast. The three float color
// channels carry material family, variation, and a stable, per-piece random ID.
function context(d){
  const m=new Sculpt(),rng=rand(8301)
  const {kind:id,spec:S}=d, skeleton=d.mesh.skeleton
  const indices={},points={}
  skeleton.bones.forEach((b,j)=>{
    indices[b.name]=j
    points[b.name]=v3().setFromMatrixPosition(skeleton.boneInverses[j].clone().invert()).toArray()
  })
  const R=Math.max(...S.body.map(p=>p[3])), h=S.hind[0], f=S.front?.[0]??S.neck
  const paint=(type,v=.9)=>new T.Color(type,v*(.89+.152*rng()),rng())
  function section(z){
    const path=S.body
    const j=clamp(path.findLastIndex(p=>p[0]<z),0,path.length-2)
    const a=path[j],b=path[j+1]
    return spline(path,j+clamp((z-a[0])/(b[0]-a[0])))
  }
  // Keep the curved spine in the same weight intervals as the visible skin.
  // Some species add a breathing joint or several extra neck and tail joints.
  const tail=points.tail[2],tip=points.tip[2],end=points.end[2],neck=points.neck[2],head=points.head[2]
  const caudal=[['end',end-.51*(tip-end)],['tip',.5*(tip+end)],['tail',.5*(tail+tip)],['torso',.6*tail]]
  if(points.stegoWhip){caudal.unshift(['stegoWhip',-4.636]);caudal[1][1]=-4.148}
  if(points.fin){caudal.unshift(['fin',-7.632]);caudal[1][1]=-5.852}
  let upper=[['torso',neck*.59],['neck',.5*(neck+head)],['head',head+.243]]
  if(points.hyCervix)upper=[['torso',.716],['neck',1.216],['hyCervix',1.55],['head',1.924]]
  if(points.cervical)upper=[['torso',.695],['neck',1.46],['cervical',2.103],['head',2.52]]
  if(points.cervical5){
    const map=zones=>zones.map(([name,t])=>[name,spline(S.body,t)[0]])
    caudal.splice(0,caudal.length,...map([['tailWhip',1.27],['end',2.5],['tip',4],['tail',6.23],['torso',8.923]]))
    upper=map([['torso',10.39],['neck',13],['cervical1',15],['cervical2',17],['cervical3',19],
      ['cervical4',21],['cervical5',22.625],['head',24.12]])
  }
  function bind(x,y,z){
    // Project raised neck samples onto the centreline. Using Z alone would
    // stretch a vertebra as the animal turns the vertical part of its neck.
    if(id==='brachio'&&z>2.9&&y>5.4){
      let nearest=Infinity,best=z
      for(let j=12;j<S.body.length-1;j++){
        const [a,b]=S.body[j],dz=S.body[j+1][0]-a,dy=S.body[j+1][1]-b
        const k=clamp(((z-a)*dz+(y-b)*dy)/(dz*dz+dy*dy))
        const dist=(z-a-dz*k)**2+(y-b-dy*k)**2
        if(dist<nearest){nearest=dist;best=a+dz*k}
      }
      z=best
    }
    const chain=z<0?caudal:upper
    for(let i=1;i<chain.length;i++){
      const [a,start]=chain[i-1],[b,finish]=chain[i]
      if(z>=finish)continue
      if(z<=start)return indices[a]
      const k=smooth(start,finish,z)
      return [indices[a],indices[b],id==='brachio'?mix((z-start)/(finish-start),k,.45):k]
    }
    return indices[chain.at(-1)[0]]
  }
  function line(path,j=bind,t=bone,v=1,n=9,steps=2,basis='curve'){
    const coat=paint(t,v),row=m.p.length/3
    m.loft(path,coat,j,n,steps,basis)
    // Close exposed round ends without hard, open cross sections.
    for(const end of [0,1]){
      const [x,y,z,r]=end?path.at(-1):path[0]
      if(r<.012*R)continue
      const next=end?path.at(-2):path[1]
      const k=r*.147/(hypot(x-next[0],y-next[1],z-next[2])||1)
      const idx=m.p.length/3,base=end?row+(path.length-1)*steps*n:row
      m.point(x+(x-next[0])*k,y+(y-next[1])*k,z+(z-next[2])*k,coat,j)
      for(let i=0;i<n;i++){
        const a=base+i,b=base+(i+1)%n
        if(end)m.indices.push(a,b,idx)
        else m.indices.push(b,a,idx)
      }
    }
  }
  function oval(p,x,y,z,j=bind,t=bone,v=1,n=10,s=6,tilt=0){
    m.oval(...p,x,y,z,paint(t,v),j,n,s,tilt)
  }
  function shaft(a,b,r,j=bind,t=bone,v=.97,bend=[0,0,0],n=8){
    const mid=offset(cast(a,b,.44),...bend)
    line([[...cast(a,b,.018),r*.18],[...cast(a,b,.076),r*1.49],
      [...cast(a,b,.187),r*1.13],[...mid,r*.796],
      [...cast(a,b,.792),r*1.02],[...cast(a,b,.925),r*1.426],
      [...cast(a,b,.981),r*.22]],j,t,v,n,1)
  }
  function nub(a,b,r,j=bind,t=bone,v=1,bend=[0,0,0],n=7){
    m.thorn(a,b,r,paint(t,v),j,bend,n)
  }
  return {d,id,S,m,J:indices,P:points,R,h,f,bind,section,paint,line,shaft,oval,nub}
}

function axial({S,P,J,id,R,h,f,bind,section,line,oval,nub,shaft}){
  const z0=S.body[0][0]+R*.076,z1=P.head[2],path=[]
  // Equal arc length, including the vertical part of the neck.
  let distance=0
  for(let i=0;i<=300;i++){
    const z=mix(z0,z1,i/300)
    const [,y,w,r]=section(z)
    const incline=(section(z+.024)[1]-section(z-.024)[1])/.048
    const t=Math.atan(incline)
    const trunk=smooth(h-R*1.54,h+.23*R,z)*smooth(f+R*1.56,f-.122*R,z)
    const k=(.036+.58*trunk)*r
    const p=[0,y+cos(t)*k,z-sin(t)*k]
    if(i)distance+=hypot(p[1]-path.at(-1).p[1],p[2]-path.at(-1).p[2])
    path.push({p,s:distance,w,r,trunk})
  }
  const count=clamp(round(distance/(R*.171)),39,79)
  const samples=[]
  for(let i=0;i<=count;i++)samples.push(path.find(e=>e.s>=distance*i/count-.00001)||path.at(-1))
  const fluid=[]
  for(let n=0;n<count;n++){
    const {p,w,r,trunk}=samples[n],q=samples[n+1].p
    const app=cast(p,q,.5),u=.001+min(R*.089,w*.351,r*.355)
    const [x,y,z]=app
    const ang=Math.atan2(q[1]-p[1],q[2]-p[2])
    const local=(off,up,along)=>[x+off,y+up*cos(ang)+along*sin(ang),z+along*cos(ang)-up*sin(ang)]
    const v=.93+.107*cos(.9*n)
    line([[...cast(p,q,.019),u*.44],[...cast(p,q,.14),u*1.07],[...app,u*.71],[...cast(p,q,.85),u*1.044],[...cast(p,q,.977),u*.49]],bind,bone,v,9,1)
    oval(p,u*.76,u*.725,u*.39,bind,cartilage,.85,7,5)
    fluid.push([...local(0,.804*u,0),u*.38])
    const ext=1.54+1.6*trunk
    line([[...local(0,.13*u,0),u*.641,u*.71],[...local(0,1.28*u,-.297*u),u*.46,u*.416],
      [...local(0,(ext-.28)*u,-.716*u),u*.306,u*.486],[...local(0,ext*u,-.847*u),u*.09,u*.18]],bind,bone,v*.92,7,1)
    for(const s of sides){
      const ext=1.41+1.13*trunk
      nub(local(0,.53*u,0),local(s*u*ext,.56*u,-.84*u),u*.46,bind,bone,v*.86,[s*u*.15,.3*u,0],6)
    }
    if(z<h-R*.38){
      const tail=id==='spino'?min(u*3.07,r*.788):min(r*.613,u*1.502)
      nub(local(0,-.52*u,0),local(0,-tail,-.72*u),u*.346,bind,cartilage,.81)
    }
  }
  line(fluid,bind,nerve,1,7,1)
  // A pair of deep, curved arcs per rib with a thinner cartilaginous tip.
  const total=id==='brachio'?15:id==='raptor'||id==='hypsi'?10:12
  const stern=[]
  for(let i=0;i<total;i++){
    const t=i/(total-1)
    const z=mix(h+.09*R,f+.144*R,t)
    const [,center,w,H]=section(z)
    const drag=(1-t)*.302*R+.146*R
    const r=R*(.025+.016*sin(t*PI)**.54)
    const length=.72+.27*sin(t*PI)**.361
    const floor=center-H*length*.731
    stern.push([0,floor,z-drag*.72,r*.78,r*.67])
    for(const s of sides){
      const pt=(a,b,c,u)=>[w*s*a,center+H*b,z-drag*c,r*u]
      line([pt(.054,.642,0,.931),pt(.239,.684,.08,1.073),pt(.523,.535,.264,1.092),
        pt(.736,.302,.52,1.085),pt(.805,.009,.813,.998),pt(.773,-.256*length,1,.844),
        pt(.647,-.531*length,1.07,.696),pt(.442,-.687*length,1.03,.423),
        pt(.416,-.692*length,1,.085)],bind,rib,1,9,2)
      if(t>.166)line([pt(.468,-.667*length,1.037,.492),pt(.214,-.706*length,.944,.52),pt(.01,-.728*length,.723,.347)],bind,cartilage,.84,7,2)
      const joint=[w*s*.179,center+H*.636,z-.04*drag]
      oval(joint,r*1.55,r*1.28,r*1.1,bind,bone,.86,7,5)
    }
  }
  line(stern.slice(2),bind,bone,.912,7)
  const pelvis=P.blhip,shoulder=P.flhip||P.armL
  for(const s of sides){
    const x=abs(pelvis[0])*.78,y=pelvis[1],z=pelvis[2]
    const pt=(a,b,c,w,h)=>[s*x*a,y+R*b,z+R*c,R*w,R*h]
    line([pt(.714,.133,-.846,.034,.06),pt(.854,.261,-.566,.076,.133),pt(.94,.27,-.203,.107,.194),
      pt(1,.206,.089,.126,.214),pt(.973,.283,.461,.065,.132),pt(.631,.193,.679,.033,.024)],J.torso,plate,.842,13,2,'z')
    const ball=pt(.967,0,0).slice(0,3)
    const hip=pt(.17,-.631,-.594).slice(0,3)
    shaft(ball,hip,R*.06,J.torso,bone,.939,[0,.1*R,-.059*R])
    shaft(pt(.99,.16,.12).slice(0,3),pt(.217,-.535,id==='tri'?.37:.041).slice(0,3),.055*R,J.torso)
    shaft(pt(.546,.143,0).slice(0,3),pt(.078,.539,.19).slice(0,3),R*.061,J.torso)
    const [sx,sy,sz]=shoulder||[.61*R,section(f)[1],f]
    const ss=(a,b,c,r,u)=>[s*abs(sx)*a,sy+R*b,sz+R*c,R*r,R*u]
    line([ss(.81,.496,-.863,.009,.028),ss(.971,.496,-.659,.035,.086),ss(1.002,.416,-.33,.034,.061),
      ss(.978,.159,-.016,.074,.096),ss(.809,-.019,.13,.076,.089),ss(.501,-.241,.218,.048,.077),ss(.163,-.32,.196,.03,.044)],J.torso,bone,.952,10,2)
  }
}


// Separate upper arch and mandible, both parented to the actual face rig.
// Each cranial profile specifies orbit, nasal bridge, upper bill and chin.
const profiles={
  tri:    [[.48,2.44,2.833,.183],[.221,2.233,3.54],[.106,1.87,4.087],1.661],
  stego:  [[.17,1.305,3.173,.073],[.114,1.194,3.52],[.087,1.08,3.708],.995],
  para:   [[.208,3.448,2.64,.097],[.125,3.254,3.153],[.111,3.038,3.47],3.012],
  spino:  [[.289,3.438,3.895,.12],[.159,3.433,4.624],[.142,3.272,5.714],3.105],
  rex:    [[.396,4.016,3.65,.204],[.403,3.993,4.36],[.243,3.62,4.951],3.242],
  brachio:[[.283,11.50,6.695,.104],[.187,11.537,7.154],[.146,11.221,7.628],11.046],
  raptor: [[.181,2.536,2.194,.091],[.125,2.454,2.536],[.077,2.289,2.901],2.181],
  hypsi:  [[.169,2.823,2.066,.084],[.128,2.73,2.354],[.084,2.612,2.593],2.577]
}
function skull({id,P,J,line,nub,oval,S,shaft}){
  const [[x,y,z,orb],[u,ny,nz],[w,ty,tz],chin]=profiles[id]||profiles.hypsi
  const [,hy,hz]=P.head, [,my,mz]=P.jaw
  const A=J.head,B=J.jaw,bite=!!S.temper&&S.temper>=1
  const thick=x*.24
  oval([0,hy+.18*x,hz+.15*x],x*.762,x*.92,x*1.058,A,plate,.91,18,10,.39*x)
  oval([0,hy+.59*x,hz+.277*x],x*.39,x*.33,x*.66,A,crystal,.7,14,9)
  for(const s of sides){
    const U=(X,Y,Z,F,H=F)=>[s*X,Y,Z,thick*F,thick*H]
    const bony=(path,j=A,v=1)=>line(path,j,bone,v,11,2)
    const ring=[]
    for(let i=0;i<=18;i++){
      const a=i/18*TAU
      ring.push(U(x*(.951+.057*sin(2*a)),y+sin(a)*orb*.94,z+cos(a)*orb*1.11,1+.333*sin(a)))
    }
    bony(ring)
    // Flat temporal plates and the thin ridge inside the orbit contrast with
    // the much thicker horns, tooth beds, and cheek bones.
    oval([s*x*.596,y-orb*.063,z-orb*1.632],.337*x,.712*x,.836*x,A,plate,.788,16,10,.134*x)
    oval([s*x*.703,y-orb*.014,z],orb*.277,orb*.768,orb*.914,A,ventricle,.886,14,9)
    const inner=[]
    for(let i=0;i<=22;i++){
      const a=i/22*TAU
      inner.push(U(x*.906,y+orb*.624*sin(a),z+.791*orb*cos(a),.186,.232))
    }
    line(inner,A,cartilage,.872,7,1)
    // Struts enclose the orbit, cheek and paired nares without a solid box.
    bony([U(.18*x,hy,hz-x*.42,.63),U(.76*x,y+.079*x,hz+.46*x,1.611),U(.87*x,y+orb*.915,z,1.481),
      U(.84*x,y+orb*.66,z+orb*.904,1.09),U(.81*u,ny,nz,.95),
      U(.943*w,mix(ny,ty,.465),mix(nz,tz,.592),1.01),U(.762*w,ty,tz,.78)])
    bony([U(x*.55,my,mz,.59),U(x*.912,my+thick,mz+.44*x,1.55,2.03),U(x*.92,y-orb*1.21,z,1.08),
      U(x*.703,mix(ny,ty,.646),nz-.621*x,.76),U(u*.743,mix(ny,ty,.856),nz,.74)])
    const arch=t=>U(mix(x*.788,w,t)*(.984+.117*sin(PI*t)),mix(my+thick*.642,ty,t)+thick*.289*sin(PI*t),
      mix(mz+.358*x,tz,t),.91+.226*sin(PI*t),.78+.285*sin(PI*t))
    bony([arch(0),arch(.21),arch(.51),arch(.83),arch(1)])
    const jaw=t=>U(mix(x*.816,w*.861,t),mix(my-.272*x,chin,t)-.187*x*sin(PI*t),
      mix(mz,tz-.043*x,t),.787+.26*cos(PI*t),1.25+.34*cos(t*PI))
    bony([jaw(0),jaw(.17),jaw(.41),jaw(.69),jaw(.9),jaw(1)],B)
    const plateAt=(fn,t,height,width,dy=0)=>{
      const [X,Y,Z]=fn(t)
      return [X*.978,Y+thick*dy,Z,thick*width,thick*height]
    }
    // A broad shelf narrows to the bill or the long muzzle. The upper and
    // lower ridges articulate independently when a running predator roars.
    line([plateAt(arch,.05,.721,.43,.512),plateAt(arch,.29,1.323,.877,.711),
      plateAt(arch,.531,.93,.755,.63),plateAt(arch,.683,1.126,.878,.573),
      plateAt(arch,.766,1.647,.968,.812),plateAt(arch,.898,1.13,.728,.456),
      plateAt(arch,.973,.927,.61,.201)],A,bone,.932,12,2,'z')
    line([plateAt(jaw,.012,.957,.591,.36),plateAt(jaw,.11,1.799,.917,.513),
      plateAt(jaw,.227,1.421,.789,.311),plateAt(jaw,.425,1.047,.521,.169),
      plateAt(jaw,.827,1.173,.64,.04),plateAt(jaw,.997,.671,.47,.03)],B,plate,1.157,12,2,'z')
    oval([s*x*.719,my-.169*x,mz+.32*x],thick*1.451,thick*1.972,thick*1.533,B,bone,.863,13,7,.6*thick)
    const lip=[]
    for(let i=0;i<=10;i++){
      const [X,Y,Z]=jaw(.127+.738*i/10)
      lip.push([X+thick*s*(.761+.166*cos(.291*i)),Y+.344*thick,Z,thick*(.156+.049*sin(.322*i))])
    }
    line(lip,B,cartilage,.643,7,2)
    bony([U(x*.373,my+.29*x,mz-.66*x,.605),U(x*.716,my+.141*x,mz,1.04),jaw(.154)],B)
    bony([U(u*.9,ny,nz,.941),arch(.694),arch(.75)],A,.888)
    bony([U(x*.46,y+.58*orb,z-.913*orb,1.21),U(-.46*x,y+.58*orb,z-.913*orb,1.21)])
    bony([arch(.97),U(0,ty-.017*x,tz+.121*x,.888),U(-w,ty,tz,1.07)])
    bony([jaw(.94),U(0,chin,tz-.021*x,.716),U(-w*.8,chin,tz-.071*x,.888)],B)
    if(!bite){
      oval([s*w*.611,ty,tz-.096*x],w*.65,thick*.982,thick*1.202,A,bone,1.086,13,7,-.673*thick)
    }
    if(bite){
      const total=id==='spino'?19:id==='rex'?15:11
      for(let j=0;j<total;j++){
        const t=.235+.724*j/total
        const reach=x*(.32+.259*sin(PI*t)**2+.108*cos(t*34))
        const size=min(x*.117,(tz-mz)/total*.372)
        const a=arch(t).slice(0,3),b=jaw(t+.388/total).slice(0,3)
        nub(a,offset(a,0,-reach,-size*.573),size,A,teeth,1.33,[0,0,size*.316],7)
        nub(b,offset(b,0,reach*.867,-size*.51),size*.866,B,teeth,1.19,[0,0,size*.222],7)
      }
    }else{
      for(let j=0;j<9;j++){
        const t=.25+.426*j/9
        const a=arch(t).slice(0,3),b=jaw(t+.018).slice(0,3)
        oval(offset(a,0,-.132*x,0),thick*.532,thick*.71,thick*.466,A,teeth,.959,7,5)
        oval(offset(b,0,.17*x,0),thick*.398,thick*.641,thick*.449,B,teeth,.959,7,5)
      }
    }
    if(id==='tri'){
      bony([U(.327,2.442,2.44,1.12),U(.461,2.717,2.666,1.47),U(.53,2.995,3.063,.972),U(.553,3.146,3.528,.502),U(.518,3.267,4.029,.125)])
      const fan=[]
      for(let i=0;i<9;i++){
        const a=i/8*1.39
        const at=[s*1.046*cos(a),2.521+1.018*sin(a),1.785-.344*sin(a)]
        fan.push([...at,.064])
        shaft([s*.368,2.421,2.183],at,.037,A,plate,.792)
      }
      line(fan,A,plate,.89,9)
    }
  }
  if(id==='tri'){
    line([[0,2.179,3.56,.14],[0,2.39,3.615,.096],[0,2.706,3.747,.019]],A,bone,.986,11)
    line([[0,2.416,2.192,.134],[0,2.888,1.867,.091],[0,3.488,1.526,.101]],A,bone,.98,9)
  }
  if(id==='para'){
    line([[0,3.455,2.619,.113],[0,3.684,2.398,.138],[0,3.898,1.986,.114],[0,4.027,1.506,.081],[0,4.051,1.127,.021]],A,plate,1.043,12,4)
  }
}

function appendages({id,P,J,S,d,R,line,nub,oval,shaft}){
  for(const l of d.limbs){
    const {prefix:key,side:s,long}=l
    const radius=l.r
    const A=J[key+'hip'],B=J[key+'knee'],C=J[key+'ankle'],D=J[key+'toes']
    const hip=P[key+'hip'],knee=P[key+'knee'],ankle=P[key+'ankle'],foot=P[key+'toes']
    const dot=(p,s,j,v=.98)=>oval(p,s,s*.924,s*1.029,j,bone,v,12,7)
    const w=radius*.267
    dot(hip,w*1.67,A)
    shaft(hip,knee,w*.91,A,bone,1.037,[s*w*.169,0,-.414*w],14)
    dot(knee,w*1.339,B)
    dot(offset(cast(hip,knee,.913),0,0,w*.582),w*.916,A)
    shaft(knee,ankle,w*.734,B,bone,.968,[0,0,.371*w],12)
    shaft(offset(knee,s*w*.86,0,0),offset(ankle,s*w*.613,0,0),w*.354,B,cartilage,.92,[s*w*.24,0,-w*.273])
    dot(ankle,w*.98,C)
    shaft(ankle,foot,w*.69,C,bone,1,[0,0,-w*.204],10)
    dot(foot,.91*w,D)
    const count=id==='brachio'||id==='tri'?5:3
    for(let i=0;i<count;i++){
      const t=2*i/(count-1)-1
      const length=(long?1.736:.997)*radius*(1-.18*abs(t))
      const sign=key[1]==='l'?-1:1
      const x=t*(count===3?.492:.638)*radius
      const pt=k=>offset(foot,x*k,-k*.493*foot[1],length*k)
      const finger=J[key+'digit'+i]??D
      shaft(pt(.064),pt(.537),.083*radius,D)
      shaft(pt(.537),pt(.914),.075*radius,finger)
      nub(pt(.89),offset(pt(1),x*.101,-.071*radius,.211*radius),radius*.105,finger,teeth,1.236)
      if(id==='raptor'&&t*sign<0){
        const A=J['sickle'+tag(s)]??D
        nub(pt(.44),offset(pt(.7),.059*s,.243,.012),.054,A,teeth,1.2,[0,.041,-.027])
      }
    }
    const tend=(a,b,j)=>line([[...offset(a,s*w*.96,0,0),w*.071],[...offset(cast(a,b,.55),s*w*.79,0,w*.4),w*.066],[...offset(b,s*w*.82,0,0),w*.041]],j,vein,.841,5)
    tend(hip,knee,A);tend(knee,ankle,B)
  }
  if(!S.front)for(const s of sides){
    const end=tag(s)
    const shoulder=P['arm'+end]
    if(!shoulder)continue
    const a=J['arm'+end],b=J['elbow'+end]??a,c=J['wrist'+end]??b
    const e=P['elbow'+end]||offset(shoulder,.14*s,-.446,-.146)
    const w=P['wrist'+end]||offset(e,.041*s,-.09,.371)
    const tips=P['hand'+end]||P['fingers'+end]||offset(w,.021*s,-R*.101,R*.04)
    const u=id==='spino'?.073:id==='rex'?.05:.036
    oval(shoulder,u*1.72,u*1.57,u*1.39,a)
    shaft(shoulder,e,u,a)
    shaft(e,w,u*.643,b)
    shaft(offset(e,u*.76*s,0,0),offset(w,u*.608*s,0,0),u*.386,b,cartilage)
    shaft(w,tips,u*.719,c)
    const digits=id==='rex'?2:3
    for(let j=0;j<digits;j++){
      const t=j-(digits-1)*.5
      const joint=J['hand'+end]??J['fingers'+end]??c
      const start=offset(tips,t*u*.663,-.103*u,0)
      const reach=id==='spino'?.387:id==='raptor'?.26:.17
      const point=offset(tips,t*u*1.541,-reach*(1-.196*abs(t)),reach*.301)
      shaft(start,point,u*.33,joint)
      nub(point,offset(point,-.008*s,-.462*reach,-.292*reach),.37*u,joint,teeth,1.132,[0,0,.44*u])
    }
  }
}


function fins({id,line,shaft,nub,oval,bind,section}){
  if(id==='spino'){
    // Stiff rays trace the scalloped outline of the eight-metre sail.
    const edge=[[-3.59,2.52],[-2.85,3.239],[-1.95,4.387],[-1.31,4.898],[-.544,4.849],[.63,5.25],[1.318,4.907],[1.807,4.092],[2.329,3.026]]
    for(let i=0;i<24;i++){
      const [z,y]=spline(edge,(edge.length-1)*i/23)
      const [,Y,w,h]=section(z)
      const dx=mix(-.178,.106,smooth(-3.23,1.219,z))
      line([[0,Y+h*.393,z,.061,.092],[0,Y+h*.77,z,.052,.064],
        [0,mix(Y+h*.77,y,.54),z+.34*dx,.032,.049],[0,y,z+dx,.015,.025]],bind,plate,.91,9,2)
    }
  }
  if(id==='stego'){
    const zed=[2.63,2.43,2.196,1.924,1.618,1.29,.941,.559,.146,-.319,-.833,-1.331,-1.792,-2.232,-2.631,-2.985,-3.312,-3.598,-3.863]
    const hgt=[.133,.181,.248,.306,.373,.49,.638,.849,1.053,1.166,1.26,1.161,.944,.766,.601,.447,.368,.304,.216]
    for(const [i,z] of zed.entries()){
      const [,y,w,r]=section(z),s=i%2?1:-1,h=hgt[i]*.894
      const a=s*w*.164,drift=mix(-.518,.155,smooth(-3.5,2.13,z))
      const weight=bind(0,y,z)
      const point=(k,off)=>[a+s*.106*k*h,y+r*.958+k*h,z+h*k*drift+off*h]
      for(const delta of [-.199,0,.199]){
        const end=delta===0?.97:.66
        line([[...point(-.181,0),.023],[...point(.149,delta*.51),.031],[...point(.423,delta),.03],[...point(end,delta*.501),.009]],weight,plate,.81,7,2)
      }
    }
    for(const s of sides)for(const k of [0,1]){
      const z=k?-5.209:-4.593
      const [,y,w,r]=section(z)
      const a=[s*.597*w,y+r*.176,z]
      nub(a,offset(a,(k?.852:.99)*s,k?.362:.498,k?-.46:-.354),k?.069:.082,bind(...a),teeth,1.16,[0,-.021,-.045])
    }
  }
}

// A stylised luminous core and paired breathing lobes. Their colors pulse
// independently of the skeleton and a separate network carries a light wave.
function organs({S,R,id,P,J,f,h,bind,m,line,oval,paint,section}){
  const u=(f-h),mid=mix(h,f,.537),[,y,w,H]=section(mid)
  const pos=(x,dy,dz)=>[x*w,y+dy*H,mid+dz*u]
  const wire=(points,v=1,kind=vein)=>line(points.map(([x,dy,z,r])=>[...pos(x,dy,z),r*R]),bind,kind,v,6,2)
  const shape=(center,rx,ry,rz,t,turn,v,skew=0)=>{
    const [x0,y0,z0]=center
    const path=[]
    for(let i=0;i<=16;i++){
      const a=(i/16-.5)*PI,s=sin(a),c=cos(a)
      path.push([x0+skew*R*s*c,y0+turn*R*s,z0+rz*u*s,rx*w*c*(1+.128*s),ry*H*c*(1-.224*s)])
    }
    m.loft(path,paint(t,v),bind,22,1,'z',(p,a,b,d)=>{
      const ripple=R*(.013*sin(23*d+3*b)+.007*sin(8*d-2*a))
      p.x+=a*ripple;p.y+=b*ripple
    })
  }
  for(const s of sides){
    shape(pos(.246*s,.242,.014),.286,.234,.368,petal,.029,.84,-.13*s)
    shape(pos(.339*s,.104,.036),.224,.156,.238,petal,-.024,.62,-.09*s)
    shape(pos(.149*s,-.072,.232),.211,.205,.135,crystal,.052,1.14,-.141*s)
    shape(pos(.219*s,-.232,-.091),.258,.213,.283,ventricle,-.043,.835,.113*s)
    const z0=.049
    const channelZ=mid+.46*u
    const [,baseY,baseW,baseH]=section(channelZ)
    wire([[s*.152*baseW/w,(baseY+.177*baseH-y)/H,.46,.017],[.199*s,.26,.417,.023],[.263*s,.324,.336,.024],[.467*s,.311,.172,.022],[.554*s,.252,z0,.012],[.516*s,.217,-.113,.008],[.347*s,.121,-.279,.002]],.898)
    for(let i=0;i<6;i++){
      const k=i/5, z=.211-.321*k,side=sin(k*PI)
      wire([[s*(.426+.092*side),.25,z,.011],[s*(.461+.073*side),.376,z-.048,.007],
        [s*(.292+.117*side),.419,z-.051,.005],[s*.17,.472,z-.093,.002]],.935,nerve)
      wire([[s*(.418+.103*side),.245,z,.009],[s*(.423+.149*side),.142,z+.025,.008],
        [s*(.467+.058*side),.07,z+.042,.005],[s*.365,.042,z+.097,.002]],.957)
    }
    wire([[.107*s,-.201,.196,.025],[.283*s,-.109,.296,.019],[.265*s,.077,.29,.023],[.187*s,.171,.221,.012],[.314*s,.236,.205,.004]],1.177)
    wire([[.045*s,-.091,.302,.027],[.212*s,-.091,.31,.015],[.274*s,-.12,.257,.01],[.367*s,-.106,.201,.005]],1.167,nerve)
    for(let j=0;j<4;j++){
      const k=j/4,z=-.259+.39*k
      wire([[.422*s,-.189,z,.017],[.462*s,-.244,z+.054,.013],[.365*s,-.387,z+.09,.007],[.184*s,-.434,z+.098,.003]],.712)
    }
  }
  shape(pos(-.046,-.186,.218),.207,.227,.098,crystal,.122,1.061,-.053)
  shape(pos(-.06,-.136,-.321),.358,.261,.137,petal,.018,.642,.149)
  const water=[]
  for(let n=0;n<37;n++){
    const t=n/36,a=t*TAU*4.5
    water.push([...pos(sin(a)*.281,-.438+.115*cos(a),mix(-.321,.174,t)),R*(.059+.013*sin(5*t))])
  }
  line(water,bind,ventricle,.79,10)
  const tubes=[[],[]]
  for(let i=0;i<26;i++){
    const z=mix(S.tail*1.52,S.head[0]-.065,i/25)
    const [,yc,width,r]=section(z)
    for(let j=0;j<2;j++)tubes[j].push([(j?-.17:.17)*width,yc+r*(.183+.061*sin(i)),z,min(.028*R,width*.104)])
  }
  line(tubes[0],bind,vein,.87,8);line(tubes[1],bind,nerve,.727,8)
}

export function internalCast(d){
  const key=d.mesh.geometry
  if(cache.has(key))return cache.get(key)
  const ctx=context(d)
  axial(ctx);appendages(ctx);skull(ctx);fins(ctx);organs(ctx)
  const geometry=ctx.m.finish().geo
  const [,y,z]=profiles[d.kind][2]
  const snout=v3(0,y-ctx.P.head[1],z-ctx.P.head[2])
  const result={geometry,unit:ctx.R,snout}
  cache.set(key,result)
  return result
}
