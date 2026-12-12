import * as T from 'three'
import {PI,TAU,clamp,smooth,mix,v3,col} from './math.js'

// The rigs are built in rest space. Round shapes, tapered brush strokes and
// hand-coloured rings share one skinned, indexed surface per character.
const INK=0x291e34, SNOW=0xfff9df, BRASS=0xffc248, SAFFRON=0xffdd56
const sides=[-1,1]
const {sin,cos,abs,max,min}=Math

class Rig {
  constructor(){
    this.list=[];this.joints={};this.p=[];this.c=[];this.index=[]
    this.bone=[];this.weight=[]
  }
  joint(name,x,y,z,parent){
    const j=new T.Bone()
    j.name=name
    j.origin=v3(x,y,z)
    j.slot=this.list.length
    j.position.copy(j.origin)
    if(parent){parent.add(j);j.position.sub(parent.origin)}
    this.list.push(j);this.joints[name]=j
    return this.use(j)
  }
  use(j){this.current=j;return j}
  vert(x,y,z,c,light=1){
    this.p.push(x,y,z)
    this.c.push(c.r*light,c.g*light,c.b*light)
    this.bone.push(this.current.slot,0,0,0)
    this.weight.push(1,0,0,0)
  }
  join(base,n,i){
    if(i===0)return
    for(let k=0;k<n;k++){
      const a=base+(i-1)*n+k,b=base+(i-1)*n+(k+1)%n
      this.index.push(a,a+n,b,b,a+n,b+n)
    }
  }
  ball(hex,x,y,z,rx,ry=rx,rz=rx,roll=0,pitch=0,yaw=0,n){
    const size=max(rx,ry,rz)
    n=n||(size>.29?20:size>.13?14:size>.06?10:8)
    const m=Math.ceil(n*.6),base=this.p.length/3,c=col(hex)
    const mat=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,yaw,roll)),v=v3()
    for(let i=0;i<=m;i++){
      const lat=(i/m-.5)*PI,yy=sin(lat),r=cos(lat)
      for(let j=0;j<n;j++){
        const a=TAU*j/n
        v.set(rx*cos(a)*r,ry*yy,rz*sin(a)*r).applyMatrix4(mat)
        this.vert(x+v.x,y+v.y,z+v.z,c,.924+.105*yy)
      }
      this.join(base,n,i)
    }
  }
  // [height, x radius, z radius, optional centre x, centre z, tilt]
  rings(color,rows,n=20,offset=0){
    const base=this.p.length/3
    for(let i=0;i<rows.length;i++){
      const [y,rx,rz=rx,dx=0,dz=0,tilt=0]=rows[i]
      for(let j=0;j<n;j++){
        const a=TAU*j/n+offset, c=col(typeof color==='function'?color(i,j,a):color)
        this.vert(dx+rx*cos(a),y+cos(a)*tilt,dz+rz*sin(a),c,.86+.18*i/(rows.length-1))
      }
      this.join(base,n,i)
    }
  }
  apron(hex,rows,n=22){
    const base=this.p.length/3, c=col(hex)
    for(let i=0;i<rows.length;i++){
      const [y,rx,rz,aMax,curve]=rows[i]
      for(let j=0;j<=n;j++){
        const w=j*2/n-1,a=w*aMax
        this.vert(sin(a)*rx,y+curve*w**4,.05+rz*cos(a),c,.98-.12*abs(w)+.04*cos(w*3*PI))
        if(i>0&&j<n){
          const k=base+(i-1)*(n+1)+j
          this.index.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1)
        }
      }
    }
  }
  stroke(hex,points,r,n=7,ratio=1){
    const p=points.map(a=>v3(a[0],a[1],a[2])),c=col(hex),base=this.p.length/3
    let axis=v3(0,0,1)
    for(let i=0;i<p.length;i++){
      const tang=p[min(i+1,p.length-1)].clone().sub(p[max(i-1,0)]).normalize()
      if(abs(axis.dot(tang))>.99)axis.set(0,1,0)
      const u=axis.clone().cross(tang).normalize(),v=tang.clone().cross(u)
      axis=v
      const rad=points[i][3]??r
      for(let j=0;j<n;j++){
        const a=TAU*j/n, b=p[i].clone().addScaledVector(u,rad*cos(a)).addScaledVector(v,-ratio*rad*sin(a))
        this.vert(b.x,b.y,b.z,c,.93+.07*cos(a))
      }
      this.join(base,n,i)
    }
  }
  crest(hex,x,y,z,outer,inner,axis='z',dir=1,angle=0){
    const c=col(hex),base=this.p.length/3
    const put=(a,b,d,f)=>axis==='z'
      ?this.vert(x+a*dir,y+b,z+d*dir,c,f)
      :this.vert(x+d*dir,y+b,z-a*dir,c,f)
    put(0,0,.24*outer,1.3)
    for(let i=0;i<10;i++){
      const a=i/10*TAU+PI/2+angle,r=i%2?inner:outer
      put(r*cos(a),r*sin(a),0,1+.11*sin(a))
      this.index.push(base,base+i+1,base+(i+1)%10+1)
    }
  }
  finish(material){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.bone,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weight,4))
    g.setIndex(this.index)
    g.computeVertexNormals()
    const mesh=new T.SkinnedMesh(g,material)
    mesh.add(this.list[0])
    mesh.bind(new T.Skeleton(this.list))
    mesh.castShadow=mesh.receiveShadow=true
    mesh.boundingSphere=new T.Sphere(v3(0,1.05,0),1.97)
    return mesh
  }
}

