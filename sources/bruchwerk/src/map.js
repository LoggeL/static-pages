import {clamp} from './math.js'
import {cols,rows,blocks,pitch,districtWidth,districtDepth} from './district.js'
import {icon} from './icons.js'

const tile=60,unit=tile/pitch,fw=cols*tile,fh=rows*tile
const px=x=>x*unit+fw/2,pz=z=>z*unit+fh/2
const extent=districtWidth+' × '+districtDepth+' m'
const canvasTag=id=>'<canvas id="'+id+'" width="'+fw+'" height="'+fh+'" aria-label="Stadtplan. Einen Block auswählen, um ihn anzufliegen."></canvas>'
const damage=lot=>lot.mass?clamp(lot.cleared/lot.mass):0
const cleared=lot=>damage(lot)>=.7
const status=lot=>lot.berth?(lot.boat?.fixed?'Kahn anklicken zum Ablegen':'Anleger frei'):lot.mass?Math.floor(100*damage(lot))+' %':'Freifläche'

export class DistrictMap{
  constructor(sim,cam,go,hud){
    this.sim=sim;this.cam=cam;this.go=go;this.ui=hud
    const box=this.root=document.createElement('section')
    box.id='cityNav';box.className='glass';box.hidden=true
    box.innerHTML='<header><button type="button" id="openAtlas" aria-label="Großen Stadtplan öffnen · G" data-label="Großer Stadtplan · G">'+icon('map')+'Stadtplan</button><span id="mapTitle"></span>'+
      '<button id="mapToggle" type="button" aria-expanded="true" aria-controls="mapCanvas" aria-label="Minikarte umschalten">'+icon('down')+'</button></header>'+
      canvasTag('mapCanvas')+'<div id="mapBottom"><span id="mapLabel"></span><button type="button" id="overview">Übersicht</button></div>'
    const canvas=this.canvas=box.querySelector('canvas')
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.label=box.querySelector('#mapLabel')
    this.title=box.querySelector('#mapTitle')
    this.toggle=box.querySelector('#mapToggle')
    this.toggle.onclick=()=>this.show(this.root.classList.contains('small'))
    box.querySelector('#openAtlas').onclick=()=>this.open()
    box.querySelector('#overview').onclick=()=>this.overview()
    canvas.onpointermove=e=>{this.hover=this.find(canvas,e);this.draw(true)}
    canvas.onpointerleave=()=>{this.hover=null;this.draw(true)}
    canvas.onclick=e=>this.travel(this.find(canvas,e))
    document.querySelector('#hud').append(box)
  }
  find(canvas,e){
    const rect=canvas.getBoundingClientRect()
    const i=Math.floor((e.clientX-rect.x)/rect.width*cols),j=Math.floor((e.clientY-rect.y)/rect.height*rows)
    return this.cells[i+j*cols]
  }
  travel(lot){
    if(!lot)return
    this.ui.close()
    this.hover=null
    this.go(lot)
    if(innerWidth<740||innerHeight<510)this.show(false)
    this.draw(true)
  }
  overview(){
    this.ui.close()
    this.cam.overview()
    this.go()
    if(innerWidth<740||innerHeight<510)this.show(false)
  }
  show(on){
    this.root.classList.toggle('small',!on)
    this.toggle.setAttribute('aria-expanded',String(on))
    if(on)this.draw(true)
  }
  change(){
    this.root.hidden=!this.sim.site.city
    this.hover=null
    this.cells=[]
    if(this.root.hidden)return
    this.boats=this.sim.parts.filter(p=>p.role==='barge')
    this.cells=blocks().map(l=>({...l,height:3,w:20,d:20,removed:0,mass:0}))
    for(const l of this.sim.lots)this.cells[l.i+l.j*cols]=l
    for(const l of this.cells)if(l.berth)l.boat=this.boats.find(b=>b.mooring.code===l.code)
    this.show(innerWidth>740&&innerHeight>510)
  }
  get focus(){
    const {x,z}=this.cam.center
    const i=clamp(Math.floor(x/pitch+cols*.5),0,cols-1)
    const j=clamp(Math.floor(z/pitch+rows*.5),0,rows-1)
    return this.cells[i+j*cols]
  }
  open(){
    if(this.root.hidden||this.ui.g.replay.active)return
    const lots=this.sim.lots
    const marks=['W','=','Y','V','R','D','S']
    const examples=marks.map(type=>lots.find(l=>l.type===type&&!cleared(l))||lots.find(l=>l.type===type))
    examples.splice(2,0,this.cells.find(l=>l.berth))
    const links=examples.map(l=>'<button type="button" data-fly="'+l.code+'"><span>'+l.code+'</span>'+l.label+icon('next')+'</button>').join('')
    const stats='<div class="cityInfo"><strong>Nordstadt</strong>'+extent+' · '+lots.length+' Blöcke</div>'
    const select='<select id="blockList" aria-label="Alle Felder"><option value="">Feld wählen</option>'+this.cells.map(l=>'<option value="'+l.code+'">'+l.code+' · '+l.label+'</option>').join('')+'</select>'
    this.ui.open('Stadtplan','<div class="atlasLayout"><div class="atlasMain">'+canvasTag('cityAtlas')+
      '<div id="atlasFocus"></div><div class="atlasKey"><span>Intakt</span><span>Beschädigt</span><span>Geräumt</span><span>Standort</span></div></div>'+
      '<aside>'+stats+'<nav id="districtLinks">'+links+'</nav>'+select+
      '<button type="button" id="aerial">'+icon('map')+' Ganze Karte</button></aside></div>','atlas')
    const canvas=document.getElementById('cityAtlas'),g=canvas.getContext('2d',{alpha:false})
    const update=l=>{
      const active=l||this.focus
      document.getElementById('atlasFocus').textContent=active.code+' · '+active.area+' · '+active.label+' · '+status(active)
      this.paint(g,active,true)
    }
    const jump=code=>this.travel(this.cells.find(l=>l.code===code))
    document.querySelectorAll('[data-fly]').forEach(n=>n.onclick=()=>jump(n.dataset.fly))
    document.getElementById('blockList').onchange=e=>jump(e.target.value)
    document.getElementById('aerial').onclick=()=>this.overview()
    canvas.onclick=e=>this.travel(this.find(canvas,e))
    canvas.onpointermove=e=>update(this.find(canvas,e))
    canvas.onpointerleave=()=>update()
    update()
  }
  draw(force=false){
    if(this.root.hidden)return
    if(!force&&this.lastDraw&&performance.now()-this.lastDraw<65)return
    this.lastDraw=performance.now()
    const active=this.hover||this.focus
    this.title.textContent=active.code
    if(this.root.classList.contains('small'))return
    this.label.textContent=active.label+(active.mass?' · '+status(active):'')
    this.paint(this.ctx,active,false)
  }
  paint(g,active,big){
    const {cam}=this
    g.fillStyle='#18242a';g.fillRect(0,0,fw,fh)
    for(const l of this.cells){
      const frac=damage(l),dead=cleared(l)
      const x=px(l.x),z=pz(l.z),w=l.w*unit,d=l.d*unit
      g.fillStyle=l===active?'#85601e':l.water?'#176687':l.park?'#335f4c':l.outer?'#2a3c45':'#394d56'
      g.fillRect(x-25,z-(l.water?30:25),50,l.water?60:50)
      if(l.mass){
        g.fillStyle=dead?'#5eac8a':frac>.001?'#ff8849':l===active?'#ffbe29':l.zone==='core'?'#d6a64b':'#9dabad'
        if(dead){
          g.strokeStyle='#7ed6ac';g.lineWidth=6
          g.beginPath();g.moveTo(x-15,z);g.lineTo(x-4,z+10);g.lineTo(x+15,z-12);g.stroke()
        }else if('SA'.includes(l.type)){
          for(const s of [-1,1]){g.beginPath();g.arc(x+s*10,z,9,0,Math.PI*2);g.fill()}
        }else if(l.type==='V'){
          for(let j=0;j<3;j++){
            const t=j*Math.PI*2/3
            g.strokeStyle=g.fillStyle;g.lineWidth=7
            g.beginPath();g.moveTo(x,z);g.lineTo(x+19*Math.sin(t),z-19*Math.cos(t));g.stroke()
          }
        }else if(l.type==='D'){
          g.beginPath();g.arc(x,z,17,0,Math.PI*2);g.fill()
        }else g.fillRect(x-w*.5,z-d*.5,w,d)
        if(big&&!dead&&l.height>=18){
          g.fillStyle='#eef1e6b3';g.fillRect(x-9,z-7,18,14)
        }
      }
      if(l===active){g.lineWidth=5;g.strokeStyle='#ffc132';g.strokeRect(x-25,z-25,50,50)}
    }
    for(const b of this.boats)if(!b.gone){
      const x=px(b.pos.x),y=pz(b.pos.z)
      g.fillStyle=b.courier?'#ffbf28':'#ffce79';g.fillRect(x-7,y-17,14,34)
      g.fillStyle='#296480';g.fillRect(x-5,y-11,10,9);g.fillRect(x-5,y+2,10,9)
    }
    const r=clamp(cam.zoom*cam.site.distance,43,265),s=big?10:17
    g.save()
    g.translate(px(cam.center.x),pz(cam.center.z));g.rotate(-cam.yaw)
    g.fillStyle='rgba(236,245,249,.094)';g.lineWidth=3.51;g.strokeStyle='#eef4f7bd'
    g.beginPath();g.moveTo(0,r);g.lineTo(-.47*r,-r*.25);g.lineTo(.47*r,-r*.25);g.closePath();g.fill();g.stroke()
    g.beginPath();g.arc(0,0,s,0,2*Math.PI);g.fillStyle='#ffc431';g.fill()
    g.strokeStyle='#10181e';g.lineWidth=4;g.stroke()
    g.restore()
  }
}
