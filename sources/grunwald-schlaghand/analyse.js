'use strict'
// Der Film ist stumm, alle Sprünge beziehen sich auf die Aufnahme ab Bild 0.
const $ = id => document.getElementById(id)
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`
const pad = n => String(n).padStart(2,'0')
const clamp = (n,low,high) => Math.min(high,Math.max(low,n))
const sec = f => PTS[f].toFixed(2).replace('.',',').padStart(5,'0')
const timeAt = f => '00:' + sec(f)
const pressed = (b,flag) => b.setAttribute('aria-pressed',String(!!flag))
const isOn = b => b.getAttribute('aria-pressed') === 'true'
const click = (id,handler) => $(id).addEventListener('click',handler)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const baseURL = 'https://loggel.github.io/static-pages/grunwald-schlaghand/'
const cachedURLs = new Map()
function asset(file) {
  if(typeof PACK === 'undefined') return 'media/' + file + (/^paar[1-4]\.jpg$/.test(file)?'?v=ansatz3':'')
  if(!file.endsWith('.mp4')) return PACK[file]
  if(!cachedURLs.has(file)){
    const raw = atob(PACK[file].split(',')[1])
    const data = new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++) data[i] = raw.charCodeAt(i)
    cachedURLs.set(file,URL.createObjectURL(new Blob([data],{type:'video/mp4'})))
  }
  return cachedURLs.get(file)
}
let toastTimeout
function toast(message){
  clearTimeout(toastTimeout)
  $('toast').textContent=message
  $('toast').hidden=false
  toastTimeout=setTimeout(()=>{$('toast').hidden=true},2800)
}
function progress(bar,value,label){
  bar.value=value
  bar.parentNode.style.setProperty('--pct',(100*value/bar.max)+'%')
  bar.setAttribute('aria-valuetext',label)
}
function marks(id,frames,max){
  $(id).innerHTML=frames.map(n=>`<i style="left:${n/max*100}%"></i>`).join('')
}
function bring(node,instant=false){
  const far=Math.abs(node.getBoundingClientRect().top-$('top').offsetHeight)>innerHeight*1.3
  node.scrollIntoView({block:'start',behavior:instant||far||reducedMotion.matches?'instant':'smooth'})
}
function focusPlayer(player,instant=false){
  closePlayer()
  player.focus({preventScroll:true})
  bring(player,instant)
}
function frameAt(t){
  // Die Quelle ist leicht variabel getaktet. Der Zeitstempel entscheidet, nicht f = t * 30.
  let low=0, high=PTS.length-1
  while(low<high){
    const mid=Math.ceil((low+high)/2)
    if(PTS[mid] <= t+.00002) low=mid
    else high=mid-1
  }
  return low
}
const vP=$('pairMovie'), vM=$('mainMovie')
let pairIndex=0, rel=PAIRS[0].focus, mainFrame=546, curEvent=EVENTS[4], lensIndex=0
let pairFresh=true, mainFresh=true, stops=[], linkedPair=-1
const pair = () => PAIRS[pairIndex]
const stage = {P:{v:vP,name:'Vergleich',play:$('playPair'),err:$('pError'),rate:.5,wait:null},
               M:{v:vM,name:'Aufnahme',play:$('playMain'),err:$('mError'),rate:.5,wait:null}}
function showButton(which){
  const s=stage[which], play=s.v.paused
  s.play.innerHTML=icon(play?'play':'pause')
  s.play.setAttribute('aria-label',s.name+(play?' abspielen':' pausieren'))
  s.play.title=s.play.getAttribute('aria-label')
  if(which==='M') pressed($('allFilm'),!play&&!isOn($('loopM')))
}
function setTime(which,t){
  const s=stage[which]
  s.seekId=(s.seekId||0)+1
  s.wait=t
  if(s.v.readyState>=1){
    s.v.currentTime=t
    s.wait=null
  }
}
function start(which){
  const s=stage[which],v=s.v
  stage[which==='M'?'P':'M'].v.pause()
  v.muted=true
  v.playbackRate=s.rate
  v.play().catch(e=>{
    if(e.name!=='AbortError'&&e.name!=='NotSupportedError') toast('Bitte zum Abspielen noch einmal tippen.')
  })
}
function updateFromVideo(which,time){
  const v=stage[which].v
  if(v.paused||v.seeking||stage[which].wait!==null||v.readyState<2) return
  if(which==='P'){
    const offset=clamp(pair().lo+Math.floor(time*30+.0002),pair().lo,pair().hi)
    if(offset!==rel) paintPair(offset)
  }else{
    const f=frameAt(time)
    if(isOn($('loopM')) && f>curEvent.end){
      seekMain(curEvent.start,false)
    }else if(f!==mainFrame) paintMain(f)
  }
}
function follow(which){
  const s=stage[which], v=s.v
  if(s.watching) return
  s.watching=true
  const next=()=>{
    if(v.paused){s.watching=false;return}
    if(v.requestVideoFrameCallback){
      s.token=v.requestVideoFrameCallback((_,frame)=>{updateFromVideo(which,frame.mediaTime);next()})
    }else{
      s.token=requestAnimationFrame(()=>{updateFromVideo(which,v.currentTime);next()})
    }
  }
  next()
}
function stopFollowing(which){
  const s=stage[which]
  if(!s.watching) return
  if(s.v.cancelVideoFrameCallback) s.v.cancelVideoFrameCallback(s.token)
  else cancelAnimationFrame(s.token)
  s.watching=false
}
for(const which of ['P','M']){
  const s=stage[which], v=s.v
  v.defaultMuted=true
  v.muted=true
  v.defaultPlaybackRate=s.rate
  v.addEventListener('loadedmetadata',()=>{
    v.playbackRate=s.rate
    if(s.wait!==null) setTime(which,s.wait)
  })
  v.addEventListener('play',()=>{showButton(which);follow(which)})
  v.addEventListener('pause',()=>{
    showButton(which)
    if(!v.paused){s.manual=false;return}
    stopFollowing(which)
    // Die explizite Einzelbildwahl bleibt maßgeblich, auch während eines Sprungs.
    if(v.readyState>=2 && !v.seeking && !v.ended && s.wait===null && !s.manual){
      // Die Wiedergabe kann bereits das nächste Bild dekodiert haben.
      // Beim Anhalten noch einmal in das markierte Einzelbild springen.
      const stamp=s.seekId, time=v.currentTime, src=v.currentSrc
      requestAnimationFrame(()=>{
        if(!v.paused||v.seeking||v.ended||stamp!==s.seekId||v.currentSrc!==src)return
        if(which==='P') seekPair(Math.min(pair().hi,pair().lo+Math.floor(time*30+.0002)),false)
        else seekMain(frameAt(time),false)
      })
    }
    s.manual=false
  })
  v.addEventListener('ended',()=>{
    if(!v.ended) return
    if(isOn($('loop'+which))){
      if(which==='P') seekPair(pair().lo,false)
      else seekMain(curEvent.start,false)
      start(which)
    }else if(which==='P') paintPair(pair().hi)
    else paintMain(PTS.length-1)
  })
  v.addEventListener('error',()=>{
    s.err.hidden=false
    s.err.textContent='Der Film konnte nicht geladen werden. Tippe auf Wiedergabe, um es erneut zu versuchen.'
  })
  click('speed'+which,()=>{
    s.rate=s.rate===.25?.5:s.rate===.5?1:.25
    v.defaultPlaybackRate=s.rate
    v.playbackRate=s.rate
    $('speed'+which).textContent=String(s.rate).replace('.',',')+'×'
    $('speed'+which).setAttribute('aria-label','Tempo ändern, aktuell '+$('speed'+which).textContent)
  })
  click('loop'+which,()=>{
    const b=$('loop'+which)
    pressed(b,!isOn(b))
    if(which==='M'){
      if(isOn(b) && (mainFrame<curEvent.start || mainFrame>curEvent.end)) seekMain(curEvent.start,v.paused)
      showButton('M')
    }
    toast(isOn(b)?(which==='P'?'Vergleich wird wiederholt':'Aktion '+pad(curEvent.id)+' wird wiederholt'):(which==='P'?'Vergleich läuft einmal':'Film läuft bis zum Ende'))
  })
  const toggle=which==='P'?playPair:playMain
  const step=n=>which==='P'?seekPair(rel+n):stepMain(n)
  s.play.addEventListener('click',toggle)
  click('prev'+which,()=>step(-1))
  click('next'+which,()=>step(1))
  const root=$(which==='P'?'dualPlayer':'originalPlayer')
  root.querySelector('.dualScreen,.vertical').addEventListener('click',e=>{
    if(!e.target.closest('button')) toggle()
  })
  root.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input'))return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();step(e.key==='ArrowLeft'?-1:1)
    }else if(e.key===' '&&e.target===root){e.preventDefault();toggle()}
  })
}
function manualPause(which){
  const s=stage[which]
  if(!s.v.paused){s.manual=true;s.v.pause()}
}
function reload(which){
  const s=stage[which]
  s.err.hidden=true
  if(s.v.error) s.v.load()
}

// Beide Hälften liegen in einer gemeinsamen Videospur. Die Zeitwerte bleiben die der Quelle.
function traces(){
  if(!isOn($('trail'))){$('traces').replaceChildren();return}
  const halves=[pair().a,pair().b].map((key,i)=>{
    const ink=i?'#68e0ff':'#ffbf59'
    const track=TRACES[key]
    const center=track.find(([offset])=>offset===rel)
    let line='',dots='',start=true
    for(const [offset,x,y] of track){
      if(offset>rel)break
      if(x===null){start=true;continue}
      line+=(start?'M':'L')+x+' '+y
      if(start || offset%3===0) dots+=`<circle cx="${x}" cy="${y}" r="5.3" stroke="#0a1120" stroke-width="1.8" fill="${ink}"/>`
      start=false
    }
    if(!line)return ''
    const cursor=center&&center[1]!==null?`<g transform="translate(${center[1]} ${center[2]})"><circle r="17" stroke="#071021" stroke-width="8"/><circle r="17" stroke="${ink}" stroke-width="4.6"/><circle r="5" fill="#fff" stroke="#061121" stroke-width="1"/></g>`:''
    return `<svg x="${i*576}" width="576" height="1024" viewBox="0 0 576 1024" overflow="hidden"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${line}" stroke="#091221" stroke-width="9" opacity=".64"/><path d="${line}" stroke="${ink}" stroke-width="5"/>${dots}${cursor}</g></svg>`
  })
  $('traces').innerHTML=halves.join('')
}
function paintPair(offset){
  const p=pair()
  rel=clamp(offset,p.lo,p.hi)
  const ta=timeAt(p.a+rel),tb=timeAt(p.b+rel)
  $('stampA').querySelector('span').textContent=ta
  $('stampB').querySelector('span').textContent=tb
  $('stampA').setAttribute('aria-label','A bei '+ta+' im Film öffnen')
  $('stampB').setAttribute('aria-label','B bei '+tb+' im Film öffnen')
  progress($('pairSeek'),rel-p.lo,`A ${ta}, B ${tb}`)
  $('prevP').disabled=rel===p.lo
  $('nextP').disabled=rel===p.hi
  const phase=p.phases.reduce((prev,now)=>Math.abs(now[0]-rel)<Math.abs(prev[0]-rel)?now:prev)
  for(const btn of $('phaseBtns').children)pressed(btn,Number(btn.dataset.phase)===phase[0])
  $('pName').textContent=phase[1]
  $('pInfo').textContent=phase[2]
  traces()
}
function seekPair(n,pause=true){
  if(pause){manualPause('P');pairFresh=false}
  paintPair(n)
  setTime('P',(rel-pair().lo+.25)/30)
}
function showPair(index,offset,wide=false){
  manualPause('P')
  // load() verwirft ausstehende Medienereignisse der vorigen Datei.
  stopFollowing('P')
  stage.P.manual=false
  stage.P.wait=null
  showButton('P')
  pairIndex=index
  const p=pair()
  $('pairCount').textContent=pad(index+1)+' / 04'
  for(const [i,b] of [...$('pairs').children].entries()) pressed(b,i===index)
  $('sync').textContent=p.sync
  $('labelA').textContent='Folge '+p.ids[0]
  $('labelB').textContent='Folge '+p.ids[1]
  $('phaseBtns').replaceChildren()
  for(const [n,title] of p.phases){
    const b=document.createElement('button')
    b.dataset.phase=n
    b.textContent=title
    b.addEventListener('click',()=>seekPair(n))
    $('phaseBtns').append(b)
  }
  setWide(wide)
  $('pairSeek').max=p.hi-p.lo
  marks('phaseMarks',p.phases.map(a=>a[0]-p.lo),p.hi-p.lo)
  const img=asset('paar'+(index+1)+'.jpg')
  $('still').src=img
  $('still').hidden=false
  vP.poster=img
  $('pError').hidden=true
  vP.src=asset('vergleich-'+(index+1)+'.mp4')
  vP.load()
  pairFresh=offset===undefined
  seekPair(offset??p.focus,false)
}
function revealPair(){
  if(!vP.seeking&&vP.readyState>=2&&stage.P.wait===null) $('still').hidden=true
}
vP.addEventListener('seeked',revealPair)
vP.addEventListener('loadeddata',revealPair)
vP.addEventListener('playing',revealPair)
function goPair(index,wide=false){
  closePlayer()
  vM.pause()
  showPair(index,undefined,wide)
  focusPlayer($('dualPlayer'))
}
function playPair(){
  if(!vP.paused){vP.pause();showButton('P');return}
  if(vP.error){reload('P');pairFresh=true}
  if(pairFresh||rel>=pair().hi)seekPair(pair().lo,false)
  pairFresh=false
  start('P')
}
function setWide(wide){
  pressed($('wide'),wide)
  $('dualScreen').classList.toggle('wide',wide)
  $('wide').title=wide?'Näher heranholen':'Gesamten Bildausschnitt zeigen'
}
click('wide',()=>setWide(!isOn($('wide'))))
click('trail',()=>{pressed($('trail'),!isOn($('trail')));traces()})
$('pairSeek').addEventListener('input',e=>seekPair(pair().lo+Number(e.target.value)))
click('stampA',()=>goEvent(pair().ids[0],pair().a+rel))
click('stampB',()=>goEvent(pair().ids[1],pair().b+rel))
PAIRS.forEach((p,i)=>{
  const b=document.createElement('button')
  b.className='picker'
  b.innerHTML=`<span class="num">${pad(i+1)}</span><b>${p.name}</b><span class="miniTimes">${sec(p.a+p.focus)} <i>·</i> ${sec(p.b+p.focus)}</span>${icon('right')}`
  b.setAttribute('aria-label',`Vergleich ${i+1}, ${p.name}, Folgen ${p.ids[0]} und ${p.ids[1]}`)
  b.addEventListener('click',()=>{
    vM.pause()
    showPair(i,undefined,isOn($('wide')))
    if($('dualPlayer').getBoundingClientRect().top<$('top').offsetHeight-6) focusPlayer($('dualPlayer'))
  })
  $('pairs').append(b)
})

