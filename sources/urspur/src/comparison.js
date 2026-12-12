import * as T from 'three'
import {createDinosaur,dinosaurMaterial,pose} from './dinosaurs.js'
import {species,ids} from './species.js'
import {clamp} from './math.js'
import {el} from './symbols.js'
import {cameraControl} from './platform.js'

const fmt=n=>n.toFixed(1).replace('.',',')
const gold='#ffbf47',ink='#fff9e9',secondary='#bfcecb'
// Each profile uses its actual skinned vertices, including the tail and crest.
// Looking along X in an orthographic camera makes Z / Y a true side elevation.
function profiles(renderer){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,65)
  const env={time:{value:1.12},decorate(m,k,hook){m.onBeforeCompile=hook;m.customProgramCacheKey=()=>k+'comparison'}}
  const material=dinosaurMaterial(env)
  const key=new T.DirectionalLight(0xffe8c1,3.54),rim=new T.DirectionalLight(0xc5eaff,4.2)
  key.position.set(6,9,7);rim.position.set(-6,5,-4)
  scene.add(key,rim,new T.HemisphereLight(0xd9f0ff,0xd4aa83,1.56))
  const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),bg=renderer.getClearColor(new T.Color())
  const target=new T.WebGLRenderTarget(1,1,{samples:4})
  target.texture.colorSpace=T.SRGBColorSpace
  const result={person:{name:'Mensch',w:.57,h:1.80,dim:'1,80 m'}}
  try{
    for(const id of ids){
      const d=createDinosaur(id,false,material)
      const a={id:5,kind:id,size:1,x:0,y:0,z:0,speed:0,state:'alert',call:0,lean:0,strike:0,yaw:0,age:1.12,rare:false,alert:0,progress:0}
      // Stagger the legs in a standing profile, and let swimmers settle in
      // a horizontal glide. Neither pose changes the scale of the model.
      d.phase=.061
      for(let j=1;j<=51;j++){
        if(!d.spec.aquatic)d.walk=.50
        pose(d,a,j*1.12/51,1.12/51,true)
      }
      scene.add(d.mesh);d.mesh.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(d.mesh,true),centre=bounds.getCenter(new T.Vector3())
      const w=bounds.max.z-bounds.min.z,h=bounds.max.y-bounds.min.y
      const surface=document.createElement('canvas'),pw=surface.width=Math.ceil(w*83),ph=surface.height=Math.ceil(h*83)
      const ctx=surface.getContext('2d')
      camera.position.set(30,centre.y,centre.z);camera.lookAt(centre)
      Object.assign(camera,{top:h/2,bottom:-h/2,left:-w/2,right:w/2});camera.updateProjectionMatrix()
      target.setSize(pw,ph)
      renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,camera)
      const rows=new Uint8Array(pw*ph*4)
      renderer.readRenderTargetPixels(target,0,0,pw,ph,rows)
      const image=ctx.createImageData(pw,ph)
      for(let row=0;row<ph;row++)image.data.set(rows.subarray(4*pw*row,4*pw*(row+1)),4*pw*(ph-1-row))
      ctx.putImageData(image,0,0)
      scene.remove(d.mesh);d.mesh.skeleton.dispose()
      result[id]={w,h,surface,name:species[id].name,dim:fmt(w)+' × '+fmt(h)+' m'}
    }
  }finally{
    renderer.setRenderTarget(previous);renderer.setClearColor(bg,alpha)
    target.dispose();material.dispose();env.scalesTex?.dispose()
  }
  return result
}

// A vector reference figure, 180 units from the boot soles to the crown.
const human='M29 0C37 0 42 5 41 13Q41 20 37 22L37 27 47 33Q51 36 52 46L55 70 57 98 54 103 50 102 49 95 49 90 44 71 42 58 40 77 44 95 42 121 44 138 43 171 49 176 49 180 33 180 31 173 30 142 27 112 22 143 16 172 15 180 0 180 0 176 7 170 9 140 10 119 11 97 14 77 13 54 9 70 7 92 8 100 4 103 1 101 0 90 1 70 5 44Q6 35 13 32L21 27 21 24 16 23 16 19 13 18 16 12Q16 1 29 0Z'