const look={
  // Main fur, muzzle, inner ear, nose, tunic, sleeves, trim
  cubbi:[0xf17aad,0xffbbcc,0xffced4,0x743138,0xd62b37,0xf17aad,0xffcd38],
  sunni:[0xffbf22,0xffe994,0xffe08a,0x973821,0x2e9248,0x5ab945,0xb7dc4e],
  grammi:[0xde7029,0xffda81,0xffdf8b,0x81321f,0x729ed9,0x94bdf1,0x3650a3],
  zummi:[0xbf94c4,0xffdeca,0xfbd6df,0x81322b,0x7d94c1,0x819ccc,0x3e4f86],
  tummi:[0x537db3,0xd6e8f7,0xbbd8ed,0x212037,0xb53221,0x9a321e,0xffac37],
  gruffi:[0xb7672c,0xf8c66d,0xfcca70,0x69232a,0xe3aa4d,0xf3b754,0xffdc7b]
}
const torso={cubbi:.31,sunni:.29,grammi:.435,zummi:.405,tummi:.524,gruffi:.446}
const scale={cubbi:.455,sunni:.485,grammi:.596,zummi:.61,tummi:.712,gruffi:.583}

function face(r,id,head){
  const [fur,cream,ear,nose]=look[id]
  const cub=id==='cubbi', sun=id==='sunni', gram=id==='grammi', zum=id==='zummi', tum=id==='tummi', gruf=id==='gruffi'
  const wide=gruf||tum||gram
  const w=cub||sun?.401:wide?.448:.42
  const y=1.505
  const dot=r.ball.bind(r),line=r.stroke.bind(r)
  dot(fur,0,y,.031,w,.411,.386)
  dot(fur,0,y-.089,.068,w+.013,.302,.366)
  for(const s of sides){
    dot(fur,s*(w-.038),y+.173,.005,.154,.167,.094,.1*s,0,.3*s)
    dot(ear,s*(w-.036),y+.179,.082,.095,.102,.039,.1*s,0,.36*s)
    dot(cream,s*(w-.042),y+.148,.111,.063,.071,.016,.1*s,0,.36*s)
    dot(fur,s*.225,y-.088,.248,.18,.165,.118,.24*s,0,.57*s)
  }
  // Soft muzzle, parted mouth, tongue, cheeks and a glossy button nose.
  dot(cream,0,y-.167,.322,.247,.184,.174)
  if(gruf||zum||gram){
    line(INK,[[-.128,y-.212,.48,.003],[-.103,y-.217,.484,.012],[0,y-.24,.484,.012],[.099,y-.214,.481,.012],[.145,y-.178,.462,.004]],.01)
  }else{
    dot(0x7e2934,0,y-.19,.44,.144,.132,.066)
    dot(0x3b1a2c,0,y-.177,.472,.137,.105,.04)
    dot(0xff717c,0,y-.255,.481,.087,.038,.027)
    dot(SNOW,0,y-.128,.504,.104,.024,.016)
  }
  for(const s of sides){
    dot(cream,s*.11,y-.116,.408,.144,.119,.118,.21*s,0,.2*s)
    if(!gruf)dot(gram?0xf9a75f:sun?0xff9634:cub?0xff8c9f:tum?0x9dc2e5:0xf5aac0,
      s*.27,y-.104,.374,.069,.032,.02,.08*s,0,.47*s)
  }
  dot(cream,0,y-.033,.412,.12,.099,.098)
  dot(nose,0,y-.036,.512,.091,.069,.06,0,.12,0,14)
  dot(0xffdaba,-.022,y-.012,.568,.021,.011,.005,.28)

  const eye=r.joint('eyes',0,y+.064,.41,head)
  const h=gruf?.084:sun?.135:.114
  for(const s of sides){
    const x=s*.112
    dot(INK,x,y+.071,.403,.088,h+.014,.049,-s*.13,0,.215*s)
    dot(0xfffdf4,x,y+.064,.414,.082,h,.051,-s*.13,0,.215*s)
    dot(0x623340,s*.096,y+.049,.466,.042,h*.62,.025,-s*.08,0,.23*s)
    dot(0x21182a,s*.092,y+.059,.476,.034,h*.528,.018,-s*.08,0,.2*s)
    dot(0xffffff,s*.094-.012,y+.084,.493,.014,.021,.007)
    if(sun||gram){
      for(let k=0;k<3;k++){
        const a=k*.36+.24
        line(INK,[[s*(.113+.066*cos(a)),y+.076+h*sin(a),.426,.009],
          [s*(.113+.092*cos(a)),y+.076+(h+.018)*sin(a),.433,.01],
          [s*(.113+.121*cos(a)),y+.081+(h+.059)*sin(a),.435,.001]],.009,5)
      }
    }
  }
  r.use(head)
  for(const s of sides){
    if(gruf){
      line(0x68351d,[[s*.003,y+.101,.452,.016],[s*.07,y+.133,.45,.042],
        [s*.153,y+.177,.421,.041],[s*.251,y+.183,.368,.005]],.034)
    }else if(zum){
      dot(0xfff1d2,s*.113,y+.213,.393,.104,.038,.035,-s*.31)
    }else{
      line(INK,[[s*.032,y+.207,.395,.005],[s*.09,y+.236,.391,.019],
        [s*.156,y+.233,.367,.014],[s*.206,y+.189,.349,.003]],.014)
    }
  }
  if(zum){
    for(const s of sides){
      dot(0xffefdb,.123*s,y-.122,.509,.126,.058,.046,-s*.34)
      line(SNOW,[[s*.084,y-.094,.522,.05],[s*.19,y-.134,.521,.048],
        [s*.246,y-.134,.48,.036],[s*.298,y-.08,.431,.004]],.045)
      const rim=[]
      for(let j=0;j<=16;j++){
        const a=j*TAU/16
        rim.push([s*(.175+.097*cos(a)),y-.012+.067*sin(a),.483-.044*cos(a)])
      }
      line(0x4777a0,rim,.011)
      dot(0x95d3f0,.172*s,y-.026,.482,.085,.043,.012,.09*s,.05,.4*s)
      dot(0xfaf8ef,.156*s,y-.021,.495,.026,.008,.01,.37)
      line(0x42618a,[[.254*s,y-.027,.429],[.337*s,y+.013,.296],[.41*s,y+.092,.096]],.009)
    }
    line(0x526998,[[-.081,y,.516],[0,y+.018,.53],[.08,y,.516]],.011)
  }
  if(gruf){
    for(let j=-4;j<=4;j++){
      const a=j*.33
      dot(0x7f411e,sin(a)*.268,y-.297+.137*(1-cos(a)),.363*cos(a)+.002,.087,.103,.119,-a*.5,0,a*.6)
    }
    for(const s of sides){
      dot(0x7f411e,s*.291,y-.118,.326,.059,.13,.048,-s*.24,0,.5*s)
      dot(0x9e5424,s*.275,y-.224,.337,.061,.084,.063,-s*.35)
    }
  }
}