// Je drei aufeinanderfolgende Originalbilder. Die Reihen starten an einem
// ähnlichen Ort im Bild, unabhängig vom Zeitabstand zur vorigen Geraden.
const detailModes={
  arm:{
    a:'Die Faust sinkt stärker als der Ellenbogen. Die Linie zwischen beiden kippt in den drei Bildern immer steiler nach unten.',
    b:'Die Faust bleibt auf Stirnhöhe, während der Ellenbogen hier schon etwas sinkt. Im dritten Bild liegt die Faust etwas höher als der Ellenbogen.',
    note:'Die Linie verbindet die geschätzte Ellenbogenposition mit der Handschuhmitte. Der Ärmel verdeckt das Gelenk.'
  },
  path:{
    a:'Die Faust bewegt sich im Bild rund 25 Pixel nach rechts und 115 Pixel nach unten. Die gestrichelte Linie zeigt ihre Höhe im ersten Bild.',
    b:'Auch hier geht die Faust rund 25 Pixel nach rechts. In diesen zwei Bildschritten bleibt sie fast genau auf der gestrichelten Linie.',
    note:'Die Angaben beziehen sich auf die von Hand markierte Handschuhmitte im 576 × 1024 Pixel großen Bild. Sie sagen nichts über die Distanz im Raum aus.'
  },
  glove:{
    a:'Die Seite mit dem hellen Aufdruck und dem Zeichen auf der Manschette dreht sich zur Kamera. Die schnelle Bewegung verwischt die Konturen.',
    b:'Du siehst die glatte dunkle Polsterfläche. Die helle Kante am Daumenpolster liegt unten. Der Handschuh zeigt eine andere Seite zur Kamera.',
    note:'Ein anderer Blick auf den Handschuh kann auch durch den Winkel des ganzen Arms entstehen. Die genaue Handstellung und der Ursprung des Schwungs lassen sich daran allein nicht ablesen.'
  },
  plain:{
    a:'Die Faust geht schon während des Hakens schräg unter den Ellenbogen. Kurz darauf kommt sie vor der Brust vorbei.',
    b:'Der Arm zieht länger quer vor dem Gesicht entlang. Schau auf die Unterkante des Handschuhs und auf die Schulter.',
    note:'Hier beginnen die Reihen an einer ähnlichen Bildposition. Im Video oben laufen die beiden Folgen ab der rechten Geraden synchron.'
  }
}
function initDetails(){
  for(const [i,p] of PASSAGES.entries()){
    const letter=i?'B':'A'
    const ink=i?'#68e0ff':'#ffbf59'
    const row=document.createElement('div')
    row.className='detailRow '+letter.toLowerCase()
    row.innerHTML=`<div class="detailCaption"><b>${letter}</b> Folge ${pad(p.id)} <span>${i?'Quer vor der Stirn':'Schräg nach unten'}</span></div>`
    const points=p.elbows.map((_,j)=>TRACES[p.anchor].find(([offset])=>p.anchor+offset===p.first+j).slice(1))
    for(const [j,[ex,ey]] of p.elbows.entries()){
      const f=p.first+j
      const [x,y]=points[j],y0=points[0][1]
      const path=points.slice(0,j+1).map(([xx,yy])=>xx+','+yy).join(' ')
      const arm=`<path d="M${ex} ${ey} L${x} ${y}"/><circle cx="${ex}" cy="${ey}" r="8" fill="#0b1017"/><circle cx="${x}" cy="${y}" r="13" fill="#0b1017"/>`
      const glove=`<path d="M150 ${y0}H566" stroke-dasharray="14 14"/><polyline points="${path}"/><circle cx="${x}" cy="${y}" r="13" fill="#0b1017"/>`
      const line=(mode,shape)=>`<g class="guide-${mode}"><g stroke="#08111f" stroke-width="10" opacity=".8">${shape}</g><g stroke="${ink}" stroke-width="5">${shape}</g></g>`
      const b=document.createElement('button')
      b.className='detailShot'
      b.dataset.frame=f
      b.setAttribute('aria-label',`Variante ${letter}, Folge ${p.id}, ${timeAt(f)}. ${p.desc} Im Film öffnen.`)
      b.innerHTML=`<span class="shotArea"><img alt="" width="440" height="440" src="${asset('bahn-'+f+'.jpg')}">
      <svg viewBox="136 120 440 440" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${line('arm',arm)}${line('path',glove)}</svg></span>
      <span class="shotStamp">${icon('play')}${sec(f)} s</span>`
      b.addEventListener('click',()=>goEvent(p.id,f))
      row.append(b)
    }
    $('rows').append(row)
  }
  for(const button of $('detailModes').children)button.onclick=()=>setDetail(button.dataset.mode)
  click('slideBack',()=>{goPair(0);seekPair(14)})
  // Gleiche Bildspalte und gleiches Zeitfenster im letzten Teil des Hinwegs.
  // Auf einen gemeinsamen Startpunkt verschoben, ohne die Länge zu normieren.
  PAIRS.forEach(p=>{
    const row=document.createElement('div')
    const frames=[]
    const vectors=[p.a,p.b].map((anchor,i)=>{
      const trace=TRACES[anchor]
      const n=trace.findIndex(([,x])=>x!==null&&x>=475)
      const [,x0,y0]=trace[n-1], [,x1,y1]=trace[n+1]
      frames.push(anchor+trace[n][0])
      const dx=x1-x0,dy=y1-y0
      const color=i?'#68e0ff':'#ffbf59'
      return `<g stroke="${color}" fill="${color}" stroke-width="8"><path d="M20 17l${dx} ${dy}"/><circle cx="${20+dx}" cy="${17+dy}" r="6"/></g>`
    })
    row.innerHTML=`<svg viewBox="0 0 182 196" aria-hidden="true"><path d="M20 182V17H180" fill="none" stroke="#64758c" stroke-width="4"/>${vectors.join('')}</svg>
      <div></div>`
    p.ids.forEach((id,i)=>{
      const b=document.createElement('button')
      b.className=i?'b':'a'
      b.textContent=pad(id)
      b.title='Folge '+id+' bei '+timeAt(frames[i])+' öffnen'
      b.setAttribute('aria-label',b.title)
      b.addEventListener('click',()=>goEvent(id,frames[i]))
      row.lastElementChild.append(b)
    })
    $('directions').append(row)
  })
  setDetail('arm')
}
function setDetail(mode){
  const copy=detailModes[mode]
  $('rows').dataset.mode=mode
  $('crossCheck').hidden=mode!=='path'
  for(const b of $('detailModes').children)pressed(b,b.dataset.mode===mode)
  $('detailText').innerHTML=`<p class="a"><b>A</b><span>${copy.a}</span></p><p class="b"><b>B</b><span>${copy.b}</span></p><p class="detailNote">${copy.note}</p>`
}
initDetails()


