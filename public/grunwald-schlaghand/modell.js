// Geometrisches Gedankenexperiment in der horizontalen Ebene.
// Beide Armskizzen erhalten absichtlich denselben Verlauf der Körperdrehung.
// Die Koordinaten und Zeitanteile dieses Modells sind keine Daten des Videos.
function initModel(){
  const cx=151,cy=217
  const rotate=([x,y],a)=>[cx+x*Math.cos(a)-y*Math.sin(a),cy+x*Math.sin(a)+y*Math.cos(a)]
  const ease=x=>x*x*(3-2*x)
  const angle=t=>.74*ease(clamp((t-.35)/.65,0,1))
  const fixed=(i,t)=>{
    if(i===1)return [-38,-62-77*(1-(1-t)**1.5)]
    const u=1-t
    return [-38*u**3-3*131*u*u*t-3*156*u*t*t-26*t**3,-62*u**3-3*46*u*u*t-3*146*u*t*t-139*t**3]
  }
  const point=(i,t,on)=>rotate(fixed(i,t),on?angle(t):0)
  const path=(i,t,on)=>Array.from({length:81},(_,k)=>point(i,k/80*t,on).map(v=>v.toFixed(2)).join(',')).join(' ')
  let n=91,rot=true,animation=null
  function picture(i,t){
    const tone=i?'#68e0ff':'#ffbf59'
    const a=rot?angle(t):0
    const [x,y]=point(i,t,rot)
    const [lx,ly]=rotate([-45,0],a)
    const [sx,sy]=point(i,0,false)
    const dots=[.17,.35,.55,.72,.90].filter(k=>k<t-.05).map(k=>{
      const [x,y]=point(i,k,rot)
      return `<circle cx="${x}" cy="${y}" r="3" fill="${tone}" stroke="#09111f" stroke-width="1.5"/>`
    }).join('')
    const grid=Array.from({length:9},(_,j)=>`M${30*j+30} 18V278M18 ${30*j+25}H282`).join('')
    return `<path d="${grid}" fill="none" stroke="#7186a4" stroke-opacity=".105"/>
      <path d="M151 62V19m-6 7 6-7 6 7" fill="none" stroke="#91a2bc" stroke-width="2.5" stroke-linecap="round"/>
      <g transform="translate(${cx} ${cy}) rotate(${a*180/Math.PI})">
       <path d="M-50 13Q-68 -5 -48 -16Q-8 -27 43 -17Q69 -9 50 12Q8 38 -50 13Z" fill="#24374f" stroke="#495e7d" stroke-width="2"/>
       <path d="M-45 0H45" stroke="#d3e2f4" stroke-width="5.5" stroke-linecap="round"/>
       <circle cx="-45" r="7" stroke="${tone}" stroke-width="2.3" fill="#24374f"/><circle cx="45" r="5" fill="#c0d0e7"/>
       <circle r="19" fill="#101b2c" stroke="#627794" stroke-width="2.5"/>
       <path d="M-7 -16 L0 -26 7 -16" fill="#9db0ca"/>
      </g>
      <polyline points="${path(i,1,!rot)}" fill="none" stroke="#8396af" stroke-width="2.5" stroke-dasharray="6 7"/>
      <polyline points="${path(i,1,rot)}" fill="none" stroke="${tone}" stroke-opacity=".2" stroke-width="3"/>
      <path d="M${lx} ${ly}L${x} ${y}" stroke="${tone}" stroke-width="1.7" opacity=".46" stroke-dasharray="3 5"/>
      <polyline points="${path(i,t,rot)}" fill="none" stroke="${tone}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${sx}" cy="${sy}" r="5" stroke="${tone}" fill="#101b2c" stroke-width="2.5"/>
      ${dots}
      <circle cx="${x}" cy="${y}" r="12" fill="${tone}" stroke="#0a1220" stroke-width="3"/>
      <circle cx="${x}" cy="${y}" r="3.5" fill="#0c1625"/>`
  }
  function draw(){
    const t=n/100
    $('sketchA').innerHTML=picture(0,t)
    $('sketchB').innerHTML=picture(1,t)
    const title=n===0?'Ausgangslage':n<36?'Ansatz':n<70?'Übergang':'Durchzug'
    $('turnStatus').textContent=title
    progress($('turnSeek'),n,title+', '+n+' Prozent')
  }
  function change(on){
    rot=on
    for(const b of $('turnModes').children)pressed(b,(b.dataset.turn==='mit')===rot)
    $('turnQuestion').textContent=rot?'Wie wird daraus eine Kurve?':'Was bleibt, wenn die Schultern feststehen?'
    $('turnAnswer').textContent=rot?'Beim Eindrehen wandert die linke Schulter vor. Gleichzeitig dreht sich die Richtung, in die der Arm zeigt. So kann eine Faust, die relativ zum Oberkörper gerade läuft, im Raum einen Bogen beschreiben. Schalte auf „Schultern fest“ und vergleiche die Spuren.':'Bei A bleibt der seitliche Bogen des Arms erhalten. Bei B bleibt in dieser vereinfachten Skizze eine Gerade. Die gestrichelte Spur zeigt, welchen Weg die Faust mit der Drehung nehmen würde. Bei Alex überlagern sich beide Bewegungen.'
    draw()
  }
  function stop(){
    if(animation!==null)cancelAnimationFrame(animation)
    animation=null
    $('turnPlay').innerHTML=icon('play')
    $('turnPlay').setAttribute('aria-label','Modell abspielen')
    $('turnPlay').title='Modell langsam abspielen'
  }
  for(const b of $('turnModes').children)b.onclick=()=>change(b.dataset.turn==='mit')
  $('turnSeek').oninput=e=>{stop();n=Number(e.target.value);draw()}
  click('turnRestart',()=>{stop();n=0;draw()})
  click('turnPlay',()=>{
    if(animation!==null){stop();return}
    if(n>=90)n=0
    const start=performance.now()-n*39
    $('turnPlay').innerHTML=icon('pause')
    $('turnPlay').title='Modell anhalten'
    $('turnPlay').setAttribute('aria-label','Modell anhalten')
    function tick(time){
      n=clamp(Math.round((time-start)/39),0,100)
      draw()
      if(n===100){stop();return}
      animation=requestAnimationFrame(tick)
    }
    animation=requestAnimationFrame(tick)
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  if('IntersectionObserver' in window)new IntersectionObserver(items=>{
    if(!items[0].isIntersecting&&animation!==null)stop()
  }).observe($('turnSeek'))
  change(true)
  return {
    link:()=>rot&&n===91?'modell':`modell-${rot?'mit':'fest'}-${n}`,
    open:(h,first)=>{
      const m=h.match(/^modell(?:-(mit|fest)-(\d{1,3}))?$/)
      if(!m)return false
      stop()
      n=clamp(Number(m[2]??91),0,100)
      change(m[1]!=='fest')
      bring($('modell'),first)
      return true
    }
  }
}