function hats(r,id,head){
  const dot=r.ball.bind(r),line=r.stroke.bind(r), rings=r.rings.bind(r)
  if(id==='cubbi'){
    rings(0x2442a3,[[1.664,.349,.341,0,-.076,.042],[1.712,.399,.395,-.011,-.049,.03],
      [1.907,.344,.346,-.065,-.064,.02],[1.979,.245,.242,-.087,-.085,.025],
      [2.002,.036,.034,-.121,-.107]])
    dot(0x354dbb,-.018,1.738,-.267,.373,.065,.358,.094,.1)
    dot(0x192f86,.018,1.717,-.157,.404,.131,.366,.137)
    line(0x162c7d,[[-.338,1.659,.186,.018],[-.263,1.738,.259,.042],[0,1.787,.328,.04],
      [.245,1.786,.259,.032],[.328,1.738,.193,.016]],.04)
    dot(BRASS,-.104,2.002,-.139,.053,.041,.046)
    plume(r,head,-.263,1.838,-.226,-1,0xd6313b,0x821b30,.78)
  }else if(id==='sunni'||id==='grammi'){
    const sun=id==='sunni', hair=sun?0xffd323:0xbf5125, highlight=sun?0xffea70:0xed7a2c
    dot(hair,0,1.553,-.209,.482,.48,.355)
    for(const s of sides){
      for(let j=0;j<4;j++){
        const a=.016+j*.44
        dot(hair,s*.405*cos(a),1.411-j%2*.04,-.048-.384*sin(a),.133,.357,.161,.1*s,0,0,14)
      }
      line(hair,[[.33*s,1.731,.069,.073],[.397*s,1.651,.132,.093],[.432*s,1.491,.161,.079],
        [.456*s,1.31,.154,.104],[.53*s,1.261,.113,.065],[.57*s,1.336,.106,.001]],.091,9)
      line(highlight,[[s*.303,1.79,.187,.032],[s*.382,1.659,.205,.048],
        [s*.416,1.563,.243,.023],[s*.439,1.506,.237,.003]],.023)
    }
    if(sun){
      dot(hair,0,1.877,.035,.416,.229,.355)
      line(hair,[[.26,1.84,.186,.093],[.188,1.937,.236,.146],[-.035,1.929,.302,.138],
        [-.195,1.847,.333,.113],[-.254,1.709,.361,.064],[-.231,1.621,.382,.004]],.12,12)
      line(hair,[[.249,1.946,.156,.036],[.142,1.963,.325,.108],[.047,1.875,.401,.074],
        [.008,1.73,.421,.002]],.078,12)
      line(highlight,[[.143,1.985,.423,.004],[.094,1.959,.442,.019],[.051,1.894,.467,.004]],.02)
      line(hair,[[.145,1.971,.216,.062],[.302,1.889,.237,.117],[.36,1.771,.227,.072],
        [.364,1.633,.271,.007]],.086,10)
      for(const s of sides)dot(highlight,s*.246,1.984,.236,.073,.019,.027,-s*.44)
    }else{
      for(let j=-2;j<=2;j++)dot(hair,j*.132,1.789-.012*j*j,.299-.038*j*j,.104,.104,.073,.12*j)
      dot(0x427dc0,0,1.867,-.134,.399,.264,.419,-.085)
      for(let j=-3;j<=3;j++){
        const a=j*.45
        dot(0x588fcb,sin(a)*.363,1.847-.063*(1-cos(a)),cos(a)*.354-.022,.106,.136,.096,-j*.21,0,a)
      }
      rings(0x2d56a6,[[1.808,.341,.369,0,-.019],[1.818,.391,.404,0,-.019],
        [1.854,.387,.4,0,-.019],[1.874,.368,.374,0,-.019]])
    }
  }else if(id==='zummi'){
    rings((i,j,a)=>cos(5*a)<-.03?0xb12340:0x303f98,
      [[1.771,.33,.32],[1.878,.401,.385],[2.028,.432,.404],
        [2.146,.372,.348,0,-.043],[2.211,.191,.176,0,-.094],[2.23,.006,.007,0,-.104]],30)
    dot(0x233d8f,0,1.802,-.07,.412,.101,.403)
    rings(0x334ba9,[[1.754,.341,.328],[1.781,.387,.361],[1.829,.387,.375],[1.863,.348,.337]])
    dot(BRASS,0,2.22,-.101,.065,.052,.059)
    plume(r,head,-.014,2.2,-.091,-1,0xfbce34,0xbc6224,1.07,true)
  }else if(id==='tummi'){
    rings(0xab2129,[[1.754,.358,.372,0,-.019,.044],[1.801,.396,.397,0,-.054,.031],
      [2.019,.294,.31,.033,-.139,.035],[2.184,.184,.198,.119,-.161,.048],
      [2.235,.123,.119,.157,-.171,-.002],[2.253,.062,.061,.17,-.18,.003],[2.257,.003,.003,.186,-.197]])
    line(0xab2129,[[.135,2.093,-.206,.113],[.199,2.127,-.281,.119],[.26,2.061,-.399,.094],[.279,1.893,-.509,.071],[.318,1.826,-.554,.002]],.094,12)
    rings(0x891930,[[1.748,.392,.369,0,-.035,.068],[1.788,.429,.417,0,-.038,.077],
      [1.881,.424,.419,-.023,-.082,.054],[1.903,.368,.373,-.044,-.074,.039]])
    dot(BRASS,.312,1.922,.151,.059,.059,.046)
    plume(r,head,.286,1.896,.109,1,0xf78828,0xb03c24,.93)
  }else{
    rings(0x75852c,[[1.709,.384,.372,0,-.038,.032],[1.797,.423,.397,0,-.045,.031],
      [1.983,.34,.32,.053,-.114,.024],[2.146,.229,.207,.142,-.175,.04],
      [2.212,.158,.146,.119,-.207,-.034],[2.25,.069,.061,.043,-.196,-.046],
      [2.284,.003,.002,-.092,-.18,-.004]])
    line(0x75852c,[[.136,2.165,-.2,.119],[.058,2.212,-.206,.079],[-.046,2.248,-.198,.061],[-.22,2.279,-.19,.004]],.09,12)
    rings(0x55661f,[[1.764,.36,.35],[1.773,.43,.407,0,-.026,.018],
      [1.869,.442,.415,.013,-.044,-.025],[1.918,.395,.381,.036,-.084,-.057]])
    dot(0x738126,.083,1.852,.306,.304,.075,.09,-.087,.039)
  }
}
function plume(r,parent,x,y,z,s,color,stem,size,flat=false){
  r.joint('plume',x,y,z,parent)
  const map=(a,b,c,rad)=>[x+size*s*a,y+size*(flat?b*.51:b),z+size*c,rad*size]
  const line=r.stroke.bind(r)
  line(color,[map(.027,.011,.003,.018),map(.192,.225,-.021,.096),map(.356,.344,-.061,.132),
    map(.548,.372,-.103,.087),map(.758,.31,-.164,.002)],.08,9,.36)
  const ridge=[map(0,0,0,.019),map(.149,.171,.021,.015),map(.36,.31,-.019,.013),
    map(.545,.352,-.071,.009),map(.717,.327,-.143,.002)]
  line(stem,ridge,.013)
  for(let i=0;i<3;i++){
    const a=.204+i*.124,b=.212+i*.061
    line(stem,[map(a,b,.012-.046*i,.009),map(a+.032,b+.082,-.042*i,.003)],.01)
  }
  r.use(parent)
}
function costume(r,id,body){
  const [fur,,,,cloth,,trim]=look[id],w=torso[id]
  const cub=id==='cubbi', sun=id==='sunni', gram=id==='grammi', zum=id==='zummi', tum=id==='tummi', gruf=id==='gruffi'
  const dot=r.ball.bind(r),line=r.stroke.bind(r),rings=r.rings.bind(r)
  const hem=gram?.237:zum?.253:tum?.327:.41
  const bottom=gram?1.13:tum?.899:sun?1.15:zum?1.085:.994
  const cut=gram||sun?.845:1
  const top=gruf?.366:tum?.373:.31
  dot(fur,0,.548,-w+.064,.115,.111,.135)
  dot(fur,0,1.153,-.014,.226,.173,.206)
  rings(cub?(i,j,a)=>cos(4*a)<0?0xd62733:0xffcb32:cloth,
    [[hem-.052,.021,.022],[hem,w*bottom*.93,w*bottom*.846,0,.025],
      [hem+.033,w*bottom,w*bottom*.921,0,.023],[.574,w,w*.965,0,.029],
      [.749,w*cut,w*cut,0,.046],[.931,w*.878,w*.841,0,.039],
      [1.047,top,top*.791,0,.003],[1.103,.254,.243],[1.143,.207,.206]],24)
  if(!cub){
    const brim=w*bottom+(gruf?.036:.016)
    rings(gram?0x587ac2:zum?0x4a5998:sun?0x50ac40:gruf?0xffc858:0x862c22,
      [[hem+.009,brim*.944,brim*.879,0,.023],[hem+.021,brim*1.013,brim*.943,0,.023],
       [hem+.065,brim*1.009,brim*.933,0,.025],[hem+.07,brim*.936,brim*.87,0,.023]])
  }
  if(gram||sun){
    rings(gram?0x37589f:0x248441,[[.733,w*.875,w*.87,0,.049],
      [.832,w*.892,w*.892,0,.05],[.969,w*.89,w*.871,0,.037],
      [1.036,.327,.278,0,.021],[1.12,.253,.227,0,.003]])
    for(const s of sides){
      for(let i=0;i<2;i++){
        const h=.823+i*.117
        line(gram?0xffb7ba:0x8c4a26,[[.074*s,h,.041+.878*w],[-.074*s,h+.102,.035+.875*w]],.013)
      }
      dot(BRASS,s*.079,1.031,.03+.878*w,.024)
      dot(BRASS,s*.079,.826,.047+.848*w,.023)
    }
    if(gram){
      rings(0xff93ad,[[.648,.448,.46,0,.034],[.669,.451,.455,0,.035],[.714,.437,.443,0,.039],[.751,.413,.415,0,.036],[.762,.36,.359,0,.034]])
      r.apron(0xff9ebb,[[.292,.548,.498,1.15,.048],[.342,.532,.477,1.22,.056],
        [.452,.51,.459,1.21,.034],[.571,.469,.443,1.17,.009],[.696,.428,.404,1.123,.001]])
      r.apron(0xffbed1,[[.283,.548,.506,1.15,.048],[.305,.554,.508,1.162,.05]])
      for(const s of sides)dot(0xf983a1,s*.118,.686,-.357,.151,.098,.064,.29*s)
      dot(0xffadc3,0,.673,-.417,.075)
    }
  }else if(cub){
    for(const s of sides)dot(SNOW,s*.13,1.088,.185,.146,.069,.085,s*.343)
  }
  if(tum||gruf||sun||zum){
    const y=gruf?.579:sun?.739:zum?.631:.704
    const width=sun?.268:w*1.049,d=width+.036
    rings(gruf?0xb06324:0x713226,[[y-.052,width*.968,width*.937,0,.033],
      [y-.045,width,width,0,.035],[y+.044,width,width,0,.035],[y+.055,width*.958,width*.971,0,.035]])
    dot(gruf?0xb2cad5:0xf8b12b,0,y,d,.104,.073,.032)
    dot(gruf?0x7894b1:0x7e3425,0,y,d+.027,.067,.039,.013)
    dot(gruf?0xf9fcfa:0xffc748,-.034,y,d+.042,.043,.012,.008)
  }
  if(zum){
    rings(0x9b1d32,[[.447,.323,.197,0,-.329],[.558,.395,.212,0,-.286],
      [.918,.377,.191,0,-.241],[1.126,.336,.23,0,-.141],[1.153,.208,.195,0,-.082]])
    for(const s of sides){
      dot(0xab2435,s*.208,1.063,.028,.2,.089,.261,s*.124,.16)
      line(0xe4ad38,[[.163*s,1.109,.192],[.139*s,1.052,.287],[.073*s,.996,.401],[0,.961,.421]],.015)
    }
    dot(0xf9c742,0,.921,.427,.113,.113,.038)
    dot(0xc87b2a,0,.921,.458,.089,.089,.017)
    r.crest(SAFFRON,0,.921,.478,.071,.036)
  }else if(gruf||tum||sun){
    for(const s of sides)dot(tum?0x79242a:trim,s*.172,1.053,.091,.214,.072,.19,s*.245)
    if(tum){
      for(const s of sides)dot(0x7d2a20,s*.137,1.024,.263,.227,.072,.093,s*.365,.076,.51*s)
      dot(BRASS,0,.956,.393,.047,.045,.027)
    }
  }
}