// Training in Originalreihenfolge. Die erste Gerade bestimmt das Videodrittel.
const groups=[['Erstes Drittel','0 bis 17,53 s',0],['Mittleres Drittel','17,53 bis 35,05 s',526],['Letztes Drittel','35,05 bis 52,58 s',1052]]
const kind=e=>e.jab===null?'c':e.id<=5||[11,12].includes(e.id)?'a':'b'
const kindText=e=>({a:'Weite Öffnung',b:'Engere Öffnung',c:'Einzelhaken'})[kind(e)]
const word=e=>e.jab===null?'Haken':'Folge'
const tag=e=>word(e)+' '+pad(e.id)
function eventFor(frame){
  let e=EVENTS[0]
  for(const candidate of EVENTS){
    if(frame<candidate.start) break
    e=candidate
  }
  return e
}
function fillThirds(){
  groups.forEach(([title,times,start],part)=>{
    const g=document.createElement('div')
    g.className='third'
    g.innerHTML=`<button class="thirdHead"><b>${title}</b><small>${times}</small></button><div class="slots"></div>`
    const list=EVENTS.filter(e=>e.third===part)
    const head=g.querySelector('button')
    head.setAttribute('aria-label',title+' ab '+timeAt(start)+' wiedergeben')
    head.addEventListener('click',()=>playContinuous(start,list[0]))
    for(const e of list){
      const b=document.createElement('button')
      b.className='slot '+kind(e)
      b.textContent=pad(e.id)
      b.dataset.n=e.id
      b.title=`${tag(e)} · ${e.title} · ${timeAt(e.wind)}`
      b.setAttribute('aria-label',b.title)
      b.addEventListener('click',()=>goEvent(e.id))
      g.querySelector('.slots').append(b)
    }
    $('thirds').append(g)
  })
  marks('marksMain',EVENTS.map(e=>e.wind),PTS.length-1)
}
function describe(e){
  curEvent=e
  for(const [i,g] of [...$('thirds').children].entries()) g.classList.toggle('current',i===e.third)
  for(const b of $('thirds').querySelectorAll('.slot')) pressed(b,Number(b.dataset.n)===e.id)
  $('evtTag').className='evtTag '+kind(e)
  $('evtTag').textContent=tag(e)
  $('kind').textContent=kindText(e)
  $('evtPrev').disabled=e.id===1
  $('evtNext').disabled=e.id===EVENTS.length
  $('eventTitle').textContent=e.title
  $('eventText').textContent=e.look
  $('eventCue').textContent=e.cue
  $('eventNote').textContent=e.note
  linkedPair=PAIRS.findIndex(p=>p.ids.includes(e.id))
  $('jumpPair').hidden=linkedPair<0
  if(linkedPair>=0)$('jumpPair').title='Vergleich '+(linkedPair+1)+' öffnen'
  stops=[]
  if(e.jab)stops.push([e.jab,'Gerade'])
  stops.push([e.wind,'Ansatz'],[e.cross,'Bogen'],[e.drive,'Durchzug'],[e.hold,'Endlage'],[e.back,'Rückweg'])
  $('stops').style.setProperty('--count',stops.length)
  $('stops').replaceChildren()
  stops.forEach(([f,name])=>{
    const b=document.createElement('button')
    b.innerHTML=`<small>${name}</small><b>${sec(f)} s</b>`
    b.title='Bild '+f+' in der Aufnahme'
    b.addEventListener('click',()=>goEvent(e.id,f))
    $('stops').append(b)
  })
}
function paintMain(frame,keep=false){
  mainFrame=clamp(frame,0,PTS.length-1)
  if(!keep&&!isOn($('loopM'))){
    const e=eventFor(mainFrame)
    if(e!==curEvent)describe(e)
  }
  $('tMain').textContent=timeAt(mainFrame)
  $('fMain').textContent='Bild '+mainFrame
  $('filmBadge').textContent=mainFrame<EVENTS[0].start?'Vorbereitung':
    mainFrame<curEvent.start||mainFrame>curEvent.end?'Übergang':tag(curEvent)
  progress($('mainSeek'),mainFrame,'Bild '+mainFrame+', '+timeAt(mainFrame))
  $('prevM').disabled=!mainFrame
  $('nextM').disabled=mainFrame===PTS.length-1
  for(const [i,b] of [...$('stops').children].entries()) pressed(b,mainFrame===stops[i][0])
}
function loadMain(){
  if(!vM.hasAttribute('src')){
    vM.preload='auto'
    vM.src=asset('training.mp4')
    vM.load()
    setTime('M',PTS[mainFrame]+.008)
  }else if(vM.error) reload('M')
}
function seekMain(f,pause=true,keep=false){
  if(pause){manualPause('M');mainFresh=false}
  paintMain(f,keep)
  loadMain()
  setTime('M',PTS[mainFrame]+.008)
}
function findInFilm(f){
  f=clamp(f,0,PTS.length-1)
  if(f<curEvent.start||f>curEvent.end){
    const e=eventFor(f)
    if(e!==curEvent)describe(e)
    if(f<e.start||f>e.end)pressed($('loopM'),false)
  }
  seekMain(f,true,true)
}
function stepMain(by){findInFilm(mainFrame+by)}
function playMain(){
  if(!vM.paused){vM.pause();showButton('M');return}
  loadMain()
  if(isOn($('loopM'))){
    if(mainFresh||mainFrame>=curEvent.end||mainFrame<curEvent.start)seekMain(curEvent.start,false)
  }else if(mainFrame>=PTS.length-1)seekMain(0,false)
  mainFresh=false
  start('M')
}
function toFilm(instant=false){
  closePlayer()
  const p=$('originalPlayer')
  const box=p.getBoundingClientRect()
  const head=$('top').offsetHeight
  if(box.top<head-2 || box.bottom>window.innerHeight+2 || box.top>head+50){
    focusPlayer(p,instant)
  }
}
function goEvent(id,frame,play=false,instant=false){
  const e=EVENTS[id-1]
  if(!e)return
  closePlayer()
  vP.pause()
  manualPause('M')
  if(e!==curEvent)describe(e)
  const f=frame??(play?e.start:e.wind)
  pressed($('loopM'),f>=e.start&&f<=e.end)
  seekMain(f,true,true)
  mainFresh=frame===undefined&&!play
  showButton('M')
  toFilm(instant)
  if(play) start('M')
}
function playContinuous(f,e){
  vP.pause()
  pressed($('loopM'),false)
  describe(e||eventFor(f))
  seekMain(f,false,true)
  mainFresh=false
  toFilm()
  start('M')
  showButton('M')
}
click('evtPrev',()=>goEvent(curEvent.id-1))
click('evtNext',()=>goEvent(curEvent.id+1))
click('jumpPair',()=>{if(linkedPair>=0)goPair(linkedPair)})
click('viewAction',()=>goEvent(curEvent.id,undefined,true))
click('allFilm',()=>playContinuous(0))
$('mainSeek').addEventListener('input',e=>findInFilm(Number(e.target.value)))
document.querySelectorAll('button[data-jump]').forEach(b=>b.onclick=()=>{
  const f=Number(b.dataset.jump)
  goEvent(eventFor(f).id,f)
})
document.querySelectorAll('button[data-id]').forEach(b=>b.onclick=()=>goEvent(Number(b.dataset.id)))

