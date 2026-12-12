import * as T from 'three'
import {ids,species} from './species.js'
import {el,icon,brand} from './symbols.js'
import {createDinosaur,dinosaurMaterial,pose} from './dinosaurs.js'
import {gpu,loading,fail,fullscreen,portraits,cameraControl} from './platform.js'
import {clamp,smooth,fmt,v3,col,PI,TAU,sphereTexture} from './math.js'
import {createLens} from './lens.js'
import {comparison} from './comparison.js'

const motionList=[['idle','Ruhe',10],['eat','Fressen',8],['walk','Gehen',6],['run','Rennen',5],['call','Rufen',4],['attack','Angriff',3.65],['fall','Erlegt',4.25]]
const swimLabels={walk:'Schwimmen',run:'Flucht'}
const defaultView={
  hypsi:{snout:.18,detail:2.29},
  brachio:{angle:.324,tilt:.109},
  plesio:{angle:.61,tilt:.451,snout:.28,detail:1.8},
  mosa:{angle:.44,tilt:.29,snout:1.04,detail:5.7}
}
// Preserve the familiar number keys while automatically appending new species.
const featured=['rex','tri','raptor','stego','brachio','spino','para','hypsi','plesio','mosa']
const order=[...new Set([...featured,...ids])].filter(id=>ids.includes(id))
const hint={
  hypsi:'Achte auf den schlanken Schwanz. Beim Beschleunigen gleicht er die schnellen Schritte auf den Hinterbeinen aus.',
  tri:'Beobachte die Nüstern beim Atmen. Vor dem Ansturm senkt der Triceratops seinen Schild und richtet die Hörner nach vorn.',
  rex:'Achte beim Brüllen auf den Unterkiefer und die bewegliche Kehlhaut. Der Schwanz hält den schweren Kopf im Gleichgewicht.',
  raptor:'Die gefiederten Arme öffnen sich im Sprung. Dreh das Modell zur Seite, um die gebogene Klaue am Fuß zu sehen.',
  para:'Beim Rufen hebt der Parasaurolophus den Kopf. Von der Seite siehst du die Form des langen Knochenkamms.',
  stego:'Der Stegosaurus dreht dem Gegner die Flanke zu und holt mit dem stacheligen Schwanz weit aus.',
  brachio:'Die Halsgelenke bewegen sich nacheinander. Achte beim Gehen darauf, wie sich das Gewicht zwischen den vier Füßen verlagert.',
  spino:'In der Seitenansicht erkennst du die einzelnen Rippen des Rückensegels. Beim Angriff schnellt der lange Kiefer vor.',
  plesio:'Schau von oben auf die vier Flossen. Die vorderen schlagen etwas früher als die hinteren.',
  mosa:'Die Schwanzflosse schlägt seitlich aus. Achte beim Beschleunigen darauf, wie die Bewegung den ganzen Schwanz erfasst.'
}
const joints={
  torso:'Rumpf',neck:'Halsansatz',cervical:'Hals',hyCervix:'Hals',head:'Kopf',jaw:'Unterkiefer',
  tail:'Schwanzansatz',tip:'Schwanzmitte',end:'Schwanzende',tailWhip:'Schwanzspitze',stegoWhip:'Schwanzstacheln',
  fin:'Schwanzflosse',fan:'Federfächer',crown:'Federhaube',arm:'Schulter',elbow:'Ellenbogen',wrist:'Handgelenk',
  hand:'Hand',fingers:'Finger',sickle:'Sichelkralle',eye:'Auge',stegoEye:'Auge',gaze:'Blick',iris:'Iris',
  rim:'Unterlid',lower:'Unterlid',lid:'Oberlid',naris:'Nasenloch',nostril:'Nasenloch',stegoNose:'Nasenloch',
  gular:'Kehlhaut',throat:'Kehle',ribs:'Brustkorb',stegoRibs:'Brustkorb',chest:'Brustkorb',hyBreath:'Brustkorb',
  lungs:'Brustkorb',tongue:'Zunge',tongueTip:'Zungenspitze',hyTongue:'Zunge',upperLid:'Oberlid',lowerLid:'Unterlid',
  mosaChest:'Brustkorb',mosaThroat:'Kehle',mosaFluke:'Schwanzflosse',mosaLower:'Untere Flossenspitze',mosaUpper:'Obere Flossenspitze'
}
function jointLabel(name,aquatic){
  const leg=/^([bf])([lr])(hip|knee|ankle|toes|digit(\d))$/.exec(name)
  if(leg){
    const front=leg[1]==='f'
    const part=aquatic?
      {hip:'Flossenansatz',knee:'Flossengelenk',ankle:'Flossenblatt',toes:'Flossenspitze'}:
      {hip:front?'Schulter':'Hüfte',knee:front?'Ellenbogen':'Knie',ankle:front?'Handgelenk':'Fußgelenk',toes:front?'Finger':'Zehen'}
    return [part[leg[3]]||'Zehe '+(Number(leg[4])+1),(front?'Vorne ':'Hinten ')+(leg[2]==='l'?'links':'rechts')]
  }
  if(/^cervical\d+$/.test(name))return ['Halsgelenk '+name.slice(8),'Hals']
  const side=name.endsWith('L')?'Links':name.endsWith('R')?'Rechts':''
  const code=side?name.slice(0,-1):name
  return [joints[code]||code,side]
}
function button(id,key,name){return `<button class="square" id="${id}" title="${name}" aria-label="${name}">${icon(key)}</button>`}
const urlKind=location.hash.slice(1)
let kind=order.includes(urlKind)?urlKind:order[0]
el('app').innerHTML=`
<header>${brand}<div class="rule"></div>
<nav id="views" aria-label="Ansicht">
  <button id="solo" aria-controls="gallery" aria-pressed="true">${icon('orbit')}<span><span class="longTitle">Arten in </span>3D</span></button>
  <button id="compare" aria-controls="comparison" aria-pressed="false">
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h20v12H2zM6 6v5m4-5v3m4-3v5m4-5v3"/></svg>
    <span>Größenvergleich</span>
  </button>
</nav><div class="spacer"></div>
<a id="gameLink" href="Urspur.html" aria-label="Zum Spiel">${icon('mountain')}<span>Zum Spiel</span>${icon('right',17)}</a>${button('full','full','Vollbild')}</header>
<section id="comparison" aria-label="Größenvergleich der ${order.length} Spielmodelle" hidden>
  <div id="compareStage">
    <canvas id="measure" aria-label="Länge und Höhe der ${order.length} Arten im selben Maßstab. Der Mensch ist 1,80 m groß."></canvas>
    <div id="targets"></div>
    ${button('saveComparison','save','Größenvergleich als PNG speichern')}
  </div>
</section>
<div id="gallery">
  <nav id="collection" aria-label="Dinosaurier und Meeresreptilien">
    <div class="caption"><small>Arten</small><span>${String(order.length).padStart(2,'0')}</span></div>
    <div id="list">${order.map((id,i)=>`<button data-id="${id}" title="${species[id].name}"><span class="silhouette"><img alt="" id="thumb-${id}"/></span><span>${species[id].short}</span></button>`).join('')}</div>
  </nav>
  <div id="main">
    <section id="stage">
      <canvas id="model" aria-label="Drehbares 3D-Modell"></canvas>
      <div id="jointTip" hidden><span aria-live="polite"></span></div>
      <div id="about">
        <small class="kicker" id="type"></small><h1></h1>
        <div id="subheading"></div>
      </div>
      <div class="top-tools">
        <button id="skeleton" title="Gelenke einblenden" aria-label="Gelenke anzeigen" aria-pressed="false">${icon('rig')}<span>Rig</span></button>
        <button id="rare" title="Helle Variante" aria-label="Helle Variante" aria-pressed="false">${icon('skin')}<span>Selten</span></button>
        ${button('photo','camera','Aktuelle Ansicht als PNG speichern')}
      </div>
      <div id="tools">
        ${button('head','eye','Kopf im Detail')}${button('zoomIn','plus','Vergrößern')}${button('zoomOut','minus','Verkleinern')}${button('home','back','Ansicht zurücksetzen')}${button('orbit','spin','Automatisch drehen')}
      </div>
      <div id="foot">
        <span id="spec"></span>
        <span class="mouse normalHelp">${icon('orbit',17)} Ziehen zum Drehen <i></i> Rad zum Zoomen <i></i> Rechts ziehen zum Verschieben</span>
        <span class="mouse rigHelp">${icon('rig',17)} Punkt wählen <i></i> Mit ↑ und ↓ durch die Gelenke wechseln</span>
      </div>
    </section>
    <div id="animationbar">
      <div class="tabs">${motionList.map(([k,label])=>`<button data-move="${k}">${label}</button>`).join('')}</div>
      <div id="timeline">
        ${button('play','pause','Pause oder Wiedergabe (Leertaste)')}
        <input type="range" min="0" max="1000" id="scrub" aria-label="Animationszeit" value="0">
        <span id="time">0,0 s</span>
        <button id="fallSide" aria-label="Fallrichtung wechseln" title="Fallrichtung wechseln" hidden>${icon('loop',17)}<span>Seite wechseln</span></button>
        <select id="speed" aria-label="Wiedergabetempo"><option value=".2">0,2 ×</option><option value=".5">0,5 ×</option><option value="1" selected>1,0 ×</option><option value="1.5">1,5 ×</option></select>
      </div>
    </div>
  </div>
</div>`
async function init(){
  const canvas=el('model'),renderer=gpu(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.028,350)
  const env={time:{value:0},daylight:{value:.86},quality:2,sunDir:v3(1,1,1).normalize(),decorate(m,k,hook){m.onBeforeCompile=hook;m.customProgramCacheKey=()=>k}}
  const render=createLens(renderer,camera,env)
  const material=dinosaurMaterial(env)
  const hemi=new T.HemisphereLight(0xddedf5,0xc3ac8f,1.36)
  const key=new T.DirectionalLight(0xffe6c6,3.54)
  key.position.set(13,17,11);key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  key.shadow.bias=-.00015;key.shadow.normalBias=.021
  const rim=new T.DirectionalLight(0xbde9ff,4.52);rim.position.set(-5.3,5.4,-3.6)
  const soft=new T.DirectionalLight(0xffbf94,.64);soft.position.set(3.2,3.8,-7.2)
  scene.add(key,key.target,rim,hemi,soft)
  scene.background=col(0x1e3338)
  const stageU={radius:{value:10},centre:{value:v3()},underwater:{value:false},clock:env.time}
  const floor=new T.Mesh(new T.PlaneGeometry(450,450).rotateX(-PI*.5),new T.MeshStandardMaterial({roughness:.7,metalness:.05,color:0x2d3e40}))
  floor.receiveShadow=true
  floor.material.onBeforeCompile=shader=>{
    shader.uniforms.unit=stageU.radius;shader.uniforms.center3=stageU.centre
    shader.uniforms.underwater=stageU.underwater;shader.uniforms.studioClock=stageU.clock
    shader.vertexShader='varying vec3 vStage;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vStage=position;')
    shader.fragmentShader='varying vec3 vStage; uniform float unit,studioClock; uniform bool underwater; uniform vec3 center3;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uv=(vStage.xz-center3.xz)/unit;
      float radius=length(uv);
      vec2 g=abs(fract(vStage.xz+.5)-.5)/max(fwidth(vStage.xz),vec2(.0001));
      float grid=1.-min(min(g.x,g.y),1.);
      float stripe=1.-smoothstep(.0,.0021+fwidth(radius),abs(radius-.532));
      float mark=step(.73,cos(atan(uv.x,uv.y)*72.))*smoothstep(.535,.541,radius)*(1.-smoothstep(.548,.552,radius));
      float jitter=fract(sin(dot(floor(vStage.xz*177.),vec2(12.58,4.28)))*3489.834)-.5;
      vec3 dark=vec3(.006,.021,.023);
      outgoingLight*=.95+.13*grid+.034*jitter;
      if(underwater){
        // Bright folds where the projected wave field compresses the light.
        // The studio clock also stops when pausing or scrubbing the pose.
        float t=studioClock*.47;
        vec2 p=uv*36.;
        p+=.77*vec2(sin(.68*p.y+t)+.7*cos(.59*p.x-.29*p.y-t),
                    cos(.51*p.x-t)+.6*sin(.62*p.y+.34*p.x+t));
        vec3 w=cos(vec3(p.x+.41*t,p.y-.58*t,.74*(p.x-p.y)+.79*t));
        w+=.16*cos(1.68*vec3(p.y-p.x,p.y+p.x,1.3*p.x+.47*p.y)-t);
        float d=abs((1.-w.x-.41*w.z)*(1.-w.y-.41*w.z)-.1681*w.z*w.z);
        float blur=min(1.,fwidth(d));
        float caustic=(1.-smoothstep(.0,.21+.38*blur,d))/(1.+1.8*blur);
        outgoingLight*=vec3(.33,.74,.92)*(.78+.46*caustic+.056*(w.x+w.y));
        dark=vec3(.003,.026,.037);
      }
      outgoingLight=mix(outgoingLight,dark,smoothstep(.22,1.16,radius));
      outgoingLight+=vec3(.16,.196,.183)*(.73*stripe+.34*mark);
      #include <opaque_fragment>
    `)
  }
  scene.add(floor)
  const dome=new T.Mesh(new T.SphereGeometry(160,28,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{underwater:stageU.underwater},
    vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP; uniform bool underwater;
    void main(){
      vec3 dir=normalize(vP);float e=smoothstep(.0,.46,dir.y);
      vec3 light=underwater ? mix(vec3(.003,.026,.037),vec3(.007,.062,.082),e)
                            : mix(vec3(.006,.021,.023),vec3(.002,.006,.009),e);
      gl_FragColor=vec4(light,1.);
    }`}))
  scene.add(dome)
  const disc=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-PI*.5),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.83,map:sphereTexture(1.6),depthWrite:false}))
  scene.add(disc)
  let seek=true,bodyClock=0,d,animal,helper,dots,lines,zoom=1,axis=.484,vertical=.162,t=0,run=true,move=0,rig=false,spin=false,rare=false,head=false,R=1,H=1,ctr=v3(),pan=v3(),scale=1
  let bind,initial,fallSide=-1
  let joint=-1,pinned=false,tap=null
  const tip=el('jointTip'),point=v3()
  function chooseJoint(index,hold=false){
    pinned=hold&&index>=0
    if(index===joint)return
    joint=index
    if(joint<0){tip.hidden=true;return}
    const [label,part]=jointLabel(d.mesh.skeleton.bones[joint].name,d.spec.aquatic)
    tip.firstElementChild.textContent=label+(part?' · '+part:'')
  }
  function projectJoint(index){
    point.setFromMatrixPosition(d.mesh.skeleton.bones[index].matrixWorld).project(camera)
    point.x=(point.x+1)*canvas.clientWidth/2
    point.y=(1-point.y)*canvas.clientHeight/2
    return point
  }
  function pickJoint(e,lock=false){
    const rect=canvas.getBoundingClientRect()
    const x=e.clientX-rect.left,y=e.clientY-rect.top
    let best=-1,near=e.pointerType==='touch'?31:17
    for(let i=0;i<bind.length;i++){
      const p=projectJoint(i),dist=Math.hypot(p.x-x,p.y-y)
      if(p.z<=1&&dist<near){best=i;near=dist}
    }
    chooseJoint(lock&&pinned&&best===joint?-1:best,lock)
  }
  function showJoint(){
    if(!rig||joint<0)return
    const p=projectJoint(joint),w=canvas.clientWidth,h=canvas.clientHeight
    tip.hidden=p.z>1||p.x<0||p.y<0||p.x>w||p.y>h
    if(tip.hidden)return
    tip.style.transform='translate3d('+Math.round(p.x)+'px,'+Math.round(p.y)+'px,0)'
    tip.classList.toggle('left',p.x>w*.5)
    tip.classList.toggle('under',p.y<55)
  }
  const center=v3(),target=v3()
  function fit(){
    if(!canvas.clientWidth||!canvas.clientHeight)return
    camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
    const w=canvas.clientWidth,h=canvas.clientHeight
    const ratio=Math.max(.6,Math.min(window.devicePixelRatio,1.8,Math.sqrt(3276800/(w*h))))
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false);camera.updateProjectionMatrix()
    document.querySelector('#list .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
    document.querySelector('.tabs .on')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  const observer=new ResizeObserver(fit);observer.observe(el('stage'))
  const showProfiles=comparison(renderer,id=>select(id))
  const comparing=()=>!el('comparison').hidden
  function view(compare){
    el('gallery').hidden=compare
    el('comparison').hidden=!compare
    el('solo').setAttribute('aria-pressed',String(!compare))
    el('compare').setAttribute('aria-pressed',String(compare))
    if(compare)showProfiles()
    else fit()
    try{history.replaceState(null,'','#'+(compare?'vergleich':kind))}catch{}
  }
  el('solo').onclick=()=>view(false)
  el('compare').onclick=()=>view(true)
  const tabs=[...document.querySelectorAll('[data-move]')]
  function changePose(id){
    move=motionList.findIndex(e=>e[0]===id);t=0;seek=true;bodyClock=0
    run=true;el('play').innerHTML=icon('pause')
    el('fallSide').hidden=id!=='fall'
    for(const b of tabs){
      b.classList.toggle('on',b.dataset.move===id)
      b.setAttribute('aria-pressed',String(b.dataset.move===id))
      if(b.dataset.move===id)b.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  }
  el('fallSide').onclick=()=>{
    fallSide*=-1
    if(run)changePose('fall')
    else seek=true
  }
  function home(){
    zoom=1;axis=defaultView[kind]?.angle??.533;vertical=defaultView[kind]?.tilt??.155;pan.set(0,0,0)
    head=false;el('head').classList.remove('on')
  }
  function select(id,keep=false){
    chooseJoint(-1)
    if(comparing()){
      view(false)
      if(rig)el('skeleton').click()
      rare=spin=false
      el('rare').classList.remove('on')
      el('rare').setAttribute('aria-pressed','false')
      el('orbit').classList.remove('on')
    }
    if(d){
      scene.remove(d.mesh,helper,dots,lines)
      d.mesh.skeleton.dispose();helper.dispose();dots.geometry.dispose();dots.material.map.dispose();dots.material.dispose();lines.geometry.dispose();lines.material.dispose()
    }
    kind=id;seek=true
    const spec=species[id]
    d=createDinosaur(id,rare,material)
    scene.add(d.mesh)
    d.mesh.frustumCulled=false
    const geo=d.mesh.geometry;geo.computeBoundingBox()
    const size=geo.boundingBox.getSize(v3()).multiplyScalar(spec.size)
    R=size.z;H=size.y
    ctr=geo.boundingBox.getCenter(v3()).multiplyScalar(spec.size)
    ctr.x=0
    if(!spec.aquatic)ctr.y=H*.49
    if(kind==='mosa')ctr.z+=R*.041
    stageU.radius.value=R;stageU.centre.value.copy(ctr)
    stageU.underwater.value=!!spec.aquatic
    // Let the whole span of a rolled flipper clear the floor.
    floor.position.y=spec.aquatic?-Math.max(.4*H,size.x*.52-spec.hind[1]+.23):0
    rim.color.setHex(spec.aquatic?0x94f3ff:0xbde9ff)
    disc.material.opacity=spec.aquatic?.38:.83
    disc.scale.set(size.x*2.28,1,R*.844);disc.position.set(0,floor.position.y+.01,0)
    key.position.set(R*1.35,R*1.434,R*.813)
    key.target.position.set(0,H*.437,ctr.z)
    const s=R*.78
    Object.assign(key.shadow.camera,{left:-s,right:s,top:s,bottom:-s,near:R*.1,far:R*4})
    key.shadow.normalBias=.0011*R
    key.shadow.camera.updateProjectionMatrix()
    initial={...d}
    bind=d.mesh.skeleton.bones.map(b=>[b,b.position.clone(),b.quaternion.clone(),b.scale.clone()])
    helper=new T.SkeletonHelper(d.mesh)
    helper.visible=rig;helper.material.depthTest=false;helper.material.transparent=true;helper.material.opacity=.6;helper.renderOrder=8
    scene.add(helper)
    const positions=new T.Float32BufferAttribute(new Float32Array(d.mesh.skeleton.bones.length*3),3)
    const pts=new T.BufferGeometry();pts.setAttribute('position',positions)
    dots=new T.Points(pts,new T.PointsMaterial({color:0xffba39,depthTest:false,depthWrite:false,size:11,sizeAttenuation:false,map:sphereTexture(.43),transparent:true}))
    dots.frustumCulled=false;dots.renderOrder=10;dots.visible=rig;scene.add(dots)
    const wire=new T.BufferGeometry()
    wire.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(d.mesh.skeleton.bones.length*6),3))
    lines=new T.LineSegments(wire,new T.LineBasicMaterial({color:0xffcf61,depthTest:false,depthWrite:false,transparent:true}))
    lines.frustumCulled=false;lines.renderOrder=9;lines.visible=rig;scene.add(lines)
    el('type').textContent=spec.type+'   /   '+String(order.indexOf(id)+1).padStart(2,'0')
    document.querySelector('h1').textContent=spec.name
    canvas.setAttribute('aria-label','Drehbares 3D-Modell von '+spec.name)
    el('subheading').textContent=spec.range
    el('spec').textContent=fmt(geo.index.count/3)+' Dreiecke   ·   '+d.mesh.skeleton.bones.length+' Gelenke'
    el('spec').title=hint[id]||spec.tip||''
    for(const [i,b] of tabs.entries()){
      b.textContent=spec.aquatic&&swimLabels[b.dataset.move]||motionList[i][1]
    }
    for(const b of document.querySelectorAll('[data-id]')){
      b.classList.toggle('on',b.dataset.id===id)
      b.setAttribute('aria-pressed',String(b.dataset.id===id))
      if(b.dataset.id===id)b.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    if(!keep){home();changePose('idle')}
    try{history.replaceState(null,'','#'+id)}catch{}
  }
  const output=v3(),up=v3(0,1,0),right=v3()
  function rewind(){
    // Discard pose-specific integrators (neck, gait, fall) when seeking.
    // Keep the original geometry, skin and bone objects bound to the rig.
    d={...initial}
    for(const [bone,p,q,s] of bind){
      bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(s)
    }
    animal={id:5,kind,size:1,x:0,y:0,z:0,speed:0,state:'alert',call:0,lean:0,strike:0,yaw:0,age:0,rare,alert:0,progress:0}
    if(move===6)animal.fall={x:0,y:species[kind].view,z:0,dx:fallSide,dy:0,dz:0}
    sample(0,0,0)
    for(let i=1;i<=Math.ceil(t*45);i++){
      const next=Math.min(i/45,t)
      sample(next,next-(i-1)/45,next)
    }
    bodyClock=t;seek=false
  }
  function sample(t,dt,total){
    const s=species[kind],duration=motionList[move][2]
    const a=animal, firing=move===5&&t>.578&&t<2.39
    a._tail=false;a._swing=0
    a.state=['alert','graze','roam','flee','alert',firing?'charge':t<.58?'stalk':'recover',t>.79?'fallen':'alert'][move]
    a.age=move===6?Math.max(0,t-.79):t
    a.call=move===4?smooth(.21,.991,t)*(1-smooth(1.64,3.08,t)):move===5?smooth(.04,.411,t)*(1-smooth(.62,1.211,t)):0
    a.strike=firing?smooth(1.286,1.628,t)*(1-smooth(1.77,2.273,t)):0
    if(move===5&&kind==='stego'&&t>.97){
      a._tail=t<1.82;a._swing=clamp(1.82-t,0,.45)
      a.state=t<1.82?'charge':'recover';a.age=Math.max(0,t-1.82)
    }
    a.speed=move===2?s.walk:move===3?s.speed:move===5&&kind!=='stego'?s.speed*smooth(.414,1.21,t)*(1-smooth(1.38,1.874,t)):0
    if(move===5)a.yaw=kind==='stego'?1.968*smooth(.14,1.32,t)*(1-smooth(2.42,3.65,t)):.19*Math.sin(t*TAU/duration)
    else a.yaw=0
    pose(d,a,total,dt,true)
    if(move===1&&kind==='raptor'){
      const chew=smooth(.08,1.43,t)*(1-smooth(5.4,7.31,t))
      d.rig.neck.rotation.x+=(.48+.051*Math.sin(t*4.4))*chew
      d.rig.head.rotation.x+=.489*chew
      d.rig.jaw.rotation.x+=(.133+.148*Math.sin(t*5.31))*chew
      d.rig.torso.rotation.x+=.176*chew
    }
  }
  function tick(dt){
    const s=species[kind],duration=motionList[move][2]
    const delta=run?dt*Number(el('speed').value):0
    if(run){
      if(move===6&&t+delta>=duration)seek=true
      t=(t+delta)%duration;bodyClock+=delta
    }
    if(seek){
      rewind()
    }else if(delta>0){
      sample(t,delta,move===6?t:bodyClock)
    }
    env.time.value=bodyClock
    d.mesh.updateMatrixWorld(true)
    if(rig){
      const bones=d.mesh.skeleton.bones,pt=dots.geometry.attributes.position,ln=lines.geometry.attributes.position
      for(let j=0;j<bones.length;j++){
        const b=bones[j]
        output.setFromMatrixPosition(b.matrixWorld)
        pt.setXYZ(j,output.x,output.y,output.z);ln.setXYZ(j*2,output.x,output.y,output.z)
        if(b.parent.isBone)output.setFromMatrixPosition(b.parent.matrixWorld)
        ln.setXYZ(j*2+1,output.x,output.y,output.z)
      }
      pt.needsUpdate=ln.needsUpdate=true
    }
    const tangent=Math.tan(camera.fov*PI/360)
    const z=Math.max(R*.632/camera.aspect,H*.862,R*.313)/tangent
    if(spin)axis+=dt*.242
    target.copy(ctr)
    const settle=move===6?smooth(.84,1.86,t):0
    if(head){
      const snout=defaultView[kind]?.snout??.43
      if(s.aquatic)d.rig.head.localToWorld(target.set(0,0,snout))
      else{
        d.rig.head.getWorldPosition(target)
        target.z+=snout*s.size
      }
    }else if(settle&&!s.aquatic){
      // Follow the centre of mass to keep a falling animal in frame.
      d.rig.torso.getWorldPosition(output)
      target.x+=output.x*settle*.7
      target.z+=output.z*settle*.7
      target.y-=H*settle*.255
    }
    center.copy(target).add(pan)
    const jump=move===5&&(kind==='raptor'||kind==='hypsi')
    const wideAttack=move===5&&['brachio','stego','para'].includes(kind)
    const framing=jump?1.27:wideAttack?1.19:kind==='brachio'&&move===4?1.16:
      move===6?1.08+settle*.042:move===4||move===5?1.065:1
    const detail=(defaultView[kind]?.detail??4.75)*s.size*Math.max(1,.78/camera.aspect)
    const swim=s.aquatic&&!head,compact=canvas.clientWidth<540&&canvas.clientHeight>canvas.clientWidth*.68
    // The plesiosaur extends its neck beyond the standing profile when
    // dashing or dipping for food. Leave space below the head on a dive.
    const clearance=!swim?1:compact?1.09:kind==='plesio'?1.065:1
    const length=(head?detail:z*framing*clearance)/zoom
    scale=length*2*tangent/canvas.clientHeight
    if(swim&&compact){
      // Leave room for the vertical controls beside the full fin span.
      center.x+=Math.sin(axis)*scale*10
      center.z-=Math.cos(axis)*scale*10
    }
    let lift=head?0:Math.min(H*.15,length*tangent*.087)
    if(swim){
      lift=move===4?H*.167:0
      if(kind==='plesio'&&move>=1&&move<=3)lift=-H*(move===1?.165:.118)
    }
    center.y+=lift+(!head&&jump?s.size*.59:0)
    camera.position.set(Math.cos(axis)*Math.cos(vertical),Math.sin(vertical),Math.sin(axis)*Math.cos(vertical)).multiplyScalar(length).add(center)
    camera.position.y=Math.max(camera.position.y,floor.position.y+.069)
    camera.lookAt(center);camera.updateMatrixWorld()
    showJoint()
    dome.position.copy(camera.position)
    render(scene,{focus:length,exposure:.926,aperture:0,vignette:1.02,sun:false})
    el('time').textContent=t.toFixed(1).replace('.',',')+' s'
    el('scrub').value=1000*t/duration
    el('scrub').style.setProperty('--pos',(t/duration*100).toFixed(2)+'%')
  }
  await loading(23,'Modelle werden aufgebaut')
  fit();select(kind);tick(.016)
  const thumbs=portraits(renderer)
  for(const [j,id] of order.entries()){
    await loading(33+Math.round(63*j/order.length),'Modell '+(j+1)+' von '+order.length)
    el('thumb-'+id).src=thumbs.get(id)
  }
  thumbs.dispose()
  const pointers=new Map()
  let separation=0
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])
    tap=rig&&pointers.size===1&&e.button===0?[e.clientX,e.clientY]:null
    if(pointers.size===2)separation=distance()
    spin=false;el('orbit').classList.remove('on')
  }
  function distance(){const [a,b]=[...pointers.values()];return Math.max(2,Math.hypot(a[0]-b[0],a[1]-b[1]))}
  function zoomBy(r){zoom=clamp(zoom*r,.48,7.3)}
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p){
      if(rig&&!pinned&&e.pointerType!=='touch')pickJoint(e)
      return
    }
    if(tap&&Math.hypot(tap[0]-e.clientX,tap[1]-e.clientY)>7)tap=null
    if(!pinned)chooseJoint(-1)
    const dx=e.clientX-p[0],dy=e.clientY-p[1]
    p[0]=e.clientX;p[1]=e.clientY
    if(pointers.size===2){
      const sep=distance();zoomBy(sep/separation);separation=sep
    }else if(e.buttons===2||e.shiftKey||e.buttons===4){
      right.setFromMatrixColumn(camera.matrixWorld,0)
      up.setFromMatrixColumn(camera.matrixWorld,1)
      pan.addScaledVector(right,-dx*scale).addScaledVector(up,dy*scale)
      pan.clampLength(0,R*.65)
    }else{axis+=dx*.0091;vertical=clamp(vertical+dy*.0084,-.342,1.46)}
  }
  canvas.onpointerleave=()=>{if(!pinned)chooseJoint(-1)}
  canvas.onpointerup=e=>{
    if(tap&&rig)pickJoint(e,true)
    tap=null;pointers.delete(e.pointerId)
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{tap=null;pointers.delete(e.pointerId)}
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0017))}
  canvas.ondblclick=()=>el('head').click()
  el('skeleton').onclick=()=>{
    rig=!rig;dots.visible=lines.visible=helper.visible=rig;el('skeleton').classList.toggle('on',rig)
    el('skeleton').setAttribute('aria-pressed',String(rig))
    chooseJoint(-1);el('stage').classList.toggle('showRig',rig)
    material.transparent=rig;material.opacity=rig?.52:1;material.needsUpdate=true
  }
  el('rare').onclick=()=>{rare=!rare;el('rare').classList.toggle('on',rare);el('rare').setAttribute('aria-pressed',String(rare));select(kind,true)}
  el('play').onclick=()=>{run=!run;el('play').innerHTML=icon(run?'pause':'play')}
  el('scrub').oninput=e=>{if(run)el('play').click();t=e.target.value*.001*motionList[move][2];seek=true}
  el('full').onclick=fullscreen
  el('orbit').onclick=()=>{spin=!spin;el('orbit').classList.toggle('on',spin)}
  el('head').onclick=()=>{head=!head;pan.set(0,0,0);zoom=1;el('head').classList.toggle('on',head)}
  el('zoomIn').onclick=()=>zoomBy(1.26);el('zoomOut').onclick=()=>zoomBy(.797)
  el('photo').onclick=()=>{tick(0);cameraControl(canvas,'Urspur-'+species[kind].short)}
  el('home').onclick=home
  for(const [i,b] of document.querySelectorAll('[data-id]').entries()){
    b.onclick=()=>select(b.dataset.id)
    if(i<10)b.setAttribute('aria-keyshortcuts',String((i+1)%10))
  }
  for(const b of tabs)b.onclick=()=>changePose(b.dataset.move)
  window.onkeydown=e=>{
    if(e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey)return
    const code=e.code
    if(e.target===el('scrub')&&code.startsWith('Arrow'))return
    if(/^Digit\d$/.test(code)){
      const index=(Number(code[5])||10)-1
      if(order[index]){
        select(order[index]);document.querySelector('#list .on').focus({preventScroll:true})
      }
      return
    }
    if(comparing()){
      if(code==='Escape'){view(false);el('solo').focus({preventScroll:true})}
      return
    }
    if(code==='Space'&&e.target!==el('compare')){e.preventDefault();el('play').click()}
    if(code==='KeyR')el('skeleton').click()
    if(code==='KeyH')el('head').click()
    if(rig&&code==='Escape')chooseJoint(-1)
    if(rig&&(code==='ArrowDown'||code==='ArrowUp')&&e.target!==el('scrub')){
      e.preventDefault()
      chooseJoint(joint<0?0:(joint+(code==='ArrowDown'?1:-1)+bind.length)%bind.length,true)
    }
    if(code==='ArrowRight'||code==='ArrowLeft'){
      e.preventDefault();const id=order[(order.indexOf(kind)+(code==='ArrowRight'?1:-1)+order.length)%order.length]
      select(id)
    }
  }
  if(urlKind==='vergleich')view(true)
  await loading(100,'Galerie bereit')
  let previous=performance.now()
  renderer.setAnimationLoop(now=>{
    const dt=clamp((now-previous)/1000,0,.064);previous=now
    if(!comparing())tick(dt)
  })
  if(__DEV__)window.studio={scene,renderer,select,changePose,tick,get model(){return d},get animal(){return animal}}
}
init().catch(fail)