function limbs(r,id,body,hips){
  const [fur,,,,cloth,sleeve,trim]=look[id],w=torso[id]
  const cub=id==='cubbi', sun=id==='sunni', gram=id==='grammi', zum=id==='zummi', tum=id==='tummi', gruf=id==='gruffi'
  const dot=r.ball.bind(r),line=r.stroke.bind(r)
  for(const s of sides){
    const x=(.109+w*.18)*s
    const leg=r.joint('leg'+s,x,.548,0,hips)
    dot(fur,x,.425,0,.131,.192,.147)
    const knee=r.joint('knee'+s,x,.315,.019,leg)
    const boot=sun?0x435922:gruf?0x8e331c:fur
    dot(boot,x,.225,0,.112,.166,.113)
    if(sun||gruf)dot(gruf?0xb74a27:0x567322,x,.281,.011,.158,.062,.157)
    r.joint('foot'+s,x,.102,.016,knee)
    dot(boot,x,.103,.071,.142,.103,.218,0,0,.18*s)
    if(gruf||sun){
      dot(boot,x+s*.043,.118,.218,.113,.083,.128,0,-.106,s*.183)
      dot(gruf?0x5c3022:0x2d3f26,x,.054,.084,.144,.048,.259,0,0,.184*s)
    }else{
      for(let j=-1;j<2;j++)dot(fur,x+s*.031+j*.072,.095,.244-j*.01*s,.059,.063,.071)
      if(tum){
        dot(0x592c28,x,.14,.121,.149,.107,.079,0,0,s*.117)
        dot(0x592c28,x,.04,.063,.15,.043,.245)
      }
    }
    const a=s*(w*.373+.195)
    const arm=r.joint('arm'+s,a,1.005,0,body)
    line(sleeve,[[a,1.094,0,.031],[a+s*.021,1.041,0,.099],
      [a+s*.042,.977,0,.137],[a+s*.059,.864,.003,.126],[a+s*.067,.769,.012,.097]],.143,12)
    dot(sleeve,a+s*.067,.777,.006,.105,.113,.109)
    r.joint('elbow'+s,a+s*.061,.771,0,arm)
    line(cub||sun||gruf?fur:sleeve,[[a+s*.062,.793,0,.101],[a+s*.064,.693,.012,.105],
      [a+s*.071,.568,.036,.088]],.092,11)
    if(!cub){
      const h=gruf||sun?.793:.591
      dot(gram?SNOW:zum?0x405080:trim,a+s*.063,h,.014,.134,.067,.137,.057*s)
    }
    r.joint('paw'+s,a+s*.071,.581,.033,r.current)
    dot(fur,a+s*.074,.501,.036,.091,.114,.119)
    dot(fur,a+s*.034,.526,.131,.061,.078,.049,-s*.286)
    for(let i=-1;i<=1;i++)dot(fur,a+s*.073,.441,.043+i*.066,.078,.072,.052,0,.127*i)
  }
}
// An oversized candy-coloured star horn. The motif repeats on either side.
function confettiHorn(r,id,body){
  const x=torso[id]*.53+.405,y=1.161,z=-.033
  const joint=r.joint('horn',x,y,z,body)
  const dot=r.ball.bind(r),line=r.stroke.bind(r)
  const shell=0x187883,dark=0x184665,light=0x4bddc9,ruby=0xc02e50
  const along=(shade,rows,n=14)=>line(shade,rows.map(([zz,rad])=>[x,y,z+zz,rad]),undefined,n)
  along(shell,[[-.738,.004],[-.709,.112],[-.642,.161],[-.578,.156],[-.466,.139],[-.37,.142],
    [.293,.141],[.508,.154],[.611,.204],[.703,.245],[.725,.013]])
  along(BRASS,[[-.703,.106],[-.662,.165],[-.611,.175],[-.577,.14]])
  along(ruby,[[-.558,.13],[-.531,.155],[-.416,.155],[-.392,.139]])
  along(light,[[-.38,.141],[-.35,.17],[-.306,.17],[-.293,.141]])
  along(dark,[[-.172,.145],[-.132,.165],[.141,.163],[.167,.148]])
  along(light,[[.238,.143],[.27,.172],[.309,.172],[.33,.142]])
  along(ruby,[[.349,.145],[.423,.18],[.574,.213],[.683,.258],[.721,.211]])
  along(BRASS,[[.623,.233],[.66,.273],[.714,.273],[.748,.243],[.747,.192],[.703,.185]])
  dot(0x9b1740,x,y,z+.732,.213,.213,.037)
  r.crest(0xff9a34,x,y,z+.772,.192,.094)
  r.crest(0xffed81,x,y,z+.79,.146,.069)
  for(const s of sides){
    dot(0x133858,x+s*.144,y,z,.041,.201,.198)
    dot(0xef3757,x+s*.161,y,z,.048,.176,.173)
    r.crest(0xffc628,x+s*.201,y,z,.168,.104,'x',s,.114)
    line(dark,[[x+s*.246,y+.059,z+.043*s],[x+s*.246,y+.059,z-.043*s],[x+s*.246,y-.064,z+.018*s]],.02,8)
    r.crest(BRASS,x+s*.173,y,z-.468,.065,.028,'x',s)
  }
  joint.sparkPoint=v3(0,0,.794)
  r.use(body)
}