// Großansicht führt denselben Player mit seinen Bedienelementen weiter.
let enlarged=null
const cinema=$('cinema')
function togglePlayer(player,button){
  if(enlarged){closePlayer();return}
  const slot=document.createElement('div')
  slot.className=player.className+' placeholder'
  slot.style.height=player.offsetHeight+'px'
  slot.setAttribute('aria-hidden','true')
  slot.style.visibility='hidden'
  player.before(slot)
  const playing=!player.querySelector('video').paused
  const channel=player.id==='dualPlayer'?'P':'M'
  enlarged={player,slot,button,channel}
  cinema.classList.toggle('portrait',channel==='M')
  document.documentElement.classList.add('modal')
  $('mount').append(player)
  cinema.showModal()
  $('closeBig').focus({preventScroll:true})
  if(playing)start(channel)
}
function restore(){
  if(!enlarged)return
  const {player,slot,button,channel}=enlarged
  const playing=!player.querySelector('video').paused
  enlarged=null
  slot.replaceWith(player)
  document.documentElement.classList.remove('modal')
  button.focus({preventScroll:true})
  if(playing)start(channel)
}
function closePlayer(){
  if(!enlarged)return
  cinema.close()
  restore()
}
cinema.addEventListener('close',()=>{if(!cinema.open)restore()})
cinema.addEventListener('click',e=>{if(e.target===cinema)closePlayer()})
click('closeBig',closePlayer)
click('expandPair',()=>togglePlayer($('dualPlayer'),$('expandPair')))
click('expandOrig',()=>togglePlayer($('originalPlayer'),$('expandOrig')))

