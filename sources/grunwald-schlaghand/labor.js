// Alle Bezugspunkte liegen in Originalpixeln. Keine Interpolation über eine Verdeckung hinweg.
function initLab(){
  const ink=['#ffbf59','#68e0ff']
  const xy=(anchor,f)=>TRACES[anchor].find(([d])=>anchor+d===f).slice(1)
  const frameInfo=(i,n)=>{
    const anchor=i?1188:468
    const [frame,collar,inner,outer,hem,leg,l1,l2]=JACKET[i*16+n]
    return {frame,collar,inner,outer,hem,leg,l1,l2,hand:xy(anchor,frame)}
  }
  const exact=n=>String(n).replace('.',',')
  const approx=x=>Math.round(x/10)*10
  const signed=x=>(x>0?'+':'')+exact(x)
  const saveTable=(name,rows)=>{
    const file=new Blob(['\uFEFF',rows.map(r=>r.map(v=>v==null?'':exact(v)).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(file)
    a.download='Grunwald-'+name+'.csv'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),3500)
  }
  const dot=(p,r=14)=>p?`<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#101825"/>`:''
  const line=(d,dash='')=>`<path d="${d}" ${dash?'stroke-dasharray="'+dash+'"':''}/>`
  const layers=(body,stroke)=>`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#071323" stroke-width="10" opacity=".8">${body}</g><g stroke="${stroke}" stroke-width="4.6">${body}</g></g>`
  const dim=(a,b,y)=>line(`M${a[0]} ${a[1]}V${y} M${b[0]} ${b[1]}V${y}`,'10 11')+line(`M${a[0]} ${y}H${b[0]}M${a[0]} ${y-10}v20M${b[0]} ${y-10}v20`)
  const svg=(start,h,body)=>`<svg aria-hidden="true" viewBox="0 ${start} 576 ${h}">${body}</svg>`
  const pos=(n,nx,ny)=>`${n%nx/(nx-1)*100}% ${Math.floor(n/nx)/(ny-1)*100}%`
  const card=(id,caption,cls)=>{
    const b=document.createElement('button')
    b.className='measurePic '+cls
    b.innerHTML=`<span class="mcPhoto"></span><span class="mcTime"><b>${caption}</b><span>${icon('play')}<time></time></span></span>`
    b.addEventListener('click',()=>goEvent(Number(b.dataset.id),Number(b.dataset.frame)))
    $(id).append(b)
    return b
  }
  const refresh=(b,id,f,label,bg,mark)=>{
    b.dataset.id=id
    b.dataset.frame=f
    b.setAttribute('aria-label',label+', '+timeAt(f)+', im Film öffnen')
    const pic=b.querySelector('.mcPhoto')
    pic.style.backgroundPosition=bg
    pic.innerHTML=mark
    b.querySelector('time').textContent=sec(f)+' s'
  }

  // Arm, Jacke und Bein im gleichen Zeitfenster.
  let step=6,view='arm'
  const twins=[0,1].map(i=>{
    const b=card('maBilder',i?'B · 14':'A · 04',i?'b':'a')
    b.firstElementChild.style.backgroundImage='url("'+asset('start-'+(i+1)+'.jpg')+'")'
    return b
  })
  const readings={
    arm:[
      ['Wo stehen beide Hände?', 'Die Rechte ist vorn. Die Linke liegt vor der Wange. Sie startet in beiden Aufnahmen auf annähernd gleicher Höhe und fast in derselben Bildspalte.'],
      ['Die Wege trennen sich früh.', 'Während die Rechte zurückkommt, wandert bei A die Linke zum Rand. In B steht der Handschuh noch vor dem Oberarm. Beide Brustabzeichen bewegen sich schon.'],
      ['Wo steht die Faust zur Schulter?', 'Das innere Ende des weißen Streifens liegt bei beiden fast in derselben Bildspalte. Der seitliche Abstand zur Faust beträgt bei A rund 220 Pixel und bei B rund 100. Bei B verdeckt der Handschuh noch den Oberarm. Das passt zu dem geraderen Beginn, den Alex beschreibt.'],
      ['Jetzt dreht der Arm in den Bogen.', 'Bei A kommt der Handschuh von weit außen hoch. Bei B steigt er näher vor dem Körper und wird mit der Schulter herumgeführt. Bei +0,33 Sekunden sind die Fäuste fast gleich hoch.'],
      ['Der spätere Bogen verrät nur einen Teil.', 'Beide Fäuste ziehen nun quer nach rechts. Bei A kippt die Linie zur Faust zunehmend nach unten. Bei B bleibt der Arm höher vor dem Kopf. Geh zurück zum Ansatz, um zu sehen, wo sich die Wege zuerst trennen.']
    ],
    brust:[
      ['Die Jacke gibt einen Bezugspunkt.', 'Die innere Kante am weißen Band des roten Brustabzeichens bleibt in allen 32 Bildern erkennbar. An ihr lässt sich verfolgen, wie sich die Brust während der Armbewegung verschiebt.'],
      ['Der Rumpf bewegt sich bei beiden.', 'Die innere Kante des Abzeichens bewegt sich bereits zur Bildmitte, während sich die linke Faust noch senkt. Auch der Saum unten an der Jacke verschiebt sich.'],
      ['Die Brust wandert fast gleich weit.', 'Von +0,17 bis +0,27 Sekunden verschiebt sich die Kante des Abzeichens bei beiden um rund 55 Pixel nach rechts. Die Fäuste bleiben dabei weit auseinander. Der Unterschied lässt sich also nicht allein durch ein seitliches Versetzen des ganzen Körpers erklären.'],
      ['Die Jacke verändert ihre Lage.', 'Bei B neigt sich das Band im roten Abzeichen stärker. Achte gleichzeitig auf den Saum und die Schulter. Seitneigung, Drehung und Stofffalten verändern alle drei Marken.'],
      ['Mehr Körpereinsatz ist eine Aussage über das Zusammenspiel.', 'Alex beschreibt, dass die Drehung bei B mehr zur Kurve des Arms beiträgt. Ein größerer Weg des Brustabzeichens wäre dafür kein notwendiges Merkmal. Die Aufnahme erlaubt keine Aufteilung der Kraft in Prozent.']
    ],
    bein:[
      ['Beide starten fast gleich.', 'In derselben Bildzeile auf Kniehöhe liegt die Mitte des bildlinken Beins bei beiden ungefähr 120 Pixel vom linken Rand entfernt. Die gestrichelte Senkrechte zeigt diese Startposition.'],
      ['Das Bein kommt bei beiden mit.', 'In beiden Bildern wandert die Beinmitte nach rechts. Schau auf den Saum der Jacke darüber. Teile des Körpers bewegen sich gleichzeitig, aber über unterschiedlich lange Wege im Bild.'],
      ['Bei A ist das Bein hier weiter rechts.', 'Nach etwa 0,23 Sekunden hat sich die Beinmitte bei A um rund 85 Pixel verschoben, bei B um rund 55. Eine frühe seitliche Bewegung des Beins ist in diesem Paar gerade bei A gut zu sehen.'],
      ['B holt in der Bildzeile auf.', 'In A verschiebt sich die Beinmitte nach sieben Bildern um etwa 80 Pixel, in B nach neun. Der Abstand von zwei Bildern bleibt erhalten, wenn man 20 Pixel höher oder tiefer misst.'],
      ['Am Ende liegen beide wieder nah beieinander.', 'Am letzten Bild der halben Sekunde hat sich die Beinmitte bei beiden um rund 95 Pixel verschoben. Wer nur das Ende vergleicht, übersieht den zeitlichen Unterschied.']
    ],
    pur:[
      ['Beginne bei der rechten Faust.', 'Die Rechte steht vorn. Behalte jetzt die Linke im Blick, sobald die Rechte zurückkommt.'],
      ['Welcher Handschuh löst sich zur Seite?', 'Achte auf den Bereich zwischen dem Handschuh und dem weißen Schulterstreifen. Wo wird mehr vom Ärmel sichtbar?'],
      ['Wohin zeigt der Oberarm?', 'Bei A siehst du die Länge des Ärmels seitlich im Bild. Bei B verdeckt die Faust einen Teil des Oberarms. Der Arm kann zur Kamera zeigen, obwohl er im Bild kurz aussieht.'],
      ['Schau auf die Vorderseite der Jacke.', 'Wechsle die Bilder einzeln. Wie verändert sich die Ausrichtung der Schulter, während aus dem geraderen Beginn bei B eine Kurve wird?'],
      ['Vergleiche mit dem Anfang.', 'Die spätere Höhe ist leicht zu sehen. Schalte zurück zu +0,20 Sekunden und beschreibe den früheren Unterschied, ohne auf das Ende zu schauen.']
    ]
  }
  const legends={
    arm:['Farbe markiert die linke Faust. Weiß markiert das halsseitige Ende des Schulterstreifens, solange es sichtbar ist.','Die Strecke ist der waagerechte Abstand im Bild. Der Weg zur Kamera und der tatsächliche Gelenkwinkel bleiben offen.'],
    brust:['Weiß markiert das Band am Brustabzeichen und die innere Kante des Jackensaums. Farbe zeigt die Faust.','Die Jacke bewegt sich auf dem Körper. Ihre Marken sind Anhaltspunkte für den Vergleich, keine Gelenkzentren.'],
    bein:['Der Ring markiert die Mitte des Beins in derselben Bildzeile. Die gestrichelte Linie zeigt den Start.','Die Füße sind abgeschnitten. Aus dieser Ansicht folgen keine Aussagen über Fußdrehung, Druck am Boden oder Gewichtsverteilung.'],
    pur:['Die Zeit unter jedem Bild öffnet die Stelle in der Aufnahme.','Beide Seiten beginnen mit der vorgestreckten rechten Faust. Ein Bildschritt dauert hier etwa 0,033 Sekunden.']
  }
  function paintHalf(n=step,mode=view){
    step=clamp(n,0,15);view=mode
    const shown=[frameInfo(0,step),frameInfo(1,step)]
    for(const [i,d] of shown.entries()){
      let body=''
      const start=frameInfo(i,0)
      if(view==='arm'){
        if(d.collar)body+=layers(dim(d.hand,d.collar,552)+dot(d.collar,10),'#fff')
        body+=layers(dot(d.hand,18),ink[i])
      }else if(view==='brust'){
        const stripe=d.outer?line('M'+d.inner.slice(0,2).join(' ')+'L'+d.outer.slice(0,2).join(' '))+dot(d.outer,6):''
        body+=layers(stripe+dot(d.inner,9)+dot(d.hem,10)+line(`M${d.inner[0]} ${d.inner[1]}L${d.hem[0]} ${d.hem[1]}`,'6 11'),'#fff')
        body+=layers(dot(d.hand,17),ink[i])
      }else if(view==='bein'){
        body+=layers(line(`M${start.leg} 818V966`,'10 10')+dot(d.hem,11),'#fff')
        body+=layers(line(`M${start.leg} 910H${d.leg}`)+dot([d.leg,910],20),ink[i])
      }
      refresh(twins[i],i?14:4,d.frame,i?'B, Folge 14':'A, Folge 4',pos(step,4,4),svg(48,928,body))
    }
    const phase=step<2?0:step<6?1:step<8?2:step<11?3:4
    for(const b of $('measureModes').children)pressed(b,view===b.dataset.view)
    for(const [i,b] of [...$('stages').children].entries())pressed(b,i===phase)
    $('anPrev').disabled=step===0
    $('anNext').disabled=step===15
    const time='+'+(PTS[468+step]-PTS[468]).toFixed(2).replace('.',',')+' s'
    progress($('anSeek'),step,time+' nach der Geraden')
    $('anClock').textContent=time
    $('anKey').textContent={arm:'Faust und Schulter',brust:'Brust und Saum',bein:'Bewegung auf Kniehöhe',pur:'Originalausschnitt'}[view]
    $('anCount').textContent=pad(step+1)+' / 16'
    $('anHeading').textContent=readings[mode][phase][0]
    $('anText').textContent=readings[mode][phase][1]
    if(mode==='arm'&&step===7){
      $('anHeading').textContent='Noch ein Bild weiter.'
      $('anText').textContent='Der Schulterstreifen liegt wieder fast in derselben Spalte. Die Faust bei 04 ist jetzt am Rand angeschnitten. Bei 14 bleibt sie nah vor dem Oberarm. Das Muster hängt also nicht an einem einzelnen Bild.'
    }
    $('anLegend').textContent=legends[mode][0]
    $('anLimit').textContent=legends[mode][1]
    const rows=[['Zeit',d=>sec(d.frame)+' s'],['Linke Faust',d=>d.hand[0]],['Schulterstreifen',d=>d.collar?.[0]],['Abstand zur Faust',d=>d.collar?Math.abs(d.hand[0]-d.collar[0]):null],['Brustabzeichen',d=>d.inner[0]],['Saum',d=>d.hem[0]],['Beinmitte',d=>exact(d.leg)]]
    $('pointRows').innerHTML=rows.map(([label,read])=>`<tr><th>${label}</th>${shown.map(d=>'<td>'+(read(d)??'·')+'</td>').join('')}</tr>`).join('')
  }
  for(const b of $('measureModes').children)b.addEventListener('click',()=>paintHalf(step,b.dataset.view))
  for(const b of $('stages').children)b.addEventListener('click',()=>paintHalf(Number(b.dataset.n)))
  click('anPrev',()=>paintHalf(step-1))
  click('anNext',()=>paintHalf(step+1))
  $('anSeek').oninput=e=>paintHalf(+e.target.value)
  click('compareNow',()=>{goPair(0,view==='bein');seekPair(step)})
  click('saveAnalysis',()=>{
    const rows=[['Folge','Bild','Zeit_s','Hand_x','Hand_y','Streifen_x','Streifen_y','Streifen_Toleranz_px','Band_innen_x','Band_innen_y','Band_innen_Toleranz_px','Band_aussen_x','Band_aussen_y','Band_aussen_Toleranz_px','Saum_x','Saum_y','Bein_x_y910','Bein_x_y890','Bein_x_y930']]
    for(const i of [0,1])for(let n=0;n<16;n++){
      const d=frameInfo(i,n)
      rows.push([i?14:4,d.frame,PTS[d.frame],...d.hand,...(d.collar||[null,null,null]),...d.inner,...(d.outer||[null,null,null]),...d.hem,d.leg,d.l1,d.l2])
    }
    saveTable('Ansatz-04-14',rows)
  })
  paintHalf()

  // Das Fenster ist auf den jeweils eigenen Tiefpunkt des Handschuhs ausgerichtet.
  let pairId=0,shift=0
  const windows=[
    ['Gleicher Übergang, andere Richtung','Beide Fäuste sinken zunächst. Am unteren Wendepunkt ist die Bewegung bei 04 schon klar seitlich, bei 14 bleibt sie fast in derselben Spalte. Hier ist der Unterschied vor dem Bogen besonders gut zu sehen.'],
    ['Wie der Zeitbezug täuschen kann','Bei 03 kommt der tiefste Punkt sechs Bilder nach dem Standbild der Geraden. Bei 15 sind es zwei. Vergleicht man beide starr sieben Bilder nach der Geraden, beträgt der seitliche Weg in beiden Fällen rund 32 Pixel. Der eine Arm ist dann schon viel höher.'],
    ['Die schwierigste Gegenprobe','Bei 02 und 12 läuft der Reißverschluss in den mittleren drei Bildern fast gleich weit nach rechts. Die Faust wandert beide Male nach außen. Bei 12 geschieht das anfangs weniger stark. Wenig später holt auch der Arm in 12 weit aus.'],
    ['Der Wechsel zwischen den Varianten','Die beiden Haken folgen direkt aufeinander. In 05 löst sich der Arm deutlich zur Seite. In 06 wandert die Faust um den Tiefpunkt sogar ein Stück nach rechts. Erst danach wird der Bogen deutlich.']
  ]
  const wbuttons=PAIRS.map((p,i)=>{
    const b=document.createElement('button')
    b.textContent=p.ids.map(pad).join(' / ')
    b.onclick=()=>paintWindow(i,0)
    $('windowPairs').append(b)
    return b
  })
  const windowShots=[0,1].map(i=>{
    const row=document.createElement('div')
    row.className='probeRow '+(i?'b':'a')
    row.id='sequence'+i
    $('probeRows').append(row)
    return [0,1,2].map(()=>{
      const b=card(row.id,'','')
      b.firstElementChild.style.backgroundImage='url("'+asset('fenster.jpg')+'")'
      return b
    })
  })
  function paintWindow(id=pairId,by=shift){
    pairId=id;shift=clamp(by,-1,1)
    wbuttons.forEach((b,j)=>pressed(b,j===pairId))
    const [a,b]=DIP[id]
    const marks=['2 davor','1 davor','Tiefpunkt','1 danach','2 danach']
    for(let i=1;i<=3;i++)$('moment'+i).textContent=marks[i+shift]
    $('moves').replaceChildren()
    const pair=PAIRS[id]
    for(const [i,t] of [a,b].entries()){
      const seq=t+shift, frames=[seq-1,seq,seq+1]
      const pts=frames.map(f=>xy(i?pair.b:pair.a,f))
      const nr=pair.ids[i]
      for(const [j,f] of frames.entries()){
        const pic=windowShots[i][j]
        pic.querySelector('b').textContent=pad(nr)
        const marker=layers(dot(pts[j],15)+line(`M${pts[0][0]} 210V634`,'13 13'),ink[i])
        refresh(pic,nr,f,'Folge '+nr,pos((2*id+i)*5+j+shift+1,5,8),svg(120,648,marker))
      }
      const dx=pts[2][0]-pts[0][0], ms=Math.round(1000*(PTS[frames[2]]-PTS[frames[0]]))
      const row=document.createElement('div')
      row.className='moveLine '+(i?'b':'a')
      const desc=Math.abs(dx)<6?'nahezu gleich':(dx<0?'← ':'→ ')+Math.abs(dx)+' px'
      row.innerHTML=`<b>${pad(nr)}</b><div class="moveTrack"><i style="left:${50+Math.min(0,dx)/2}%;width:${Math.abs(dx)/2}%"></i></div><span>${desc}</span>`
      row.title=`${signed(dx)} Pixel in ${ms} Millisekunden. Anfang und Ende sind von Hand markiert.`
      $('moves').append(row)
    }
    $('shiftBack').disabled=shift===-1
    $('shiftNext').disabled=shift===1
    pressed($('centerDip'),shift===0)
    $('probeName').textContent=windows[id][0]
    $('probeWhy').textContent=shift===0?windows[id][1]:shift===-1?[
      'Bis zum Tiefpunkt ist die Faust in 04 schon deutlich auf dem Weg zur Seite. In 14 bleibt sie in diesem Ausschnitt fast in derselben Spalte.',
      'Die Faust in 03 beginnt jetzt seitlich zu wandern. Bei 15 ist der seitliche Weg in den zwei Bildschritten klein.',
      'Beide Fäuste gehen nach links. Sieh dir im nächsten Schritt an, ob 12 den seitlichen Abstand aufholt.',
      'Die Faust in 05 beginnt den Weg zur Seite. In 06 läuft sie am Ende dieses Fensters ein kleines Stück zur Bildmitte.'
    ][id]:[
      'Vom Tiefpunkt aus zieht die Faust in 04 rasch zum Rand. In 14 steigt sie mit viel weniger seitlichem Weg vor dem Oberarm an.',
      'Bei 03 setzt sich der weite Weg zur Seite fort. Bei 15 gewinnt die Faust in denselben beiden Bildschritten vor allem an Höhe.',
      'Die Faust in 12 öffnet sich nun ebenfalls weit. Der Weg ist noch kleiner als bei 02. Dort ist die Hand im letzten Bild bereits angeschnitten.',
      'Bei 05 nähert sich die Faust dem linken Rand und steigt an. Bei 06 bewegt sie sich nach rechts im Bild.'
    ][id]
    $('probeLimits').textContent=shift===0?'Die Senkrechte zeigt die erste Faustposition jeder Reihe. Die beiden Schritte dauern hier rund 0,067 Sekunden. Kleine Unterschiede liegen in der Unschärfe.':'Das Fenster liegt ein Bild '+(shift<0?'früher':'später')+' als in der Ausgangsansicht. Die Länge der Balken ändert sich. Die Richtung der Faust im Bild ist keine Angabe zur Schlagkraft.'
  }
  click('shiftBack',()=>paintWindow(pairId,shift-1))
  click('shiftNext',()=>paintWindow(pairId,shift+1))
  click('centerDip',()=>paintWindow(pairId,0))
  paintWindow()

  // Die Bildebene jeder Kombination hat ihren eigenen Start. Verdeckte Handschuhe bleiben Lücken.
  const crossing=(i,j,threshold)=>{
    const row=ZIP_X[i*2+j],anchor=j?PAIRS[i].b:PAIRS[i].a
    const k=row.findIndex((x,n)=>n>0&&n<row.length-1&&row[n-1]<threshold&&x>=threshold)
    const f=DIP[i][j]+k-2
    const [xa,ya]=xy(anchor,f-1),[xb,yb]=xy(anchor,f+1)
    return {id:PAIRS[i].ids[j],f,dx:xb-xa,dy:yb-ya,before:row[k-1],after:row[k+1],at:row[k]}
  }
  function zipControl(col){
    progress($('zipSeek'),col-244,'Bildspalte '+col)
    $('zipValue').textContent='Bildspalte '+col
    $('zipRows').replaceChildren()
    PAIRS.forEach((p,i)=>{
      const tr=document.createElement('tr')
      tr.innerHTML='<th>'+p.ids.map(pad).join(' / ')+'</th>'
      for(let j=0;j<2;j++){
        const d=crossing(i,j,col),b=document.createElement('button')
        b.textContent=(d.dx<0?'← ':'→ ')+Math.abs(d.dx)+' px'
        b.title='Folge '+d.id+', '+timeAt(d.f)+' im Film öffnen'
        b.setAttribute('aria-label',b.title+', '+signed(d.dx)+' Pixel')
        b.className=j?'ice':'amber'
        b.onclick=()=>goEvent(d.id,d.f)
        tr.insertCell().append(b)
      }
      $('zipRows').append(tr)
    })
  }
  $('zipSeek').oninput=e=>zipControl(244+Number(e.target.value))
  click('zipSave',()=>{
    const rows=[['Spalte','Folge','Bild_davor','Bild_Mitte','Bild_danach','Zeit_Mitte_s','Dauer_ms','Jacke_davor','Jacke_Mitte','Jacke_danach','Faust_dx','Faust_dy']]
    for(let col=244;col<=254;col++)for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const d=crossing(i,j,col)
      rows.push([col,d.id,d.f-1,d.f,d.f+1,PTS[d.f],Math.round((PTS[d.f+1]-PTS[d.f-1])*1e6)/1000,d.before,d.at,d.after,d.dx,d.dy])
    }
    saveTable('Zeitfenster-Jacke',rows)
  })
  zipControl(250)

  const gap=d=>d[1]===null?null:d[3]-d[1]
  const runs=Object.entries(RUNS).map(([id,rows],i)=>{
    const start=rows[1],series=rows.slice(1).filter(d=>d[1]!==null).sort((a,b)=>gap(b)-gap(a))
    const [peak,second]=series,range=rows.slice(0,3).flatMap(d=>[gap(peak)-gap(d),gap(second)-gap(d)])
    return {i,id:+id,rows,start,peak,second,range,missing:rows.some(d=>d[1]===null),value:gap(peak)-gap(start)}
  })
  let runId=4
  const barButtons=runs.map(d=>{
    const b=document.createElement('button')
    b.className='gainBar '+(d.value>150?'a':'b')
    b.dataset.id=d.id
    b.innerHTML=`<span>${pad(d.id)}</span><i><em style="width:${100*d.value/300}%"></em></i><b>${d.missing?'≥ ':''}${d.missing?d.value:approx(d.value)}</b>`
    b.title=`Folge ${d.id}, ${d.missing?'mindestens '+d.value:'rund '+approx(d.value)} Pixel. Beide Messbilder anzeigen.`
    b.setAttribute('aria-label',b.title)
    b.addEventListener('click',()=>{
      choose(d.id)
      if(innerWidth<761&&document.querySelector('.evidencePane').getBoundingClientRect().bottom>innerHeight)bring(document.querySelector('.evidencePane'))
    })
    $('gainBars').append(b)
    return b
  })
  const pairPics=[0,1].map(i=>{
    const b=card('gainPics',i?'Öffnung':'Gerade','')
    b.firstElementChild.style.backgroundImage='url("'+asset('serie-punkte.jpg')+'")'
    return b
  })
  const how=x=>Math.abs(x)<6?'bleibt fast in derselben Bildspalte':`geht rund ${approx(Math.abs(x))} px nach ${x<0?'links':'rechts'}`
  function choose(id=4,marked=isOn($('gainMarks'))){
    const d=runs.find(r=>r.id===id)||runs.find(r=>r.id===4)
    runId=d.id
    pressed($('gainMarks'),marked)
    $('gainLabel').textContent='Folge '+pad(d.id)
    $('gainMarks').innerHTML=icon('aim')+(marked?'Linien aus':'Linien an')
    barButtons.forEach((b,i)=>pressed(b,i===d.i))
    document.querySelectorAll('[data-run]').forEach(b=>pressed(b,+b.dataset.run===d.id))
    for(const [i,[f,x,y,z]] of [d.start,d.peak].entries()){
      const glove=[x,y],zip=[z,600]
      const marks=layers(dim(glove,zip,683),'#fff')+layers(dot(glove,18),ink[0])+layers(dot(zip,11),ink[1])
      refresh(pairPics[i],d.id,f,'Folge '+d.id+(i?', größte sichtbare Öffnung':', Gerade'),pos(2*d.i+i,8,4),svg(48,720,marked?marks:''))
    }
    const dx=d.peak[1]-d.start[1],dz=d.peak[3]-d.start[3]
    $('gainSum').innerHTML=`<div><span>Gerade</span><strong>${gap(d.start)} px</strong></div><div><span>Öffnung</span><strong>${gap(d.peak)} px</strong></div><div><span>Zuwachs</span><strong>${d.missing?'≥ ':''}${d.value} px</strong></div>`
    const note=d.missing?'Die Hand ist zwischendurch außerhalb des Bilds. Das zweite Bild zeigt sie beim Wiederauftauchen.':d.id===11||d.id===12?'Der breite Ansatz und die spätere hohe Rückkehr treffen hier zusammen.':dx>0?'Beide gehen in dieselbe Richtung. Der Reißverschluss verschiebt sich weiter, deshalb wächst der Abstand trotzdem.':'Faust und Jacke bewegen sich in entgegengesetzte Richtungen.'
    $('gainRead').textContent='Die Faust '+how(dx)+', der Reißverschluss '+how(dz)+'. '+note
  }
  for(const b of document.querySelectorAll('[data-run]'))b.onclick=()=>choose(+b.dataset.run)
  click('gainMarks',()=>choose(runId,!isOn($('gainMarks'))))
  click('playGain',()=>goEvent(runId,undefined,true))
  click('seriesSave',()=>{
    const rows=[['Folge','Bild','Zeit_s','Position','Faust_X','Faust_Y','Jacke_X_bei_Y600','Abstand_px','Mehr_als_Start_px','Minimum_Kontrolle_px','Maximum_Kontrolle_px']]
    for(const d of runs)for(const r of d.rows){
      const what=r===d.rows[0]?'Kontrolle davor':r===d.start?'Gerade':r===d.peak?'Groesster Abstand':r===d.second?'Zweiter Wert':r[1]==null?'Verdeckt':'Verlauf'
      rows.push([d.id,r[0],PTS[r[0]],what,r[1],r[2],r[3],gap(r),gap(r)===null?null:gap(r)-gap(d.start),Math.min(...d.range),Math.max(...d.range)])
    }
    saveTable('16-Folgen',rows)
  })
  choose()
  // Spur bezogen auf die Kamera oder auf die waagerechte Lage der Jacke.
  const refIds=[4,14,16,17,18]
  const refGroups=[
    [[14,18],'In 14 und 18 wächst der seitliche Abstand zur Jacke fast gleich stark. Beobachte die farbige Spur bei feststehender Kamera. In welche Richtung hat sich die Faust jeweils bewegt?'],
    [[4,14],'Hier lässt sich eine Erklärung prüfen. Entsteht der Unterschied nur, weil Alex den Oberkörper in einer Aufnahme weiter zur Seite bewegt? Halte den Reißverschluss fest und gehe die Bilder durch.'],
    [[16,17],'Bei beiden nimmt der Abstand zur Jacke um genau 111 Pixel zu. Selbst bei gleichem Messwert und gleicher Bildzahl können Hand und Oberkörper unterschiedliche Wege genommen haben.']
  ]
  const refPics=[0,1].map(i=>{
    const b=card('refPics','',i?'b':'a')
    b.firstElementChild.style.setProperty('--photo','url("'+asset('bezug.jpg')+'")')
    return b
  })
  let group=0,mode='bild',at=-1
  const refBtns=refGroups.map(([[a,b]],j)=>{
    const el=document.createElement('button')
    el.textContent=pad(a)+' / '+pad(b)
    el.onclick=()=>drawRef(j,mode,-1)
    $('refPairs').append(el)
    return el
  })
  const refLabel=v=>Math.abs(v)<6?'≈ 0':(v<0?'← ':'→ ')+Math.abs(v)
  function drawRef(index=group,which=mode,n=at){
    group=index;mode=which;at=clamp(n,-1,9)
    const [ids,lead]=refGroups[group]
    const lock=mode==='jacke'
    const result=[]
    const heads=$('refTable').tHead.rows[0].cells
    const peak=at<0
    $('refLead').textContent=lead
    for(const [i,id] of ids.entries()){
      const d=runs.find(d=>d.id===id),s=d.start
      const k=peak?d.peak[0]-s[0]:at
      const [f,x,y,z]=d.rows[k+1]
      const dx=x-s[1],dz=z-s[3]
      const X=lock?324:z,off=X-z
      const path=d.rows.slice(1,k+2).map(([f,x,y,z])=>[x+(lock?324-z:0),y])
      const end=path.at(-1),start=path[0]
      result.push([dx,dz,dx-dz])
      const b=refPics[i]
      b.querySelector('b').textContent=pad(id)+' · +'+k
      heads[i+1].textContent='Folge '+pad(id)
      const trail=layers(line('M'+path.map(p=>p.join(' ')).join('L'))+dot(start,14)+dot(end,12),ink[i])
      const zip=layers(line(`M${X} 485V674`,'9 12')+line(`M${X-18} 600H${X+18} M${X} 582v36`),'#fff')
      const ring=`<circle cx="${start[0]}" cy="${start[1]}" r="10" fill="#121928"/><circle cx="${end[0]}" cy="${end[1]}" r="10" fill="${ink[i]}"/>`
      refresh(b,id,f,'Folge '+id+', '+k+' Bilder nach der Geraden',pos(refIds.indexOf(id)*10+k,10,5),svg(48,720,zip+trail+ring))
      // Nur den Hintergrund verschieben. Die Markierungen sind bereits umgerechnet.
      b.firstElementChild.style.setProperty('--shift',off/576*100+'%')
    }
    const names=['Faust','Reißverschluss','Faust zur Jacke']
    $('refData').innerHTML=names.map((label,j)=>`<tr class="${(lock?2:0)===j?'refActive':''}"><th>${label}</th>${result.map(v=>'<td>'+refLabel(v[j])+' px</td>').join('')}</tr>`).join('')
    refBtns.forEach((b,j)=>pressed(b,j===index))
    for(const b of $('refMode').children)pressed(b,b.dataset.ref===mode)
    pressed($('refPeak'),peak)
    pressed($('refEqual'),!peak)
    $('refRail').hidden=peak
    const step=peak?[7,8,8][group]:at
    $('refPrev').disabled=step<=0
    $('refNext').disabled=step>=9
    $('refClock').textContent=peak?'Je Maximum':'+'+step+(step===1?' Bild':' Bilder')
    progress($('refSeek'),step,peak?'Jeweils größte Öffnung, Bildschritte je Seite im Bild':$('refClock').textContent)
    const main=[
      'Bei 14 wandert die Faust 19 Pixel nach rechts. Bei 18 geht sie 44 Pixel nach links. Bezieht man beide auf die Jacke, liegen die seitlichen Wege nach außen mit 116 und 106 Pixeln nah beieinander. Die größte Öffnung kommt bei 18 zwei Bilder früher.',
      'Die Jacke wandert bei 14 sogar etwas weiter nach rechts. Trotzdem öffnet die Faust bei 04 relativ zur Jacke etwa doppelt so weit. Allein durch den Versatz des Rumpfs lässt sich der weite Ansatz bei 04 also nicht erklären.',
      'In 16 geht die Faust 15 Pixel nach links und die Jacke 96 nach rechts. In 17 sind es 31 und 80 Pixel. Wechsle den Bezug. Die seitlichen Endwerte stimmen überein, die Höhe der Fäuste und die Wege dorthin unterscheiden sich.'
    ]
    const special=[
      'Jetzt liegen beide Reißverschlüsse fast in derselben Spalte. Die Faust in 18 steht bereits weiter außen und höher. Zwei Bilder später hat 14 den Abstand zur Jacke aufgeholt.',
      'Beide Reißverschlüsse sind rund 110 Pixel nach rechts gewandert. Die Faust steht in 04 nun 130 Pixel weiter links, in 14 etwa 8 Pixel weiter rechts als zu Beginn. Das ist der Unterschied, bevor beide Arme durchziehen.',
      main[2]
    ]
    $('refExplain').textContent=peak?main[group]:at===[7,8,8][group]?special[group]:at===0?'Beide Reihen beginnen mit der vorgestreckten Rechten. Der offene Ring und die Faust liegen noch übereinander.':'Lies die Pfeile von der Geraden bis zu diesem Bild. Wechsle zwischen Kamera und Jacke, ohne den Zeitpunkt zu ändern. Welche Bewegung bleibt sichtbar?'
    $('refHint').textContent=lock?'Die Bilder sind seitlich verschoben. Die farbige Spur zeigt, wie die Faust sich zur Jacke bewegt. Schraffierte Flächen liegen außerhalb der Aufnahme.':'Die Kamera bleibt fest. Die Spur folgt der Faust im Originalbild. Die Pfeile zeigen die Richtung seit der Geraden.'
  }
  for(const b of $('refMode').children)b.onclick=()=>drawRef(group,b.dataset.ref)
  $('refSeek').oninput=e=>drawRef(group,mode,+e.target.value)
  click('refPrev',()=>drawRef(group,mode,+$('refSeek').value-1))
  click('refNext',()=>drawRef(group,mode,+$('refSeek').value+1))
  click('refEqual',()=>drawRef(group,mode,[7,8,8][group]))
  click('refPeak',()=>drawRef(group,mode,-1))
  drawRef()

  const hashes={
    jacke:()=>'jacke-'+(244+Number($('zipSeek').value)),
    bezug:()=>group===0&&mode==='bild'&&at<0?'bezug':`bezug-${group+1}-${mode}-${at===-1?'max':at}`,
    ansatz:()=>step===6&&view==='arm'?'ansatz':`ansatz-${step}-${view}`,
    gegenprobe:()=>pairId===0&&shift===0?'gegenprobe':`gegenprobe-${pairId+1}-${shift+1}`,
    messreihe:()=>runId===4&&isOn($('gainMarks'))?'messreihe':'messreihe-'+runId+(isOn($('gainMarks'))?'':'-pur')
  }
  function open(h,first){
    let m,el
    if((m=h.match(/^jacke-(24[4-9]|25[0-4])$/))){
      zipControl(+m[1]);$('zipCheck').open=true
      el='zipCheck'
    }else if((m=h.match(/^bezug(?:-([1-3])-(bild|jacke)-(max|[0-9]))?$/))){
      drawRef(m[1]?+m[1]-1:0,m[2]||'bild',m[3]&&m[3]!=='max'?+m[3]:-1)
      el='bezug'
    }else if((m=h.match(/^ansatz(?:-(\d{1,2})-(arm|brust|bein|pur))?$/))){
      paintHalf(m[1]===undefined?6:+m[1],m[2]||'arm')
      el='ansatz'
    }else if((m=h.match(/^gegenprobe(?:-([1-4])-([0-2]))?$/))){
      paintWindow(m[1]?+m[1]-1:0,m[2]===undefined?0:+m[2]-1)
      el='gegenprobe'
    }else if((m=h.match(/^messreihe(?:-(\d{1,2})(-pur)?)?$/))){
      choose(+m[1]||4,!m[2])
      el='messreihe'
    }
    if(!el)return false
    const dest=el==='messreihe'&&m[1]&&innerWidth<=760?document.querySelector('.evidencePane'):$(el)
    bring(dest,first)
    return true
  }
  return {hash:id=>hashes[id](),open}
}
