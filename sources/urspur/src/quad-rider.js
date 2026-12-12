import * as T from 'three'
import {makePart,paint} from './quad-paint.js'
import {v3,clamp,PI} from './math.js'

const {yellow,gold,orange,cream,black,deep,iron,shine,steel,copper,rubber,lug,mud,nappa,lamp,red,orangeLamp,visor,pack,olive,pale,dial,jacket,seam,trousers}=paint
const {cos,sin,abs}=Math,H=PI*.5,sides=[1,-1],axis=v3(0,0,1)
function upright({local,loft},paint,rows,n=18,k=.69){
  local([0,0,0,-H],()=>loft(paint,rows.map(([y,x,z,w,d,a])=>[y,x,-z,w,d,a]),n,k))
}
function legs(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add}=a
  ball(trousers,[0,.952,-.197],[.189,.127,.164],21)
  for(const s of sides){
    // Knees straddle the central tank. Heel and toe rest on the ribbed footwell.
    const x=s*.357
    const hip=[s*.105,.965,-.179],knee=[s*.304,.862,.135],ankle=[x,.464,-.059]
    link(hip,knee,l=>{
      loft(trousers,[[-l*.717,0,0,.129,.125],[-l*.512,0,0,.205,.211],[-l*.16,0,0,.213,.222],[-l*.06,0,0,.198,.209],
        [l*.23,0,0,.179,.172],[l*.29,0,0,.167,.15],[l*.337,0,0,.174,.167],[l*.467,0,0,.134,.141],[l*.551,0,0,.097,.097]],17,.75)
      box(olive,[s*.093,0,-.013],[.048,.153,.177],.019)
      box(jacket,[s*.117,.047,-.017],[.027,.058,.176],.011)
      box(seam,[s*.128,.032,-.016],[.012,.013,.141])
      box(iron,[s*.131,.046,-.016],[.009,.024,.024])
    })
    ball(trousers,knee,[.093,.092,.093])
    ball(black,[s*.316,.86,.177],[.095,.109,.066])
    box(iron,[s*.322,.847,.223,-.174,s*.117],[.119,.112,.027],.011)
    for(const i of [-1,0,1])box(black,[s*.322,.846+i*.024,.241-i*.004,-.178,s*.117],[.084,.011,.013])
    link(ankle,knee,l=>{
      loft(trousers,[[-l*.44,0,0,.125,.129],[-l*.3,0,0,.14,.151],[-l*.13,0,0,.159,.162],
        [-l*.096,0,0,.166,.178],[-l*.053,0,0,.146,.152],[l*.1,0,0,.172,.177],[l*.33,0,0,.153,.149],[l*.55,0,0,.152,.166]],15,.79)
    })
    upright(a,nappa,[[.411,x,-.054,.129,.158],[.464,x,-.057,.162,.181],[.501,x,-.058,.169,.168],[.535,x,-.037,.159,.137],
      [.566,x,-.02,.148,.165],[.594,x,-.008,.141,.15],[.653,x,.026,.172,.178],[.689,x,.035,.178,.169]])
    loft(mud,[[-.156,x,.453,.126,.101],[-.117,x,.456,.157,.147],[-.034,x,.454,.157,.155],
      [.038,x,.439,.163,.119],[.131,x,.432,.161,.118],[.177,x,.426,.148,.085],[.19,x,.427,.121,.053]],16,.589)
    loft(rubber,[[-.161,x,.396,.128,.047],[-.115,x,.395,.158,.049],[.114,x,.395,.172,.047],[.189,x,.401,.161,.054],[.196,x,.411,.113,.038]])
    for(let i=0;i<5;i++){
      const y=.484+i*.039,z=.073+i*.0133
      box(black,[x,y,z,.156],[.117,.027,.059],.008)
      box(iron,[x+s*.054,y,z+.016,.14],[.026,.018,.036],.008)
    }
    rod(black,[x,.661,.023],[x,.689,.036],.093,13)
  }
}
function coat(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag}=a
  upright(a,jacket,[[.019,0,.005,.311,.237],[.075,0,.009,.357,.251],[.129,0,.022,.359,.245],
    [.15,0,.029,.332,.222],[.193,0,.048,.368,.252],[.219,0,.054,.343,.239],
    [.256,0,.069,.349,.251],[.331,0,.111,.396,.276],[.401,0,.132,.401,.261],[.453,0,.146,.366,.221],
    [.49,0,.157,.275,.197],[.507,0,.162,.202,.191]],24)
  upright(a,olive,[[.38,0,.12,.408,.271],[.423,0,.131,.411,.268],[.478,0,.149,.346,.224],[.498,0,.161,.237,.185]],21)
  upright(a,black,[[.457,0,.156,.223,.201],[.506,0,.177,.221,.214],[.534,0,.19,.207,.19],[.59,0,.198,.168,.169]])
  upright(a,black,[[.072,0,.01,.367,.258],[.135,0,.025,.366,.249]])
  box(iron,[0,.113,.158,.22],[.082,.041,.018],.006)
  pipe(olive,[[0,.121,.157],[0,.256,.2],[0,.384,.264],[0,.492,.265]],.012)
  for(const s of sides){
    pipe(black,[[s*.127,.139,.118],[s*.14,.25,.165],[s*.147,.415,.238],[s*.14,.474,.215],[s*.143,.476,.116],[s*.153,.422,.023],[s*.153,.362,-.041]],.03,20,10)
    pipe(seam,[[s*.127,.209,.169],[s*.134,.308,.222],[s*.145,.427,.265],[s*.155,.484,.219]],.004)
    box(iron,[s*.14,.336,.231,.369],[.062,.043,.028],.01)
    box(olive,[s*.092,.292,.222,.298],[.117,.087,.043],.014)
    box(jacket,[s*.092,.319,.242,.333],[.116,.035,.022],.008)
    box(black,[s*.165,.119,.083,.162,-s*.229],[.083,.113,.089],.019)
  }
  // Waterproof field pack with an elastic cord lattice, webbing and badge.
  local([0,.31,-.093,.343],()=>{
    box(black,[0,0,.035],[.328,.394,.153],.053)
    box(olive,[0,0,0],[.298,.408,.17],.047)
    box(pack,[0,-.035,-.054],[.268,.268,.127],.038)
    box(black,[0,.089,-.072],[.245,.084,.096],.027)
    tag(0,[0,.093,-.123,0,PI],.185,.047)
    box(jacket,[0,.142,-.013],[.306,.098,.169],.033)
    for(const s of sides){
      box(black,[s*.089,.013,-.012],[.025,.401,.174],.01)
      box(iron,[s*.091,.136,-.105],[.034,.047,.015],.007)
      box(deep,[s*.141,-.063,-.017],[.049,.174,.127],.011)
      box(pack,[s*.15,-.081,-.019],[.059,.124,.119],.019)
      for(let i=0;i<3;i++)rod(mud,[s*.101,-.129+.055*i,-.118],[-s*.101,-.077+.055*i,-.118],.004,5)
    }
  })
}
function helmet(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag}=a
  // Crown, swept shell, brow, mirrored goggles and chin guard.
  upright(a,black,[[-.137,0,.018,.209,.233],[-.124,0,.004,.237,.26],[-.05,0,.008,.258,.302],[.04,0,0,.257,.293],
    [.101,0,-.014,.204,.223],[.128,0,-.03,.115,.146]],24,.84)
  upright(a,yellow,[[-.078,0,-.037,.223,.209],[-.051,0,-.032,.267,.233],[.012,0,-.036,.281,.239],
    [.071,0,-.019,.271,.264],[.108,0,-.012,.222,.231],[.134,0,-.024,.151,.172],[.147,0,-.027,.062,.088]],24,.93)
  upright(a,deep,[[-.061,0,.08,.23,.133],[-.026,0,.087,.262,.152],[.04,0,.074,.267,.171],[.07,0,.076,.231,.147]])
  upright(a,visor,[[-.045,0,.116,.208,.108],[-.021,0,.105,.262,.144],[.036,0,.104,.264,.141],[.053,0,.111,.219,.106]],24,.745)
  upright(a,black,[[-.14,0,.076,.165,.173],[-.124,0,.082,.206,.191],[-.08,0,.083,.242,.196],[-.048,0,.094,.202,.131]])
  upright(a,yellow,[[-.138,0,.124,.112,.118],[-.124,0,.108,.216,.147],[-.094,0,.113,.231,.139],[-.064,0,.096,.219,.136]])
  loft(yellow,[[.017,0,.075,.259,.023],[.117,0,.081,.303,.029],[.201,0,.076,.266,.018],[.22,0,.074,.196,.009]],12,.419)
  box(deep,[0,-.096,.18,.11],[.112,.058,.025],.011)
  for(const i of [-1,0,1])box(iron,[0,-.093+i*.012,.192,.11],[.075,.005,.006])
  for(const s of sides){
    ball(black,[s*.127,-.021,.001],[.018,.053,.069],16)
    disk(steel,[s*.143,.002,.033,0,H],.02,.009,12)
    disk(black,[s*.149,.002,.033,0,H],.012,.008,8)
    pipe(deep,[[s*.062,.008,-.137],[s*.054,.084,-.132],[s*.041,.128,-.078],[s*.031,.144,-.015],[s*.04,.12,.064]],.01,18)
    pipe(pale,[[s*.119,-.065,.017],[s*.127,-.064,-.037],[s*.11,-.052,-.101],[s*.064,-.039,-.137]],.007)
    box(black,[s*.071,.112,.042,-.497,s*.329],[.031,.021,.062],.008)
  }
  box(deep,[0,.004,-.144],[.125,.044,.024],.008)
  tag(0,[0,.005,-.157,0,PI],.11,.029)
}
function gloves({box,ball,rod,disk}){
  for(const s of sides){
    const x=s*.339
    ball(black,[x,.062,-.104],[.064,.049,.062],14)
    box(nappa,[x,.089,-.102],[.096,.037,.08],.013)
    box(gold,[x,.107,-.091],[.069,.01,.018])
    for(let i=0;i<4;i++){
      const z=x+s*(i-1.5)*.021
      rod(black,[z,.078,-.084],[z,.049,-.067],.014,8)
      rod(mud,[z,.049,-.067],[z,.019,-.082],.012,8)
      ball(iron,[z,.085,-.077],[.01,.012,.014],8)
    }
    rod(rubber,[x-s*.035,.066,-.118],[x-s*.048,.021,-.088],.019)
  }
}
function upper({loft,ball,disk}){
  loft(jacket,[[-.177,0,0,.077,.081],[-.114,0,0,.144,.152],[.021,0,0,.162,.165],
    [.242,0,0,.167,.158],[.411,0,0,.149,.145],[.535,0,0,.146,.146],[.631,0,0,.151,.154],
    [.703,0,0,.129,.123],[.791,0,0,.141,.136],[.931,0,0,.124,.118],[1.046,0,0,.109,.095]],16,.847)
  disk(olive,[0,0,.232],.09,.14,16)
  disk(gold,[0,0,.235],.091,.046,16)
  disk(black,[0,0,.83],.075,.127,15)
}
function lower({loft,disk,ball}){
  loft(jacket,[[-.142,0,0,.098,.098],[0,0,0,.14,.14],[.215,0,0,.144,.146],[.378,0,0,.132,.141],
    [.593,0,0,.116,.111],[.674,0,0,.122,.119],[.73,0,0,.115,.11],[.828,0,0,.109,.106],[.961,0,0,.084,.091]],15,.86)
  disk(black,[0,0,.852],.058,.188,14,.051)
  disk(iron,[0,0,.785],.059,.045,14)
  ball(olive,[0,0,0],[.072,.072,.237])
}
export function makeRider(mat,bars){
  const root=new T.Group()
  root.name='Expeditionsfahrer'
  const trunk=makePart(mat,'Jacke',coat),head=makePart(mat,'Helm',helmet)
  trunk.scale.y=1.068
  head.scale.y=1/1.068
  const hands=makePart(mat,'Handschuhe',gloves)
  const sleeves=makePart(mat,'Oberarm',upper),cuffs=makePart(mat,'Unterarm',lower)
  trunk.add(head);bars.add(hands)
  root.add(trunk,makePart(mat,'Stiefel und Beine',legs))
  const limbs=sides.map(s=>{
    const arm=sleeves.clone(),forearm=cuffs.clone()
    root.add(arm,forearm)
    return {arm,forearm,s}
  })
  const tmp=v3(),shoulder=v3(),elbow=v3(),wrist=v3(),reach=v3(),bend=v3()
  function place(mesh,a,b){
    mesh.position.copy(a);tmp.subVectors(b,a)
    mesh.scale.z=tmp.length()
    mesh.quaternion.setFromUnitVectors(axis,tmp.normalize())
  }
  function update(time,speed,steer,rider,lean){
    hands.visible=root.visible=!!rider
    if(!rider)return
    const moving=clamp(abs(speed)/13),breath=sin(time*2.7),vibration=moving*sin(time*15)
    trunk.position.set(0,.923+.004*breath+.005*vibration,-.17)
    trunk.rotation.set(.15*moving+.016*breath-.009*vibration,.315*steer,lean,'YXZ')
    head.position.set(0,.671,.211)
    head.rotation.set(-.05-.121*moving+.019*breath-.021*vibration,.625*steer+.066*sin(time*1.1),-.48*lean,'YXZ')
    trunk.updateMatrix();bars.updateMatrix()
    for(const {arm,forearm,s} of limbs){
      shoulder.set(.192*s,.41,.13).applyMatrix4(trunk.matrix)
      wrist.set(.339*s,.065,-.124).applyMatrix4(bars.matrix)
      reach.subVectors(wrist,shoulder)
      const length=reach.length()
      reach.normalize()
      bend.set(.674*s,-.682,-.448)
      bend.addScaledVector(reach,-bend.dot(reach)).normalize()
      // Two-link arm IK keeps both hands fixed on the grips during turns.
      const distance=(.309**2-.303**2+length**2)/(2*Math.max(length,.001))
      const lift=Math.sqrt(Math.max(.0005,.309**2-distance**2))
      elbow.copy(shoulder).addScaledVector(reach,distance).addScaledVector(bend,lift)
      place(arm,shoulder,elbow);place(forearm,elbow,wrist)
    }
  }
  return {root,update}
}