let seriesPhase='wind'
const notes={
  jab:'Die rechte Gerade sieht bei 04 und 14 sehr ähnlich aus. Achte auf die Ausgangsposition der Linken. Bei 08 und 09 fehlt eine klare Gerade, deshalb bleiben zwei Plätze frei.',
  wind:'Die ersten fünf Ansätze öffnen weit. 06 und 07 zeigen den Wechsel zum geraderen Beginn. Vergleiche jetzt 11 und 12 mit 13 und 14. Auch im späteren Block holt Alex zweimal deutlich aus.',
  drive:'Vergleiche 04 und 14. Die Faust sinkt in 04 am Ellenbogen vorbei. In 14 bleibt der Unterarm länger quer vor der Stirn. Schau jetzt auf 11 und 12. Beide haben vorher weit ausgeholt.',
  hold:'In den ersten fünf Folgen geht die Faust bis unter das Kinn. Ab 06 steht der linke Unterarm bei den Zweierfolgen auf Gesichtshöhe oder höher. Die Einzelhaken 08 und 09 sind separat markiert.',
  back:'In den ersten fünf Folgen steigt die Faust von unten zurück. Später wandert sie meist vor der Stirn entlang. Beim Einzelhaken 09 kommt sie tiefer zurück. Bei 18 endet die Übung mit dem Absetzen beider Hände.'
}
const cells=EVENTS.map((e,i)=>{
  const tile=document.createElement('button')
  tile.className='cell '+kind(e)
  tile.innerHTML=`<span class="sample"></span><b>${pad(e.id)}</b><span class="cellTime"></span>`
  tile.firstElementChild.style.backgroundPosition=`${i%6*20}% ${Math.floor(i/6)*50}%`
  tile.addEventListener('click',()=>goEvent(e.id,e[seriesPhase]))
  $('contact').append(tile)
  return tile
})
function series(which){
  seriesPhase=which
  $('seriesRead').textContent=notes[which]
  const image=asset('serie-'+which+'.jpg')
  $('contact').style.setProperty('--sheet','url("'+image+'")')
  const name={jab:'Gerade',wind:'Ansatz',drive:'Durchzug',hold:'Endlage',back:'Rückweg'}[which]
  for(const b of $('seriesPhases').children)pressed(b,b.dataset.phase===which)
  cells.forEach((c,i)=>{
    const e=EVENTS[i],f=e[which]
    c.disabled=f===null
    c.lastElementChild.textContent=f===null?'Einzelhaken':sec(f)+' s'
    c.setAttribute('aria-label',f===null?tag(e)+' ohne Gerade':`${tag(e)}, ${name} bei ${timeAt(f)}, ${kindText(e)}`)
    c.title=c.getAttribute('aria-label')
  })
}
for(const b of $('seriesPhases').children)b.addEventListener('click',()=>series(b.dataset.phase))
click('toGrid',()=>{vM.pause();bring($('serie'))})
series('wind')