// Allocate metres first. The same pixels-per-metre value applies to every row.
// Wider slots keep short animals' labels out of the neighbouring model.
function layout(items,width,height){
  const ratio=width/height
  const narrow=width<510||ratio<.78||(width<640&&ratio<1.38),flat=!narrow&&height<516
  const small=narrow&&height<700
  // Keep the marine reptiles together. A fourth row on portrait tablets
  // gives the long swimmers enough room without shrinking the land animals.
  const preferred=narrow?
    [['brachio','person'],['tri','hypsi','raptor'],['rex','stego'],['spino','para'],['mosa','plesio']]:
    ratio<1.2?
      [['person','hypsi','brachio'],['spino','tri','raptor'],['rex','stego'],['para','mosa','plesio']]:
    ratio<1.88?
      [['raptor','person','hypsi','brachio'],['rex','stego','spino'],['tri','para','mosa','plesio']]:
      [['rex','tri','raptor','person','hypsi','brachio'],['spino','stego','para','mosa','plesio']]
  const rows=preferred.map(row=>row.filter(id=>items[id])).filter(row=>row.length)
  const tight=flat&&width<700
  const slot=id=>id==='person'?(tight?4.8:3.58):Math.max(items[id].w+.95,tight?7.53:6.26)
  const extent=row=>row.reduce((sum,id)=>sum+slot(id),0)
  // Keep the intended composition but include future models automatically.
  for(const id of Object.keys(items)){
    if(rows.some(row=>row.includes(id)))continue
    const row=rows.reduce((a,b)=>extent(a)<extent(b)?a:b)
    if(extent(row)+slot(id)>(narrow?27:ratio<1.38?36:54))rows.push([id])
    else row.push(id)
  }
  const titleAbove=narrow||ratio<1.2||!items.brachio
  const size=clamp(Math.min(width/1450,height/796),.74,2)
  const margin=narrow?10:flat?14:Math.round(34*size)
  const startX=margin+(narrow?28:flat?30:42*size),span=width-startX-margin
  const pack=rows.map(row=>{
    const members=row.map(id=>({...items[id],id,slot:slot(id)}))
    return {members,h:Math.ceil(Math.max(...members.map(d=>d.h))),w:members.reduce((n,d)=>n+d.slot,0)}
  })
  const gap=small?clamp(height*.073,38,49):narrow?55:flat?42:Math.max(55,70*size)
  const top=small?73:titleAbove?93:flat?15:31*size
  const bottom=narrow?3:flat?0:6*size
  const available=height-bottom-top-pack.length*gap
  const total=pack.reduce((n,row)=>n+row.h,0)
  const ppm=Math.min(span/Math.max(...pack.map(row=>row.w)),Math.max(available/total,small?8:narrow?10:flat?9:13))
  const extra=Math.max(0,available-ppm*total),space=extra/(pack.length+1)
  let y=top+space
  for(const row of pack){
    row.base=y+=row.h*ppm
    const pad=(span-row.w*ppm)/row.members.length
    let x=startX
    for(const d of row.members){
      const w=d.slot*ppm+pad
      Object.assign(d,{x:x+w/2,y,hitWidth:w})
      x+=w
    }
    y+=gap+space
  }
  return {width,height:Math.round(Math.max(y+bottom,height)),margin,pack,size,startX,span,ppm,narrow,flat,small,titleAbove}
}

