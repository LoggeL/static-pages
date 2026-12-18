import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Sample catalogue, same three 7016 embossing identifiers as the original case.
// The finishes are illustrative, not colour-accurate product representations.
const grades = [
  ['1 167 00', 'Narbe'],
  ['8 083 00', 'Glatt'],
  ['8 097 00', 'Glatt 2']
];
const warm = '#f5f2ea', dark = '#191b1e';
const { PI, sin, cos } = Math;
function generator(seed) {
  let n = seed;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function texture(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  // Rasterise the many small flecks on the CPU and upload just once.
  const g=c.getContext('2d',{willReadFrequently:true});
  draw(g,w,h);
  const t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

function plane(parent,w,h,x,y,z,material) {
  const p=new T.Mesh(new T.PlaneGeometry(w,h),material);
  p.position.set(x,y,z);
  parent.add(p);
  return p;
}

function group(parent,x,y,z,angle=0) {
  const p=new T.Group();
  p.position.set(x,y,z);p.rotation.z=angle;
  parent.add(p);
  return p;
}

// A deterministic normal field for directional pores and a second one for fine stipple.
function reliefMap() {
  const n=512, r=generator(72);
  const a=new Float32Array(n*n), b=new Float32Array(n*n);
  const data=new Uint8Array(n*n*4);
  const field=(w,h)=>{
    const f=Float32Array.from({length:w*h},()=>r()-.5);
    return (u,v)=>{
      const x=u*w,y=v*h,X=Math.floor(x),Y=Math.floor(y);
      let i=x-X,j=y-Y;
      i*=i*(3-2*i); j*=j*(3-2*j);
      const u1=(X+w)%w,u2=(u1+1)%w,v1=((Y+h)%h)*w,v2=((Y+1+h)%h)*w;
      return (f[v1+u1]*(1-i)+f[v1+u2]*i)*(1-j)+(f[v2+u1]*(1-i)+f[v2+u2]*i)*j;
    };
  };
  const bend=field(6,3),grain=field(116,7),rays=field(180,20),pebble=field(126,127),fine=field(214,221);
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++){
    const u=x/n,v=y/n,t=u+.043*bend(u,v)+.008*sin(v*PI*2);
    a[k]=.75*grain(t,v)+.52*rays(t,v)+.09*sin(2*PI*(43*t+grain(t,v)))+.08*r();
    b[k]=.72*pebble(u,v)+.6*fine(u,v)+.22*r();
  }
  for(let y=0,k=0;y<n;y++) for(let x=0;x<n;x++,k++){
    const l=y*n+(x+n-1)%n,ri=y*n+(x+1)%n,d=((y+1)%n)*n+x,u=((y+n-1)%n)*n+x;
    const byte=q=>Math.max(0,Math.min(255,Math.round(128+180*q)));
    data[k*4]=byte(a[l]-a[ri]);data[k*4+1]=byte(a[u]-a[d]);
    data[k*4+2]=byte(b[l]-b[ri]);data[k*4+3]=byte(b[u]-b[d]);
  }
  const m=new T.DataTexture(data,n,n,T.RGBAFormat);
  m.wrapS=m.wrapT=T.RepeatWrapping;
  m.magFilter=T.LinearFilter;m.minFilter=T.LinearMipmapLinearFilter;
  m.generateMipmaps=true;m.needsUpdate=true;
  return m;
}

// Studio strips are reflected in the deformed film, with microfacet modulation
// in the local grain direction. All render paths are fully offline.
const vertex = `
  varying vec2 tex;
  varying vec3 norm;
  void main(){
    norm=normalize(normalMatrix*normal);
    tex=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragment = `
  varying vec2 tex;
  varying vec3 norm;
  uniform sampler2D relief;
  uniform float kind;
  uniform float sweep;
  uniform vec2 size;
  uniform float shift;
  uniform float daylight;
  float bell(float v, float w){return exp(-v*v/(w*w));}
  void main(){
    vec2 p=tex*size;
    vec4 delta=(texture2D(relief,p*vec2(.34,.21))-.5)*2.;
    vec2 small=(texture2D(relief,p*vec2(.93,.78)).ba-.5)*2.;
    float wood=1.-step(.5,kind),sand=step(1.5,kind);
    float silk=1.-wood-sand;
    vec2 rough=wood*(delta.rg*.19+small*.031)
             + sand*(delta.ba*.105+small*.085)
             + silk*(small*.012+delta.ba*.004);
    vec3 n=normalize(norm+vec3(rough,0.));
    float l=n.x*.87+n.y*.33+shift+sweep*.050+tex.y*.117-.07;
    float spec=bell(l-.125,.106+wood*.044+sand*.090);
    float crisp=bell(l-.191,.028+wood*.021+sand*.048);
    float bounce=bell(l+.34,.15);
    float slope=n.x-n.y*.42;
    float grain=dot(rough,vec2(.63,.39));
    float key=.97-tex.x*.19+tex.y*.14;
    vec3 color=vec3(.143,.165,.185)*key;
    color+=vec3(.35,.38,.4)*(spec*(.78-.34*sand-.26*wood)
                 +crisp*(.22-.15*sand)+bounce*.26);
    color+=vec3(1.,.96,.89)*bell(l-.51,.123)*.135;
    color+=grain*.49+max(0.,-.48-slope)*.21;
    color*=.81+.22*tex.y+.19*daylight;
    float edge=min(min(p.x,p.y),min(size.x-p.x,size.y-p.y));
    color+=vec3(.42,.43,.44)*exp(-edge*155.)*(.44+tex.y);
    color+=vec3(.055,.032,.018)*daylight*tex.y;
    gl_FragColor=vec4(clamp(color,.01,.98),1.);
  }`;

function bendSheet(width,height,depth,fn) {
  const g=new T.PlaneGeometry(width,height,96,24);
  const a=g.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i), y=a.getY(i),u=x/width,v=y/height;
    a.setXYZ(i,x,y+depth*.065*cos(u*PI*1.6),fn(u,v));
  }
  g.computeVertexNormals();
  return g;
}

export function mount(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
  renderer.setSize(1920,1080,false);
  const camera=new T.OrthographicCamera(-8,8,4.5,-4.5,.1,80);
  camera.position.z=30;
  const normal=reliefMap(), sweep={value:0}, scenes=new Map(), maps=new Map();
  const cached=(k,create)=>{
    if(!maps.has(k)) maps.set(k,create());
    return maps.get(k);
  };
  const paper=map=>new T.MeshBasicMaterial({map,transparent:true,side:T.DoubleSide});
  function backdrop(scene,isDark) {
    const color=isDark?dark:warm;
    scene.background=new T.Color(color);
    const map=cached(color,()=>texture(1400,788,(g,w,h)=>{
      const gradient=g.createRadialGradient(w*.69,h*.42,0,w*.69,h*.47,w*.34);
      gradient.addColorStop(0,isDark?'#464b51':'#fffcf6');
      gradient.addColorStop(.62,isDark?'#2a2f34':'#efeae0');
      gradient.addColorStop(1,color);
      g.fillStyle=gradient;g.fillRect(0,0,w,h);
      const r=generator(97);
      for(let i=0;i<55000;i++){
        g.fillStyle=r()<.5?'#ffffff08':'#00000006';
        g.fillRect(w*(.43+.58*r()),r()*h,1.1,1.1);
      }
    }));
    plane(scene,16,9,0,0,-8,new T.MeshBasicMaterial({map}));
  }
  function shadow(root,w,h,x,y,z,opacity=.66,soft=1) {
    const map=cached('shadow'+soft,()=>texture(512,512,g=>{
      const size=312;
      g.filter='blur('+(17*soft)+'px)';
      g.fillStyle='#100c09';g.fillRect(100,100,size,size);
    }));
    const m=paper(map);m.opacity=opacity;m.depthWrite=false;
    const sh=plane(root,w*512/312,h*512/312,x,y,z,m);
    // Keep stacked samples independent of transparency sorting.
    sh.renderOrder=Math.round(z*10);
  }
  function film(root,type,width,height,{curl=1,shift=0,day=0,phase=0}={}) {
    const shape=(u,v)=>curl*(
      .17*cos((u+.05)*PI*1.57+phase)*width
      +.032*sin((v+u*.48)*PI*1.62)*height
      +.16*u*v
    );
    const geometry=bendSheet(width,height,curl,shape);
    const foil=new T.ShaderMaterial({
      uniforms:{
        relief:{value:normal},sweep,kind:{value:type},size:{value:new T.Vector2(width,height)},
        shift:{value:shift},daylight:{value:day}
      },
      vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide
    });
    const main=new T.Mesh(geometry,foil);
    root.add(main);
    const edge=new T.Mesh(geometry,new T.MeshStandardMaterial({color:'#75797b',roughness:.36}));
    edge.position.set(.007,-.014,-.011);root.add(edge);
    return shape;
  }
  function sheet(root,type,x,y,z,w,h,ang,opts={}){
    const s=group(root,x,y,z,ang);
    shadow(s,w*.98,h*.98,.075,-.17,-1.23,.32,1.4);
    shadow(s,w*.97,h*.985,.012,-.072,-1.22,.41,.42);
    s.userData.shape=film(s,type,w,h,opts);
    return s;
  }

  function plaque(s,type,width,y,z,white=true) {
    const m=cached('plaque'+type+white,()=>texture(864,196,(g,w,h)=>{
      g.fillStyle=white?'#f6f2e8':'#22262a';g.fillRect(0,0,w,h);
      g.fillStyle=white?'#242729':'#faf3e6';
      g.font='bold 80px Arial';g.fillText(grades[type][1],40,121);
      g.textAlign='right';g.font='bold 76px monospace';g.fillText(grades[type][0],w-40,121);
      g.fillStyle='#ff5a20';g.fillRect(0,0,10,h);
    }));
    const h=width*196/864;
    shadow(s,width,h,0,y-.042,z-.015,.46,.74);
    plane(s,width,h,0,y,z,paper(m));
  }
  function tag(root,type,x,y,z,w,ang=0,lift=.25) {
    const s=group(root,x,y,z,ang), h=w*.322;
    const map=cached('tag'+type,()=>texture(1024,330,(g,ww,hh)=>{
      g.beginPath();g.roundRect(2,2,ww-4,hh-4,[16,44,44,16]);g.clip();
      const grad=g.createLinearGradient(0,0,ww,hh);
      ['#df4716','#ff7933','#ff6323','#f65719','#ff7a38'].forEach((c,i)=>grad.addColorStop(i/4,c));
      g.fillStyle=grad;g.fillRect(0,0,ww,hh);
      const rnd=generator(13);
      for(let i=0;i<38000;i++){
        g.fillStyle=rnd()>.5?'#ffcdab24':'#561f0619';
        g.fillRect(rnd()*ww,rnd()*hh,1.7,1.4);
      }
      g.strokeStyle='#ffb577';g.lineWidth=4;g.stroke();
      g.textBaseline='middle';g.font='bold 60px Arial';
      g.fillStyle='#7b2c0f';g.fillText('7016   '+grades[type][1],128,76);
      g.font='bold 150px monospace';g.textAlign='center';
      const text=grades[type][0];
      g.fillStyle='#ffb580';g.fillText(text,481,220);
      g.fillStyle='#81290e';g.fillText(text,481,211);
      g.fillStyle='#281e18';g.fillText(text,481,214);
      for(let i=0;i<14;i++){
        g.fillStyle='#b74115';g.fillRect(80,10+23*i,5.5,13);
        g.fillStyle='#ff9f61';g.fillRect(85,10+23*i,4,13);
      }
      for(let i=0;i<4;i++){
        g.fillStyle='#ff9861';g.fillRect(893+i*25,71,9,196);
        g.fillStyle='#c44015';g.fillRect(889+i*25,70,7,196);
      }
    }));
    shadow(s,w*.94,h,.09,-.13,-.035,.52,1.25);
    shadow(s,w*.95,h,.012,-.04,-.03,.51,.5);
    const shape=u=>lift*(Math.sin((u+.24)*PI*1.26)*.55+.515);
    const geo=bendSheet(w,h,lift,shape);
    const edge=new T.Mesh(geo,new T.MeshBasicMaterial({color:'#a2340b',map,alphaTest:.15}));
    edge.position.set(.012,-.024,-.016);
    const mesh=new T.Mesh(geo,paper(map));
    mesh.material.alphaTest=.15;
    s.add(edge,mesh);
    s.rotation.x=-.19;
    return s;
  }

  function opening(root) {
    sheet(root,0,-1.98,.20,0,3.54,5.49,.258,{phase:-.16,curl:.96});
    sheet(root,2,1.96,.14,2,3.44,5.48,-.231,{phase:.25,curl:1.04});
    const front=sheet(root,1,0,-.17,4,3.37,5.95,.016,{phase:.16,curl:1.13});
    front.rotation.x=-.24;
  }
  function comparison(root){
    for(let i=0;i<2;i++){
      const s=sheet(root,1+i,(i-.5)*3.94,.04,1,3.49,5.16,(.5-i)*.122,{curl:1.02,day:.38});
      s.rotation.x=-.23;
      plaque(s,i+1,3.11,-2.36,.71);
    }
  }

  function windowScene(root){
    const scene=group(root,.10,0,0,-.057);
    const sky=cached('sky',()=>texture(920,940,(g,w,h)=>{
      const sky=g.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#a4c4d5');sky.addColorStop(.41,'#e6e9db');sky.addColorStop(1,'#789468');
      g.fillStyle=sky;g.fillRect(0,0,w,h);
      const rng=generator(714);
      const layer=document.createElement('canvas');
      layer.width=w; layer.height=h;
      const b=layer.getContext('2d',{willReadFrequently:true});
      const tones=['#41663d90','#b6c574be','#687839b0','#8c9a53ab','#e9d885b8'];
      for (const foliage of [true,false]){
        b.clearRect(0,0,w,h);
        for(let j=0;j<(foliage?90:114);j++){
          const x=rng()*w,y=foliage?h*(.84-.68*rng()*(.56+.42*cos(x*.007))):rng()*h;
          b.fillStyle=foliage?tones[j%5]:'#fff9c735';
          b.beginPath();b.arc(x,y,foliage?rng()*156+26:3+rng()*20,0,PI*2);b.fill();
        }
        g.filter=foliage?'blur(20px)':'blur(4px)';
        g.drawImage(layer,0,0);
      }
      g.filter='none';
      const beam=g.createLinearGradient(0,0,w,h);
      for (const [t,c] of [[0,'#ffffff00'],[.46,'#ffffff05'],[.47,'#ffffff42'],[.545,'#ffffff3b'],[.548,'#ffffff08'],[1,'#ffffff45']])beam.addColorStop(t,c);
      g.fillStyle=beam;g.fillRect(0,0,w,h);
    }));
    const piece=(x,y,z,w,h,d,m,r=.026)=>{
      const g=new RoundedBoxGeometry(w,h,d,2,r);
      const p=new T.Mesh(g,new T.MeshStandardMaterial({color:m,roughness:.46}));
      p.position.set(x,y,z);scene.add(p);
    };
    shadow(scene,7.53,6.42,.16,-.33,-1,.4,1.4);
    plane(scene,7.45,6.24,0,0,-.77,new T.MeshBasicMaterial({map:sky}));
    for(const side of [-1,1]){
      for(const [delta,half,c,z] of [[0,.69,'#353f46',-.28],[.078,.57,'#c8c8bc',-.15],[.175,.47,'#f1f0eb',-.07],[.325,.33,'#f8f6ef',0],[.495,.07,'#4c5659',.04]]){
        const x=3.46-delta,y=2.92-delta;
        piece(side*x,0,z,half,2*y+half,.29,c);
        piece(0,side*y,z,2*x-half+.018,half,.29,c);
      }
    }
    piece(.58,0,-.43,.22,5.27,.13,'#edeeea');
    piece(0,.35,-.43,6.46,.19,.12,'#edeeea');
    piece(3.12,.46,.25,.23,.65,.16,'#a8acaf');
    piece(3.12,.58,.35,.15,.18,.38,'#6c777b');
    piece(3.12,.15,.59,.145,1.01,.16,'#e4e6e5',.065);
    const s=sheet(scene,1,-1.23,-.52,1,2.77,4.08,.182,{curl:.62,day:1.20,phase:-.41});
    s.rotation.x=.14;
    // At home the only clue is her own note. Showing the code here would spoil the case.
    const note=group(scene,1.35,-1.38,2.16,-.122);
    const ink=cached('note',()=>texture(600,380,(g,w,h)=>{
      const paperTone=g.createLinearGradient(0,0,w,h);
      paperTone.addColorStop(0,'#fff7c0');paperTone.addColorStop(1,'#ffec93');
      g.fillStyle=paperTone;g.fillRect(0,0,w,h);
      g.lineWidth=2;g.strokeStyle='#d5c887';
      for(let y=54;y<h;y+=55) {g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
      g.translate(72,99);g.transform(1,-.08,-.14,1,21,30);
      g.strokeStyle='#173851';g.lineCap='round';g.lineJoin='round';g.lineWidth=11;
      g.beginPath();g.moveTo(17,21);g.lineTo(117,16);g.lineTo(43,160);
      g.moveTo(31,90);g.lineTo(105,86);
      g.moveTo(203,15);g.bezierCurveTo(139,-2,104,181,173,165);g.bezierCurveTo(230,160,246,15,192,14);
      g.moveTo(252,74);g.lineTo(302,22);g.lineTo(301,166);
      g.moveTo(437,12);g.bezierCurveTo(380,14,319,169,390,168);
      g.bezierCurveTo(454,169,458,36,357,102);g.stroke();
    }));
    shadow(note,2.25,1.41,.03,-.078,-.01,.57,.97);
    plane(note,2.25,1.41,0,0,0,paper(ink));
    plane(note,.85,.23,-.032,.685,.01,new T.MeshBasicMaterial({color:0xfff9dd,transparent:true,opacity:.64})).rotation.z=.081;
  }

  function prototype(root) {
    const s=sheet(root,1,-.77,.04,1,5.56,6,.192,{curl:.86,phase:.35,day:.55});
    s.rotation.x=-.17;
    tag(s,1,1.95,-.65,1.13,4.9,.005,.63);
  }
  function batch(root) {
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const k=(col+row*2)%3;
      const s=sheet(root,k,-2.81+col*2.64+(row?.26:0),1.62-row*3.1,2*row,2.15,2.71,-.09,{curl:.87,phase:.17*col,day:.6});
      const print = cached('mark'+k,()=>texture(640,154,(g,w,h)=>{
        g.fillStyle='#f9f7f0'; g.fillRect(0,0,w,h);
        g.font='bold 109px monospace';g.textAlign='center';g.textBaseline='middle';
        g.fillStyle='#27272b';g.fillText(grades[k][0],w/2,h/2+3);
      }));
      plane(s,1.56,.375,0,.51,.51,paper(print));
      tag(s,k,.39,-.64,.58,1.94,.004,.16);
    }
  }
  function closing(root) {
    const s=sheet(root,1,-.46,.33,1,4.91,5.82,-.19,{curl:1.09,phase:-.1});
    s.rotation.x=.19;
    plaque(s,1,3.85,-1.29,1.02,false);
    tag(root,1,1.95,-2.36,3.35,4.14,.154,.53);
  }

  const setups={1:opening,2:comparison,4:windowScene,6:prototype,8:batch,10:closing};
  function build(n) {
    const scene=new T.Scene();
    backdrop(scene,n===1||n===10);
    const sun=new T.DirectionalLight('#fff8e9',2.2);sun.position.set(-5,7,7);
    scene.add(new T.HemisphereLight('#fffdfa','#aaa294',1.45),sun);
    const root=group(scene,3.10,0,0);setups[n](root);
    return {scene,root};
  }
  let current=null,paused=false,frame=0,last=0;
  let activeTime=0,turn=0;
  function paint() {
    if(!current)return;
    const t=activeTime;
    current.root.rotation.y=.013*sin(t*.71)+turn*.24;
    current.root.rotation.x=.012*sin(t*.47);
    sweep.value=sin(t*.72);
    renderer.render(current.scene,camera);
  }
  function loop(ms) {
    if(!current||paused)return;
    frame=requestAnimationFrame(loop);
    if(ms-last<40)return;
    if(last>0)activeTime+=Math.min(.1,(ms-last)/1000);
    last=ms;paint();
  }
  function show(n){
    cancelAnimationFrame(frame);
    if(!setups[n]){current=null;return;}
    if(!scenes.has(n)) scenes.set(n,build(n));
    current=scenes.get(n);
    turn=0;last=0;activeTime=0;paint();
    if(!paused)frame=requestAnimationFrame(loop);
  }
  function pause(value) {
    paused=!!value;
    cancelAnimationFrame(frame);
    if(!paused&&current){last=0;frame=requestAnimationFrame(loop);}
  }
  return {show,pause,turn(x){turn=x;paint()}};
}