function setLens(i){lensIndex=i}
const selectLens=initTrainer()
selectLens(0)
initTempo()
initTraining()
fillThirds()
describe(curEvent)
paintMain(mainFrame,true)
const lab=initLab()
const turnModel=initModel()
const chapters=['vergleich','ansatz','film','trainerblick','training']
let visibleChapter='vergleich'
function updateChapter(){
  const horizon=Math.min(innerHeight*.3,$('top').offsetHeight+135)
  let current=chapters[0]
  for(const id of chapters) if($(id).getBoundingClientRect().top<=horizon)current=id
  visibleChapter=current
  for(const b of $('nav').children){
    const active=b.hash==='#'+current
    b.classList.toggle('active',active)
    if(active)b.setAttribute('aria-current','location')
    else b.removeAttribute('aria-current')
  }
}
function menu(open){
  $('nav').classList.toggle('opened',open)
  $('menu').setAttribute('aria-expanded',String(open))
  $('menu').setAttribute('aria-label',open?'Kapitel schließen':'Kapitel öffnen')
  $('menu').innerHTML=icon(open?'close':'menu')
}
click('menu',()=>menu($('menu').getAttribute('aria-expanded')!=='true'))
document.addEventListener('click',e=>{
  if($('nav').classList.contains('opened')&&!e.composedPath().includes($('menu')))menu(false)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
let scheduled=false
function onScroll(){
  if(scheduled)return
  scheduled=true
  requestAnimationFrame(()=>{updateChapter();scheduled=false})
}
addEventListener('scroll',onScroll,{passive:true})
addEventListener('resize',onScroll)
function linkState(){
  updateChapter()
  if(visibleChapter==='ansatz'&&$('schlagbahn').getBoundingClientRect().top<=Math.min(innerHeight*.42,$('top').offsetHeight+180)){
    const mode=$('rows').dataset.mode
    return mode==='arm'?'schlagbahn':'schlagbahn-'+mode
  }
  if(visibleChapter==='vergleich')return `vergleich-${pairIndex+1}-${rel-pair().lo}${isOn($('wide'))?'-ganz':''}${isOn($('trail'))?'':'-ohne'}`
  if(visibleChapter==='ansatz'){
    const limit=Math.min(innerHeight*.42,$('top').offsetHeight+180)
    if($('zipCheck').open&&$('zipCheck').getBoundingClientRect().top<=limit)return lab.hash('jacke')
    if($('gegenprobe').getBoundingClientRect().top<=limit)return lab.hash('gegenprobe')
    if($('modell').getBoundingClientRect().top<=limit)return turnModel.link()
    return lab.hash('ansatz')
  }
  if(visibleChapter==='film'&&$('bezug').getBoundingClientRect().top<=Math.min(innerHeight*.42,$('top').offsetHeight+180))return lab.hash('bezug')
  if(visibleChapter==='film'&&$('messreihe').getBoundingClientRect().top<innerHeight*.45)return lab.hash('messreihe')
  if(visibleChapter==='film'&&$('serie').getBoundingClientRect().top<innerHeight*.45)return 'serie-'+seriesPhase
  if(visibleChapter==='film')return `aktion-${curEvent.id}-${mainFrame}`
  if(visibleChapter==='trainerblick'){
    if(document.querySelector('.tempo').getBoundingClientRect().top<innerHeight*.36)return 'rhythmus'
    return 'blick-'+(lensIndex+1)+(lensIndex===3&&$('pic1').alt.includes('Geraden')?'-start':'')
  }
  if($('basis').open&&$('basis').getBoundingClientRect().top<innerHeight*.65)return 'basis'
  return 'training'
}
click('link',async()=>{
  const link=baseURL+'#'+linkState()
  try{
    await navigator.clipboard.writeText(link)
    toast('Link zur aktuellen Ansicht kopiert')
  }catch{
    $('manualLink').value=link
    $('shareDialog').showModal()
    $('manualLink').select()
  }
})
function readLink(first=false){
  const h=location.hash.slice(1)
  const match=h.match(/^vergleich-([1-4])(?:-(\d{1,2}))?(-ganz)?(-ohne)?$/)
  const event=h.match(/^aktion-(\d{1,2})(?:-(\d{1,4}))?$/)
  const lens=h.match(/^blick-([1-5])(-start)?$/)
  if(first&&!match)showPair(0)
  if(lab.open(h,first)||turnModel.open(h,first)){updateChapter();return}
  if(match){
    const i=Number(match[1])-1
    vM.pause()
    pressed($('trail'),!match[4])
    showPair(i,match[2]===undefined?undefined:PAIRS[i].lo+Number(match[2]),!!match[3])
    if(innerWidth<=980||!first)focusPlayer($('dualPlayer'),first)
  }else if(event&&EVENTS[Number(event[1])-1]){
    goEvent(Number(event[1]),event[2]===undefined?undefined:Number(event[2]),false,first)
  }else if(lens){
    selectLens(Number(lens[1])-1)
    if(lens[1]==='4'&&lens[2])$('changeStep').click()
    bring($('lenses'),first)
  }else if(/^schlagbahn(?:-(path|arm|glove|plain))?$/.test(h)){
    setDetail(h.split('-')[1]||'arm')
    bring($('schlagbahn'),first)
  }else if(/^serie-(jab|wind|drive|hold|back)$/.test(h)){
    series(h.slice(6))
    bring($('serie'),first)
  }else if(h==='rhythmus')bring(document.querySelector('.tempo'),first)
  else if(h==='basis'){$('basis').open=true;bring($('basis'),first)}
  else if(chapters.includes(h))bring($(h),first)
  updateChapter()
}
readLink(true)
addEventListener('hashchange',()=>readLink(false))
if('IntersectionObserver' in window){
  const lazy=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting)){loadMain();lazy.disconnect()}
  },{rootMargin:'140px'})
  lazy.observe($('originalPlayer'))
  const videoVisibility=new IntersectionObserver(entries=>{
    for(const item of entries){
      if(!item.isIntersecting && !enlarged && !item.target.paused && item.target.dataset.seen==='1')item.target.pause()
      item.target.dataset.seen=item.isIntersecting?'1':'0'
    }
  })
  videoVisibility.observe(vP)
  videoVisibility.observe(vM)
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){vM.pause();vP.pause()}
})