function draw(canvas,chart,ratio,hover='',exporting=false){
  const {width,height,margin,pack,size,startX,span,ppm,narrow,flat,small,titleAbove}=chart
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  }
  const c=canvas.getContext('2d')
  c.setTransform(ratio,0,0,ratio,0,0)
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high'
  const grad=c.createLinearGradient(0,0,0,height)
  grad.addColorStop(0,'#142d33');grad.addColorStop(1,'#0c1a1e')
  c.fillStyle=grad;c.fillRect(0,0,width,height)
  const font=(n,b=600,f='Barlow Condensed')=>{c.font=b+' '+n+'px "'+f+'"'}
  const line=(x,y,w,h,tone)=>{c.fillStyle=tone;c.fillRect(Math.round(x*ratio)/ratio,Math.round(y*ratio)/ratio,w,h)}
  const shadow=(x,y,s,k,colour)=>{
    c.save();c.translate(x,y);c.scale(s,k)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,colour);g.addColorStop(1,'transparent')
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  for(const row of pack){
    const y=row.base,max=row.h,t=y-ppm*max
    shadow(width*.48,y,width*.83,Math.min(max*ppm*1.25,ppm*7.5),'#37627285')
    for(let i=0;i<Math.floor(span/ppm)+1;i++)line(startX+i*ppm,t,1,max*ppm,'#cbeae50b')
    for(let n=0;n<=max;n++){
      const level=y-n*ppm,important=n%2===0
      line(startX-4,level,span+4,1,n===0?'#99b6b9b0':important?'#bedce420':'#bedce40d')
      line(startX-(important?5:3),level,important?7:4,1,important?'#bbd6dba1':'#bbd6db66')
      if(important){
        c.textAlign='right';c.textBaseline='middle'
        font(narrow?10:flat?10:Math.max(12,13*size),600,'Barlow')
        c.fillStyle='#9bb6b8';c.fillText(n+' m',startX-(narrow?9:10),level)
      }
    }
    for(const d of row.members){
      const w=d.w*ppm,h=d.h*ppm,lit=d.id===hover,isHuman=d.id==='person'
      if(lit)shadow(d.x,y-h*.33,d.hitWidth*.73,Math.max(h*.85,4*ppm),'#ffa94e45')
      shadow(d.x,y,w*.55,Math.max(ppm*.36,4),'#000d')
      if(isHuman){
        c.save();c.translate(d.x-w/2,y-h);c.scale(h/180,h/180)
        c.fillStyle=gold;c.fill(new Path2D(human));c.restore()
      }else c.drawImage(d.surface,d.x-w/2,y-h,w,h)
      c.textBaseline='top';c.textAlign='center'
      font(small||flat&&width<700?14:narrow?17:flat?16:Math.max(18,23*size),700)
      c.fillStyle=lit||isHuman?gold:ink
      c.fillText(d.name,d.x,y+(small?4:narrow?7:flat?5:12*size),d.hitWidth-6)
      const ty=small?21:narrow?28:flat?23:Math.max(30,39*size)
      font(small||flat?11:narrow?12:Math.max(12,15*size),500,'Barlow')
      c.fillStyle=lit?ink:secondary;c.fillText(d.dim,d.x,y+ty,d.hitWidth-6)
      if(lit)line(d.x-d.hitWidth*.33,y-1,d.hitWidth*.66,2,gold)
    }
  }
  const lead=titleAbove?margin+7:startX+Math.round(.7*ppm)
  const heading=small?9:titleAbove?14:flat?19:pack[0].base-((pack[0].h-.7)*ppm)
  const root=small?23:titleAbove?29:flat?26:Math.min(49*size,ppm*1.95)
  c.textAlign='left';c.textBaseline='top'
  const big=pack[0].members.find(d=>d.id==='brachio')
  const limit=titleAbove?width-78:Math.min(span*.49,big.x-big.w*ppm*.5-lead-14)
  const y=heading
  font(root,800);c.fillStyle=ink
  c.fillText('GRÖSSENVERGLEICH',lead,y,limit)
  font(small?12:narrow?13:flat?11:Math.max(13,16*size),500,'Barlow');c.fillStyle=secondary
  c.fillText('Länge × Höhe der Spielmodelle',lead,y+root*1.19,limit)
  if(!exporting){
    c.fillStyle=gold
    c.fillText('Wähle eine Art für die 3D-Ansicht.',lead,y+root*1.19+(small||flat?15:narrow?18:Math.max(18,23*size)),limit)
  }
  if(exporting){
    c.textAlign='right';font(31*size,900);c.fillStyle=gold
    c.fillText('URSPUR',width-margin,heading)
  }
}

export function comparison(renderer,select){
  const panel=el('comparison'),stage=el('compareStage'),canvas=el('measure'),inner=el('targets')
  let items,chart,hover=''
  const paint=()=>draw(canvas,chart,Math.min(devicePixelRatio,2.1),hover)
  function show(){
    if(panel.hidden)return
    if(!items){
      items=profiles(renderer)
      for(const id of ids){
        const d=items[id]
        const button=document.createElement('button')
        button.dataset.model=id
        button.setAttribute('aria-label',d.name+', '+d.dim+', 3D-Modell öffnen')
        button.title=d.name+' in 3D'
        button.onclick=()=>select(id)
        button.onfocus=button.onpointerenter=()=>{hover=id;paint()}
        button.onblur=button.onpointerleave=()=>{if(hover===id){hover='';paint()}}
        inner.appendChild(button)
      }
    }
    chart=layout(items,panel.clientWidth,panel.clientHeight)
    stage.style.height=chart.height+'px'
    for(const row of chart.pack)for(const d of row.members){
      if(d.id==='person')continue
      const b=inner.querySelector('[data-model='+d.id+']')
      const h=d.h*chart.ppm
      Object.assign(b.style,{left:(d.x-d.hitWidth/2)+'px',width:d.hitWidth+'px',top:(d.y-h)+'px',height:(h+(chart.small?36:chart.flat?39:chart.narrow?48:Math.max(51,64*chart.size)))+'px'})
    }
    paint()
  }
  el('saveComparison').onclick=()=>{
    const sheet=document.createElement('canvas')
    draw(sheet,layout(items,1600,900),2,'',true)
    cameraControl(sheet,'Urspur-Groessenvergleich')
  }
  const observer=new ResizeObserver(show);observer.observe(panel)
  return show
}
