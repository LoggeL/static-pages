import * as T from 'three'
import {makePart,quadPaint,paint} from './quad-paint.js'
import {makeRider} from './quad-rider.js'
import {v3,PI,TAU} from './math.js'

const {yellow,gold,orange,cream,black,deep,iron,shine,steel,copper,rubber,lug,mud,nappa,lamp,red,orangeLamp,visor,pack,olive,pale,dial}=paint
const {cos,sin,abs}=Math,H=PI*.5,sides=[1,-1]
const radius=.344,track=.484,base=.69,Z=v3(0,0,1)
function tyre({local,link,loft,box,disk,ring,ball,pipe,rod,bar,add}){
  const profile=[
    [.171,-.108],[.177,-.138],[.218,-.148],[.266,-.139],[.292,-.125],[.305,-.105],
    [.312,-.084],[.314,0],[.312,.084],[.305,.105],[.292,.125],[.266,.139],[.218,.148],[.177,.138],[.171,.108]
  ]
  add(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48).rotateZ(-H),rubber)
  for(const s of sides){
    ring(lug,[.143*s,0,0,0,H],.219,.004,34,4)
    ring(lug,[.135*s,0,0,0,H],.267,.005,34,4)
    for(let i=0;i<19;i++)local([0,0,0,i/19*TAU],()=>{
      // Asymmetric, interlocking tread extends up the sidewall.
      box(i%5===1?lug:rubber,[s*.059,.324,.004,.014,-.386*s,-s*.071],[.121,.036,.053],.006)
      box(lug,[s*.107,.301,-.016,-.05,-.09*s,-.61*s],[.064,.041,.067])
      box(i%5===3?mud:lug,[s*.135,.268,-.006,.416,0,-.309*s],[.025,.049,.043])
      box(lug,[s*.145,.235,0,.346,0,-.11*s],[.011,.033,.02])
      box(lug,[s*.029,.314,.048,.15,.22*s,0],[.049,.025,.041])
    })
  }
  disk(black,[0,0,0,0,H],.17,.217,32)
  disk(deep,[.111,0,0,0,H],.163,.015,32)
  ring(iron,[.13,0,0,0,H],.163,.015,36)
  ring(yellow,[.143,0,0,0,H],.158,.006,36)
  ring(black,[.142,0,0,0,H],.143,.007,36)
  disk(iron,[.132,0,0,0,H],.064,.046,16)
  disk(deep,[.157,0,0,0,H],.044,.022,10,.037)
  disk(steel,[.168,0,0,0,H],.028,.002,10)
  disk(black,[.17,0,0,0,H],.024,.003,10)
  for(let i=0;i<6;i++)local([0,0,0,i*TAU/6],()=>{
    for(const s of sides){
      box(iron,[.135,.098,.022*s,.286*s,0,-.122],[.032,.111,.023],.004)
      box(steel,[.151,.106,.024*s,.286*s,0,-.122],[.006,.087,.011])
      disk(shine,[.148,.168,s*.028,0,H],.006,.008,6)
    }
    disk(shine,[.156,.052,0,0,H],.009,.013,6)
    box(iron,[.143,.211,.007,.28],[.006,.01,.054])
  })
  disk(black,[-.14,0,0,0,H],.074,.12,12)
}
function shock({disk,pipe,ring}){
  disk(steel,[0,0,.56],.016,.86,10)
  disk(black,[0,0,.665],.036,.607,14,.031)
  disk(yellow,[0,0,.824],.039,.111,14)
  disk(black,[0,0,.146],.042,.05,12)
  const helix=[]
  for(let i=0;i<=72;i++){
    const a=TAU*i/9
    helix.push([.037*cos(a),.037*sin(a),.163+.625*i/72])
  }
  pipe(orange,helix,.0079,82,6)
  ring(iron,[0,0,.767],.039,.007,14)
}
function suspension({rod,pipe,box,disk}){
  for(const z of [-1,1]){
    rod(iron,[.139,.301,.157*z],[.417,.315,0],.021)
    rod(black,[.138,.429,.113*z],[.41,.379,0],.019)
  }
  box(black,[.396,.342,0],[.053,.121,.093],.014)
  disk(black,[.22,.326,0,0,H],.029,.243,10)
}
function deck(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add}=a
  loft(black,[[-.959,0,.416,.388,.128],[-.877,0,.391,.51,.157],[-.544,0,.36,.484,.182],
    [-.314,0,.319,.422,.156],[.389,0,.319,.433,.156],[.824,0,.379,.497,.195],[.983,0,.473,.468,.101]])
  box(iron,[0,.246,.024],[.409,.049,.794],.012)
  box(deep,[0,.553,-.007],[.476,.412,1.367],.041)
  loft(iron,[[-.37,0,.439,.321,.288],[-.286,0,.471,.414,.342],[.246,0,.476,.442,.307],[.414,0,.538,.381,.267]])
  for(const s of sides){
    pipe(black,[[s*.21,.38,-.742],[s*.251,.332,-.334],[s*.239,.311,.143],[s*.207,.421,.737]],.029)
    pipe(black,[[s*.241,.361,-.256],[s*.232,.59,-.355],[s*.227,.704,-.382],[s*.2,.787,.366]],.026)
    pipe(steel,[[s*.263,.451,-.218],[s*.246,.519,-.391],[s*.213,.569,-.5],[s*.159,.598,-.847]],.027)
    disk(iron,[s*.232,.473,-.007,0,H],.146,.092,18)
    disk(steel,[s*.276,.473,-.007,0,H],.122,.017,18)
    disk(black,[s*.293,.473,-.007,0,H],.091,.033,18)
    for(let i=0;i<8;i++){
      const angle=TAU*i/8
      disk(deep,[s*.288,.473+.109*sin(angle),-.007+.109*cos(angle),0,H],.011,.012,6)
      box(iron,[s*.241,.464+.027*i,.217],[.063,.014,.141])
    }
    const floor=[[s*.469,.686,-.348],[s*.466,.381,-.243],[s*.455,.335,-.178],[s*.455,.334,.178],[s*.466,.375,.235],[s*.491,.724,.357]]
    pipe(black,floor,.03,18,8)
    box(black,[s*.367,.339,.006],[.266,.055,.475],.022)
    for(let i=-4;i<=4;i++)box(iron,[s*.382,.369,.05*i],[.19,.015,.022])
    for(const f of sides){
      box(rubber,[s*.419,.534,.303*f,-f*.335],[.343,.441,.047],.014)
      box(black,[s*.421,.523,.296*f,-f*.335],[.333,.049,.093],.009)
    }
  }
  loft(black,[[-.87,0,.661,.633,.219],[-.455,0,.718,.523,.302],[-.16,0,.719,.418,.239],[.147,0,.727,.407,.286],
    [.32,0,.797,.446,.306],[.527,0,.771,.592,.285],[.93,0,.681,.602,.263]])
  loft(yellow,[[-.565,0,.701,.582,.122],[-.304,0,.713,.418,.144],[-.142,0,.683,.411,.109],
    [.048,0,.71,.448,.188],[.272,0,.806,.497,.298],[.401,0,.863,.51,.279],[.618,0,.852,.601,.226],[.934,0,.781,.679,.191],[1.046,0,.72,.528,.116]])
  loft(rubber,[[-.638,0,.881,.38,.081],[-.552,0,.879,.462,.153],[-.39,0,.844,.464,.143],
    [-.185,0,.82,.39,.13],[.026,0,.821,.33,.13],[.14,0,.862,.298,.118],[.286,0,.938,.261,.067]],20,.49)
  for(let i=0;i<7;i++)box(nappa,[0,.886-i*.001,-.17+i*.035],[.274,.019,.021],.006)
  for(const s of sides){
    pipe(gold,[[.207*s,.874,-.527],[.204*s,.84,-.38],[.185*s,.819,-.197],[.156*s,.821,.013],[.122*s,.889,.159]],.008)
    box(deep,[.249*s,.739,.289,-.318,0,0],[.037,.139,.262],.012)
    for(let i=-2;i<=2;i++)box(iron,[.269*s,.74+i*.014,.289+i*.036,.457],[.012,.077,.014])
    bar(iron,[.258*s,.604,.159],[.239*s,.721,.414],.049,.033,.011)
    tag(1,[s*.256,.847,.304,-.14,s*H,-s*.287],.212,.055)
  }
  // Separate shaped fenders. An inset ABS lip follows each wheel arch.
  for(const s of sides)for(const d of sides){
    const arch=[ [.239,.571,.355,.338,.081],[.281,.703,.391,.425,.091],[.37,.805,.413,.462,.102],
      [.514,.852,.413,.477,.123],[.74,.866,.419,.483,.141],[.913,.843,.425,.437,.131],[1.017,.797,.426,.315,.095],[1.044,.731,.427,.25,.082]]
    const back=d<0
    const rows=arch.map(([z,y,x,w,h])=>[d*z,s*x,y+(back?.015:0),w,h])
    if(back)rows.reverse()
    loft(black,rows.map(([z,x,y,w,h])=>[z,x,y-.058,w+.037,h*.72]))
    loft(yellow,rows.map(([z,x,y,w,h])=>[z,x,y,w,h,.378]))
    const ridge=arch.slice(2,7).map(([z,y,x,w,h])=>[(x+w*.43)*s,y+h*.37+(back?.015:0),d*z])
    pipe(gold,ridge,.012)
    const wing=rows.slice(2,6).map(([z,x,y,w,h])=>[z,s*(abs(x)+w*.481),y+.003,.029,.035])
    loft(deep,wing,8)
    for(const i of [0,1,2]){
      const z=(.573+i*.045)*d
      box(i===2?cream:orange,[s*(.657+.001*i),.858+.003*i+(back?.015:0),z,-.361*d],[.014,.042,.022])
    }
    box(rubber,[s*.464,.584,d*.999,d*.219],[.28,.302,.027],.006)
    box(iron,[s*.464,.481,d*1.03,d*.219],[.26,.024,.02])
    for(const i of [-1,1])disk(steel,[s*.464+i*.108,.483,d*1.044],.009,.012,6)
  }
  front(a);back(a)
}
function rack({pipe,box,disk,rod},z,y,w,d){
  const half=w*.5,h=d*.5,r=.081
  pipe(black,[[-half+r,y,z-h],[half-r,y,z-h],[half,y,z-h+r],[half,y,z+h-r],[half-r,y,z+h],[-half+r,y,z+h],[-half,y,z+h-r],[-half,y,z-h+r],[-half+r,y,z-h]],.022,44)
  for(const s of sides)for(const f of sides){
    rod(iron,[s*half*.57,y-.09,z+f*h*.76],[s*half*.665,y,z+f*h],.024)
    disk(steel,[s*half*.665,y+.019,z+f*h,H],.012,.013,6)
  }
  for(const i of [-2,-1,0,1,2])box(black,[i*w*.154,y,z],[.049,.033,d],.007)
  for(const i of [-1,0,1])box(black,[0,y-.014,z+i*d*.299],[w,.028,.052],.008)
}
function front(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add}=a
  rack(a,.801,.984,1.043,.327)
  // Vented front mask, wraparound lights and a tubular bumper.
  loft(deep,[[.822,0,.603,.616,.502],[.965,0,.638,.616,.451],[1.046,0,.641,.542,.343],[1.075,0,.616,.331,.223]])
  box(iron,[0,.662,1.044],[.407,.227,.072],.024)
  box(deep,[0,.65,1.074],[.373,.215,.041],.015)
  for(let i=-3;i<=3;i++)box(iron,[0,.649+.026*i,1.097,-.203],[.32-Math.abs(i)*.031,.011,.021])
  for(let i=-1;i<=1;i++)box(black,[i*.071,.66,1.106],[.015,.187,.016])
  for(const s of sides){
    local([s*.359,.756,1.031,0,s*.197,s*.216],()=>{
      box(black,[0,0,0],[.333,.145,.116],.029)
      box(steel,[0,0,.052],[.294,.112,.032],.014)
      box(deep,[0,0,.069],[.284,.094,.015],.006)
      for(const x of [-.066,0,.066]){
        disk(iron,[x,0,.08],.032,.023,13)
        disk(lamp,[x,0,.092],.023,.008,13)
        ring(shine,[x,0,.096],.026,.004,12,4)
      }
      box(lamp,[0,.043,.081],[.232,.013,.012])
      box(orangeLamp,[s*.125,0,.08],[.02,.079,.014])
    })
    pipe(black,[[s*.21,.362,.683],[s*.23,.443,.982],[s*.21,.511,1.096],[s*.238,.666,1.108],[s*.426,.651,1.093],[s*.533,.585,1.019],[s*.54,.539,1.003]],.025,23)
    rod(iron,[s*.146,.51,1.085],[s*.254,.638,1.11],.014)
    disk(steel,[s*.124,.481,1.094],.013,.018,6)
    box(iron,[s*.101,.418,1.031,-.376],[.041,.121,.046])
    pipe(orange,[[s*.102,.436,1.035],[s*.107,.408,1.061],[s*.118,.42,1.109],[s*.114,.445,1.062],[s*.106,.447,1.037]],.012,19)
  }
  box(iron,[0,.487,1.067],[.333,.088,.049],.017)
  box(black,[0,.487,1.097],[.181,.037,.021],.008)
  rod(black,[-.246,.53,1.106],[.246,.53,1.106],.026)
  tag(0,[0,.808,1.058,-.555],.201,.05)
  for(const s of sides){
    box(black,[s*.131,.932,.547,.31,s*.02],[.037,.028,.389],.009)
    box(orange,[s*.142,.92,.748,.17],[.019,.028,.159])
  }
}
function back(a){
  const {local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add}=a
  rack(a,-.808,.979,1.089,.451)
  box(deep,[0,.658,-.846],[.578,.308,.346],.046)
  box(black,[0,.735,-1.013],[.906,.153,.083],.029)
  box(iron,[0,.621,-1.054,.185],[.292,.117,.045],.016)
  tag(3,[0,.623,-1.078,-.186,PI],.253,.065)
  for(const s of sides){
    box(black,[s*.362,.756,-1.041,-.028,s*-.076,-s*.104],[.305,.148,.086],.022)
    box(red,[s*.352,.754,-1.087,-.048,s*-.076,-s*.124],[.23,.085,.036],.014)
    for(const i of [-1,0,1])box(deep,[s*.287+i*.035,.753,-1.105],[.009,.103,.015])
    box(orangeLamp,[s*.492,.75,-1.078],[.036,.08,.019],.007)
    pipe(black,[[s*.083,.307,-.603],[s*.12,.397,-.961],[s*.24,.468,-1.071],[s*.366,.526,-1.064],[s*.449,.569,-1.037],[s*.477,.755,-.947]],.025)
    box(iron,[s*.132,.451,-.785],[.088,.132,.401],.016)
    box(black,[s*.176,.59,-.889,.14],[.067,.257,.153],.02)
  }
  rod(black,[-.313,.493,-1.075],[.313,.493,-1.075],.027)
  box(iron,[0,.372,-.953],[.105,.077,.279],.009)
  disk(copper,[0,.417,-1.07,H],.017,.061,10)
  ball(steel,[0,.448,-1.067],[.03,.026,.03],12)
  local([-.222,.604,-.873,-.157,PI],()=>{
    disk(iron,[0,0,0],.073,.367,15)
    disk(steel,[0,0,.181],.084,.072,15,.063)
    disk(deep,[0,0,.219],.051,.053,15)
    ring(iron,[0,0,.246],.048,.005)
  })
  // Weather-sealed survey case and two separately lashed rolls.
  box(black,[0,1.085,-.817],[.696,.177,.343],.029)
  box(iron,[0,1.183,-.813],[.712,.071,.357],.019)
  box(deep,[0,1.161,-.817],[.716,.029,.358],.009)
  box(olive,[0,1.211,-.81],[.644,.033,.279],.013)
  tag(2,[0,1.088,-.991,0,PI],.258,.065)
  for(const s of sides){
    const x=s*.272
    box(deep,[x,1.096,-1.001],[.077,.129,.027],.01)
    box(steel,[x,1.1,-1.022],[.044,.076,.022],.008)
    box(black,[x,1.087,-1.036],[.022,.038,.007])
    box(black,[s*.199,1.227,-.814],[.041,.019,.334],.004)
    box(gold,[s*.199,1.111,-.997],[.039,.228,.015],.006)
    box(gold,[s*.199,1.221,-.817],[.039,.026,.363],.007)
    box(gold,[s*.199,1.111,-.635],[.039,.225,.015],.006)
    box(deep,[s*.199,1.171,-1.012],[.051,.038,.022],.006)
    disk(s>0?pack:olive,[s*.449,1.084,-.804],.092,.37,12)
    for(const i of [-1,1])disk(black,[s*.449,1.084,-.804+i*.115],.094,.04,12)
    for(const r of [.037,.061,.084])ring(s>0?copper:olive,[s*.449,1.084,-.991],r,.005,15,4)
    box(iron,[s*.087,1.09,-.606],[.044,.104,.047],.01)
  }
}
function steering({local,link,loft,box,disk,ring,ball,pipe,rod,bar,tag,add}){
  disk(iron,[0,-.074,.042,H+.319],.049,.224,14)
  pipe(iron,[[-.398,.044,-.102],[-.261,.044,-.082],[-.14,.043,-.032],[-.065,-.028,.002],[0,-.03,.002],[.065,-.028,.002],[.14,.043,-.032],[.261,.044,-.082],[.398,.044,-.102]],.021,30)
  for(const s of sides){
    rod(rubber,[s*.262,.044,-.082],[s*.421,.044,-.106],.025)
    disk(yellow,[s*.418,.044,-.105,0,H],.027,.023,10)
    box(black,[s*.241,.048,-.073],[.057,.069,.066],.014)
    box(red,[s*.238,.063,-.103],[.029,.026,.011])
    pipe(steel,[[s*.223,.05,-.068],[s*.247,.038,-.014],[s*.359,.033,-.027],[s*.387,.033,-.024]],.008)
    pipe(rubber,[[s*.272,.048,-.054],[s*.227,.023,.042],[s*.118,-.076,.123],[s*.091,-.193,.114]],.007)
    bar(iron,[s*.229,.048,-.072],[s*.313,.224,.029],.017,.014)
    local([s*.335,.238,.035,-.086,s*.185,s*.174],()=>{
      box(black,[0,0,0],[.129,.087,.038],.017)
      box(steel,[0,0,-.021],[.108,.066,.015],.007)
    })
  }
  box(black,[0,.044,.035,-.524],[.298,.162,.137],.027)
  local([0,.055,-.035,.518],()=>{
    box(deep,[0,0,0],[.265,.137,.036],.014)
    for(const s of sides){
      disk(iron,[s*.085,0,-.032],.047,.015,16)
      disk(deep,[s*.085,0,-.046],.041,.019,16)
      box(orange,[s*.086,.008,-.057,0,0,-.547],[.005,.047,.005])
      for(let j=0;j<=9;j++){
        const a=-.56+j*.449
        box(pale,[s*.085+.034*cos(a),.034*sin(a),-.057],[.005,.005,.004])
      }
    }
    box(dial,[0,0,-.026],[.059,.037,.01])
  })
}
// A single interpolated receiver hugs the four independent contact points.
// The inner shadows stay legible in the low setting without shadow maps.
function contacts(){
  const heights=new T.Vector4()
  const mat=new T.ShaderMaterial({
    uniforms:{heights:{value:heights}},transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      varying vec2 offset;
      uniform vec4 heights;
      void main(){
        offset=position.xz;
        vec2 t=clamp(.5+.5*offset/vec2(.484,.69),0.,1.);
        float rise=mix(mix(heights.w,heights.z,t.x),mix(heights.y,heights.x,t.x),t.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,.024+rise,position.z,1.);
      }`,
    fragmentShader:`
      varying vec2 offset;
      void main(){
        vec2 p=abs(offset);
        float r=length((p-vec2(.484,.69))*vec2(1.,.912));
        float wheel=.86*(1.-smoothstep(.059,.321,r));
        float body=.54*(1.-smoothstep(.254,1.08,length(p*vec2(1.23,.854))));
        gl_FragColor=vec4(.006,.005,.004,body+wheel*(1.-body));
        #include <colorspace_fragment>
      }`
  })
  const shadow=new T.Mesh(new T.PlaneGeometry(1.84,2.54,10,14).rotateX(-H),mat)
  shadow.name='Reifenkontakt'
  return {shadow,heights}
}

// The root follows the terrain at the origin. Wheel travel is applied in
// this local frame, preserving independent steer, spin and shock travel.
export function makeQuad(env={}){
  const root=new T.Group()
  root.name='Expeditionsquad X4'
  const lamps=v3(),mat=quadPaint(env,lamps)
  const frame=makePart(mat,'Fahrwerk',deck)
  frame.scale.x=.943
  const bars=makePart(mat,'Lenker',steering)
  bars.position.set(0,1.067,.356)
  const {shadow,heights}=contacts()
  root.add(frame,bars,shadow)
  const driver=makeRider(mat,bars)
  root.add(driver.root)
  const tyreMesh=makePart(mat,'Räder',tyre)
  const strutMesh=makePart(mat,'Federung',shock)
  const wishMesh=makePart(mat,'Querlenker',suspension)
  const tires=[]
  const tmp=v3()
  for(const z of sides)for(const s of sides){
    const mount=new T.Group()
    const wheel=tyreMesh.clone(),strut=strutMesh.clone(),wish=wishMesh.clone()
    mount.add(wheel)
    root.add(mount,strut,wish)
    const top=v3(.194*s,.675,base*z+.018*z)
    mount.position.set(s*track,radius,z*base)
    wish.position.z=z*base
    wish.scale.x=s
    tires.push({mount,wheel,strut,top,wish,s,z})
  }
  function update({time=0,speed=0,steer=0,spin=0,rider=false,braking=false,night=0,lean=0,travel}={}){
    lamps.set(Number(rider),Number(rider)*night,Number(braking))
    bars.rotation.y=steer
    for(let i=0;i<4;i++){
      const {mount,wheel,strut,top,wish,s,z}=tires[i]
      const dy=travel?.[i]??0
      heights.setComponent(i,dy)
      mount.position.y=radius+dy
      mount.rotation.y=(z>0?steer:0)+(s<0?PI:0)
      wheel.rotation.x=spin*s
      strut.position.set(s*.393,.328+dy,base*z)
      tmp.subVectors(top,strut.position)
      strut.scale.z=tmp.length()
      strut.quaternion.setFromUnitVectors(Z,tmp.normalize())
      const a=s*Math.atan2(dy,.279)
      wish.rotation.z=a
      wish.position.x=s*.139*(1-cos(a))+.345*sin(a)
      wish.position.y=.345*(1-cos(a))-s*.139*sin(a)
    }
    driver.update(time,speed,steer,rider,lean)
  }
  update()
  return {root,update}
}