export function makeBear(id,material,portrait=false){
  const r=new Rig(),obj=new T.Group()
  const hips=r.joint('hips',0,.548,0),body=r.joint('body',0,.627,0,hips)
  costume(r,id,body)
  const head=r.joint('head',0,1.21,.021,body)
  face(r,id,head)
  hats(r,id,head)
  limbs(r,id,body,hips)
  confettiHorn(r,id,body)
  const skin=r.finish(material)
  skin.scale.setScalar(scale[id])
  obj.add(skin)
  skin.name=id
  obj.name=id
  const model={obj,j:r.joints,height:(id==='cubbi'?2.031:id==='sunni'?2.104:id==='grammi'?2.14:2.245)*scale[id]}
  if(portrait){
    animateBear({...model,index:0,t:.32,x:0,y:0,z:0,phase:0,hop:0,windup:0,kick:0,
      wave:id==='gruffi'?.16:.86,stride:0,look:.092,aim:0,pitch:0},0,{x:0,y:0,z:15})
    obj.rotation.y=-.146
  }
  return model
}

// A forward stride moves the opposite arm. Knees compress before each jump
// while feet swing back in the air. Head turns independently from the body.
export function animateBear(actor,dt,player){
  const {j,phase,t,hop,windup,kick,wave}=actor
  const run=actor.stride
  const contact=1-smooth(.012,.47,hop)
  const rise=(actor.rise??0)*contact
  const incline=(actor.incline??0)*contact
  const crouch=.103*windup+.044*kick+.068*run+abs(rise)+abs(sin(phase)*run*incline)
  const bounce=(.027*abs(cos(phase))+.013)*run+.035*hop
  const stretch=1-.108*windup+.041*hop
  const look=actor.look
  j.hips.position.y=.541+bounce-crouch
  j.hips.rotation.y=sin(phase)*.134*run
  j.body.scale.set(1+(1-stretch)*.55,stretch,1+(1-stretch)*.65)
  j.body.rotation.set(.033+run*.113-.136*hop+sin(t*2.9)*.026-.153*kick,
    -sin(phase)*run*.239,-sin(phase+.18)*run*.074+sin(t*1.9)*.025)
  const toPlayer=Math.hypot(player.x-actor.x,player.z-actor.z)
  const elevation=Math.atan2((player.y+(player.crouch?.99:1.55))-(actor.y+actor.height*.73),max(.01,toPlayer))
  j.head.rotation.set(-run*.061+sin(phase*2+.16)*run*.049-.06*wave-.054*hop+.038*sin(t*3.1)
    -clamp(elevation,-.31,.44)*(1-actor.aim),look,.074*sin(t*1.8)-.081*wave)
  const lid=clamp(abs((t+actor.index*1.32)%4.616-3.525)*12,.034,1)
  j.eyes.scale.y=lid
  if(j.plume)j.plume.rotation.set(.152*sin(t*5.2)+.18*hop,.052*sin(t*1.8),.112*sin(phase*2)*run-.224*hop)
  for(const s of sides){
    const k=sin(phase)*s*run,lift=max(0,cos(phase)*s)*run
    // Inverse kinematics for the planted foot. At the top of a jump the
    // short legs are free to fold back even when the terrain is sloping.
    const A=.233773, B=.213021
    const down=j.hips.position.y-.104-lift*.127-rise*s-incline*k
    const forward=.016+k*.203
    const distance=clamp(Math.hypot(down,forward),.064,A+B-.0001)
    const center=Math.atan2(forward,down)
    const upper=center+Math.acos(clamp((A*A+distance*distance-B*B)/(2*A*distance),-1,1))
    const lower=center-Math.acos(clamp((B*B+distance*distance-A*A)/(2*B*distance),-1,1))
    const thigh=mix(s<0?.117:-1.03,.08137-upper,contact)
    const shin=mix(.984,-.0141-lower-thigh,contact)
    const side=s*(.092+.101*hop)
    j['leg'+s].rotation.set(thigh,0,side)
    j['knee'+s].rotation.x=shin
    j['foot'+s].rotation.set(-thigh-shin+lift*.19+hop*.247-incline*4.86,0,-side+rise*4.88)
    const right=s>0
    j['arm'+s].rotation.set(right?-.33-.46*actor.aim:k*.642-.093-.34*hop-.285*wave,
      right?-.164:.078,s*(right?.39+.112*hop:.217+.151*run+1.677*hop+1.966*wave))
    j['elbow'+s].rotation.x=right?-1.553-.293*actor.aim:-.461-.432*wave-.148*run
    j['paw'+s].rotation.z=right?.11:.251*sin(10*t)*wave
  }
  j.horn.rotation.set(mix(-.799+sin(t*3.1+actor.index)*.044,-actor.pitch-.084,kick*.18+actor.aim)-.263*kick,
    .171*(1-actor.aim),-.149*sin(t*3.1))
}
