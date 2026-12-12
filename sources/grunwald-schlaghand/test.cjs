// Playwright. Node benötigt Chromium und WebKit mit H.264. Keine Tonwiedergabe.
const assert=require('node:assert/strict')
const pw=require('playwright')
const url=process.argv[2]||'http://127.0.0.1:8461/'
const offline=url.startsWith('file:')
const origin=new URL(url).origin
const browserNames=process.env.BROWSERS?.split(',')||['chromium','webkit']
const configs=[[1366,850],[390,844]]
const errors=[]
async function run(browser,name,width,height){
  const mobile=width<=760
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
  const msg=[name,width,offline?'offline':origin].join(' ')
  p.setDefaultTimeout(offline?16000:60000)
  // Der Test liest den generierten Link, ohne die Zwischenablage zu ändern.
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copiedURL=url}}})
  })
  const problems=[]
  const click=async selector=>p.locator(selector).click()
  const check=async fn=>assert.ok(await p.evaluate(fn),String(fn))
  const wait=async fn=>p.waitForFunction(fn)
  const stable=async id=>{
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
    await p.waitForFunction(id=>{
    const v=document.getElementById(id)
    return v.readyState>=2&&!v.seeking&&!v.error&&v.paused
    },id)
  }
  const assertFit=async ()=>{
    const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('body *:not(svg *)')).filter(e=>{
      const r=e.getBoundingClientRect()
      return r.width>0&&r.right>innerWidth+3&&!e.closest('.viewport')&&!e.closest('dialog')
    }).map(e=>[e.id,e.className?.baseVal||e.className,e.getBoundingClientRect().right]).slice(0,6))
    assert.deepEqual(bad,[])
    await check(()=>document.documentElement.scrollWidth<=innerWidth+1)
  }
  p.on('pageerror',err=>problems.push(err.message))
  p.on('response',r=>{if(r.status()>=400) problems.push([r.status(),r.url().slice(0,150)])})
  p.on('request',req=>{
    const u=req.url()
    if(/^https?:/.test(u)&&(offline||new URL(u).origin!==origin))problems.push('Externer Abruf '+u.slice(0,100))
    if(offline&&u.startsWith('file:')&&u.split('#')[0]!==url.split('#')[0])problems.push('Andere Datei '+u.slice(0,180))
  })
  const imageReady=async id=>p.evaluate(async id=>{
    const im=document.getElementById(id)
    await im.decode()
    if(!im.naturalWidth)throw Error('Standbild nicht dekodiert: '+id)
  },id)
  let label='Start'
  try{
    if(offline)await p.context().setOffline(true)
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
    await p.evaluate(()=>document.fonts.ready)
    await stable('pairMovie')
    await assertFit()
    await check(()=>document.fonts.check('800 60px Barlow')&&document.fonts.check('500 16px Inter'))
    await check(()=>[...document.querySelectorAll('video')].every(v=>v.muted&&!v.autoplay))
    await check(()=>document.querySelectorAll('.picker').length===4&&document.querySelectorAll('.slot').length===18&&document.querySelectorAll('.cell').length===18)
    await check(()=>$('pairSeek').value==='24'&&$('stampA').textContent.includes('15,80')&&$('stampB').textContent.includes('39,80')&&$('still').hidden)
    await check(()=>document.querySelectorAll('[id]').length===new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size)
    label='Ablauf im Vergleich'
    await click('#playPair')
    await wait(()=>!$('pairMovie').paused&&$('pairMovie').currentTime>.08&&$('pairMovie').currentTime<.9)
    await click('#playPair')
    await stable('pairMovie')
    await check(()=>$('playPair').getAttribute('aria-label').includes('abspielen'))
    for(let i=0;i<4;i++){
      label='Vergleich '+(i+1)
      await click(`.picker:nth-child(${i+1})`)
      await stable('pairMovie')
      assert.equal(await p.evaluate(()=>pairIndex),i)
      for(let j=0;j<5;j++){
        await click(`#phaseBtns button:nth-child(${j+1})`)
        await stable('pairMovie')
        await check(()=>Math.abs($('pairMovie').currentTime*30-Number($('pairSeek').value)-.25)<.2)
        assert.equal(await p.evaluate(()=>rel),await p.evaluate(j=>pair().phases[j][0],j))
      }
      const start=await p.evaluate(()=>rel)
      await click('#nextP')
      await stable('pairMovie')
      assert.equal(await p.evaluate(()=>rel),start+1)
      await click('#prevP')
      await stable('pairMovie')
      assert.equal(await p.evaluate(()=>rel),start)
    }
    await click('#trail')
    await check(()=>!$('traces').childElementCount)
    await click('#trail')
    await check(()=>$('traces').childElementCount===2)
    await click('#wide')
    await check(()=>$('dualScreen').classList.contains('wide'))
    await click('#wide')
    label='Großansicht'
    await click('#expandPair')
    await check(()=>$('cinema').open&&$('mount').contains($('dualPlayer')))
    await click('#prevP')
    await click('#closeBig')
    await check(()=>!$('cinema').open&&document.querySelector('.topgrid').contains($('dualPlayer')))
    label='Sprung zur Originalstelle'
    let expected=await p.evaluate(()=>pair().a+rel)
    await click('#stampA')
    await stable('mainMovie')
    assert.equal(await p.evaluate(()=>mainFrame),expected)
    await check(()=>frameAt($('mainMovie').currentTime)===mainFrame)
    await click('#expandOrig')
    await check(()=>$('cinema').open&&$('mount').contains($('originalPlayer')))
    await click('#nextM')
    await stable('mainMovie')
    assert.equal(await p.evaluate(()=>mainFrame),expected+1)
    await p.keyboard.press('Escape')
    await wait(()=>!$('cinema').open&&document.querySelector('.filmGrid').contains($('originalPlayer')))
    label='Erste halbe Sekunde'
    await click('.toDetail')
    await wait(()=>linkState()==='ansatz')
    await check(()=>$('anSeek').value==='6'&&$('anClock').textContent==='+0,20 s')
    await check(()=>[...$('maBilder').children].every((b,i)=>Number(b.dataset.frame)===[474,1194][i]))
    for(const mode of ['brust','bein','pur','arm']){
      await click('#measureModes [data-view='+mode+']')
      for(const n of [0,4,6,9,14]){
        await click('#stages [data-n="'+n+'"]')
        assert.equal(await p.evaluate(()=>$('anSeek').value),String(n))
        await check(()=>!$('anText').textContent.includes('undefined'))
      }
      await assertFit()
    }
    await click('#anNext')
    await check(()=>$('anNext').disabled&&$('maBilder').children[0].dataset.frame==='483')
    await click('#anPrev')
    await click('#stages [data-n="6"]')
    await click('#anData summary')
    await check(()=>$('pointRows').children[3].children[1].textContent==='220'&&$('pointRows').children[3].children[2].textContent==='99')
    await assertFit()
    await click('#anData summary')
    await click('#maBilder button:nth-child(2)')
    await stable('mainMovie')
    await check(()=>mainFrame===1194&&curEvent.id===14)
    await click('#compareNow')
    await stable('pairMovie')
    await check(()=>pairIndex===0&&rel===6)
    label='Bewegungsmodell'
    await click('.labLinks a[href="#modell"]')
    await wait(()=>linkState()==='modell')
    const spread=id=>p.evaluate(id=>{
      const trace=[...$(id).querySelectorAll('polyline')].at(-1)
      const xs=trace.getAttribute('points').split(' ').map(el=>Number(el.split(',')[0]))
      return Math.max(...xs)-Math.min(...xs)
    },id)
    assert.ok(await spread('sketchB')>50)
    await click('#turnModes [data-turn=fest]')
    assert.ok(await spread('sketchA')>50)
    assert.equal(await spread('sketchB'),0)
    await click('#turnRestart')
    await check(()=>$('turnSeek').value==='0')
    await click('#turnPlay')
    await wait(()=>+$('turnSeek').value>5)
    await click('#turnPlay')
    await check(()=>$('turnPlay').getAttribute('aria-label')==='Modell abspielen')
    await click('#turnModes [data-turn=mit]')
    await assertFit()
    label='Gegenproben'
    for(let i=0;i<4;i++){
      await click('#windowPairs button:nth-child('+(i+1)+')')
      const checkWindow=async delta=>{
        const frames=await p.evaluate(()=>Array.from($('probeRows').querySelectorAll('button'),b=>Number(b.dataset.frame)))
        const expected=await p.evaluate(({i,delta})=>DIP[i].flatMap(f=>[-1,0,1].map(n=>n+f+delta)),{i,delta})
        assert.deepEqual(frames,expected)
        await check(()=>Array.from($('probeRows').querySelectorAll('svg')).every(el=>!/(NaN|undefined|null)/.test(el.outerHTML)))
      }
      await checkWindow(0)
      await click('#shiftBack')
      await checkWindow(-1)
      await click('#centerDip')
      await click('#shiftNext')
      await checkWindow(1)
      await assertFit()
    }
    await click('#sequence1 button:nth-child(2)')
    await stable('mainMovie')
    await check(()=>mainFrame===644&&curEvent.id===6)
    label='Zeitbezug über die Jacke'
    await click('#zipCheck summary')
    await check(()=>$('zipRows').querySelectorAll('button').length===8)
    await check(()=>$('zipRows').rows[0].cells[1].textContent.includes('78 px'))
    await assertFit()
    await click('#zipRows tr:first-child button.amber')
    await stable('mainMovie')
    await check(()=>mainFrame===473&&curEvent.id===4)
    await click('#zipCheck summary')
    label='Reißverschluss und Faust'
    await check(()=>$('gainBars').children.length===16)
    for(const id of [1,2,4,7,11,12,14,18]){
      await click('#gainBars [data-id="'+id+'"]')
      assert.equal(await p.evaluate(()=>$('gainLabel').textContent),'Folge '+String(id).padStart(2,'0'))
      await check(()=>$('gainPics').children[0].dataset.id===String(Number($('gainLabel').textContent.split(' ')[1])))
      await assertFit()
    }
    await click('.quickRefs button[data-run="14"]')
    await click('#gainMarks')
    await check(()=>!$('gainPics').querySelectorAll('circle').length)
    await click('#gainMarks')
    await click('#gainPics button:nth-child(2)')
    await stable('mainMovie')
    await check(()=>mainFrame===1196&&curEvent.id===14)
    await click('#sensitivity summary')
    await assertFit()
    await click('#sensitivity summary')
    label='Bewegung zur Jacke'
    await click('a[href="#bezug"]')
    await wait(()=>linkState()==='bezug')
    await check(()=>$('refRail').hidden&&$('refData').textContent.includes('116 px'))
    const checkRef=async()=>check(()=>Array.from($('refPics').children).every(b=>{
      const r=RUNS[b.dataset.id].find(r=>r[0]===Number(b.dataset.frame))
      const shift=parseFloat(b.firstElementChild.style.getPropertyValue('--shift'))*576/100
      const x=Number([...b.querySelectorAll('circle')].at(-1).getAttribute('cx'))
      return Math.abs(x-r[1]-shift)<.001 && Math.abs(shift-(isOn($('refMode').lastElementChild)?324-r[3]:0))<.001
    }))
    for(let i=1;i<=3;i++){
      await click('#refPairs button:nth-child('+i+')')
      await click('#refMode [data-ref=bild]')
      await checkRef()
      await click('#refMode [data-ref=jacke]')
      await checkRef()
      await click('#refEqual')
      await check(()=>$('refRail').hidden===false)
      await click('#refPrev')
      await click('#refNext')
      await checkRef()
      await assertFit()
      await click('#refPeak')
    }
    await click('#refPics button:nth-child(2)')
    await stable('mainMovie')
    await check(()=>mainFrame===1371&&curEvent.id===17)
    label='Drei Einzelbilder pro Haken'
    await click('a[href="#schlagbahn"]')
    await wait(()=>linkState()==='schlagbahn')
    await check(()=>document.querySelectorAll('#rows .detailShot').length===6)
    await p.evaluate(()=>Promise.all(Array.from($('rows').querySelectorAll('img'),im=>im.decode())))
    for(const mode of ['path','glove','plain','arm']){
      await click('#detailModes [data-mode='+mode+']')
      assert.equal(await p.evaluate(()=>$('rows').dataset.mode),mode)
      await check(()=>document.querySelectorAll('#detailModes [aria-pressed=true]').length===1)
      if(mode==='path'){
        await click('#crossCheck summary')
        await check(()=>$('crossCheck').open&&document.querySelectorAll('#directions button').length===8)
        await assertFit()
        await click('#directions > div:last-child button.b')
        await stable('mainMovie')
        await check(()=>mainFrame===657&&curEvent.id===6)
        await click('#crossCheck summary')
      }
      await assertFit()
    }
    for(const f of [480,481,482,1202,1203,1204]){
      await click('.detailShot[data-frame="'+f+'"]')
      await stable('mainMovie')
      assert.equal(await p.evaluate(()=>mainFrame),f)
      await check(()=>frameAt($('mainMovie').currentTime)===mainFrame)
      assert.equal(await p.evaluate(()=>curEvent.id),f<1000?4:14)
    }
    await click('#slideBack')
    await stable('pairMovie')
    await check(()=>pairIndex===0&&rel===14)
    label='Aktionskarten'
    for(const n of [1,6,8,9,14,18]){
      await click(`.slot[data-n="${n}"]`)
      await stable('mainMovie')
      assert.equal(await p.evaluate(()=>curEvent.id),n)
      await check(()=>curEvent.wind===mainFrame&&frameAt($('mainMovie').currentTime)===mainFrame)
      assert.equal(await p.locator('#stops button').count(),[8,9].includes(n)?5:6)
      await click('#stops button:last-child')
      await stable('mainMovie')
      await check(()=>curEvent.back===mainFrame)
    }
    await click('#evtPrev')
    await stable('mainMovie')
    await check(()=>curEvent.id===17)
    await click('#viewAction')
    await wait(()=>!$('mainMovie').paused&&mainFrame>curEvent.start+2)
    await click('#playMain')
    await stable('mainMovie')
    await check(()=>frameAt($('mainMovie').currentTime)===mainFrame)
    label='Bildübersicht'
    await click('#toGrid')
    await click('#seriesPhases [data-phase=jab]')
    await check(()=>document.querySelectorAll('.cell:disabled').length===2)
    for(const mode of ['wind','drive','hold']){
      await click('#seriesPhases [data-phase='+mode+']')
      await check(()=>document.querySelectorAll('.cell:disabled').length===0)
      await check(()=>getComputedStyle(document.querySelector('.sample')).backgroundImage!=='none')
      await click('.cell:nth-child(4)')
      await stable('mainMovie')
      await check(()=>mainFrame===curEvent[seriesPhase]&&curEvent.id===4)
    }
    await click('#seriesPhases [data-phase=back]')
    await check(()=>getComputedStyle(document.querySelector('.sample')).backgroundImage!=='none')
    await click('.cell:nth-child(6)')
    await stable('mainMovie')
    await check(()=>mainFrame===674&&curEvent.id===6)
    label='Trainerblick'
    for(let j=0;j<5;j++){
      await click(`#lenses button:nth-child(${j+1})`)
      await p.evaluate(async()=>{await Promise.all([$('pic1'),$('pic2')].map(im=>im.decode()))})
      await check(()=>document.querySelectorAll('.picture svg[viewBox] circle').length===4)
      if(j===3){
        await click('#changeStep')
        await check(()=>$('picT1').textContent==='00:15,60')
        await click('#changeStep')
        await check(()=>$('picT1').textContent==='00:16,10')
      }
    }
    await click('#picR')
    await stable('mainMovie')
    await check(()=>mainFrame===885)
    await click('#lenses button:nth-child(4)')
    await click('#focusGo')
    await stable('pairMovie')
    await check(()=>pairIndex===0&&$('dualScreen').classList.contains('wide'))
    label='Rhythmus'
    assert.deepEqual(await p.locator('.tempoMedian').allTextContents(),['2,53 s','2,50 s','2,00 s'])
    assert.equal(await p.locator('.tempoBar').count(),15)
    await click('[data-block=late] .tempoBar:last-child')
    await stable('mainMovie')
    await check(()=>mainFrame===1363&&curEvent.id===17)
    label='Übungen und Standbildtest'
    for(let i=0;i<3;i++)await click('#drill-'+i)
    await check(()=>$('progress').value===3)
    await click('#reset')
    await check(()=>$('progress').value===0)
    for(const i of [1,2,2]){
      await imageReady('quizImg')
      await click(`#qChoices button:nth-child(${i})`)
      await check(()=>!$('qNext').hidden&&$('qResult').textContent.startsWith('Richtig.'))
      if((await p.locator('#qIndex').innerText()).startsWith('03'))await check(()=>$('qResult').textContent.includes('3 von 3'))
      await click('#nextQuiz')
    }
    await imageReady('quizImg')
    await click('#basis summary')
    await check(()=>$('basis').open)
    await assertFit()
    label='Direktlinks'
    for(const hash of ['#ansatz-10-brust','#modell-fest-45','#bezug','#bezug-1-jacke-7','#bezug-2-bild-max','#jacke-246','#gegenprobe-3-2','#messreihe-12-pur','#vergleich-4-50-ganz-ohne','#aktion-6-671','#blick-4-start','#serie-hold','#serie-wind','#serie-drive','#schlagbahn','#schlagbahn-glove','#schlagbahn-path','#rhythmus']){
      await p.evaluate(h=>location.hash=h,hash)
      if(hash.includes('vergleich')){
        await wait(()=>pairIndex===3&&$('dualScreen').classList.contains('wide')&&!isOn($('trail')))
        await stable('pairMovie')
        await check(()=>rel===10&&$('stampB').textContent.includes('22,36'))
      }else if(hash.includes('aktion')){
        await wait(()=>mainFrame===671)
        await stable('mainMovie')
        await check(()=>frameAt($('mainMovie').currentTime)===671)
      }else if(hash.includes('blick')) await wait(()=>lensIndex===3&&$('picT1').textContent==='00:15,60')
      else if(hash.includes('serie'))await p.waitForFunction(h=>seriesPhase===h.slice(7),hash)
      await p.waitForTimeout(140)
      assert.equal(await p.evaluate(()=>linkState()),hash.slice(1))
      // Direkt antippen. Der automatische Scroll von locator.click verschiebt
      // bei fixiertem Header in Chromium den Abschnitt unter dem Kopierknopf.
      const r=await p.locator('#link').boundingBox()
      if(mobile)await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
      else await p.mouse.click(r.x+r.width/2,r.y+r.height/2)
      await p.waitForFunction(hash=>window.copiedURL===baseURL+hash,hash)
    }
    label='Menü und Bilder'
    if(mobile)await click('#menu')
    await click('#nav a[href="#vergleich"]')
    await wait(()=>window.scrollY<10)
    await check(()=>!$('nav').classList.contains('opened'))
    await wait(()=>[...document.images].every(im=>im.naturalWidth>0))
    await check(()=>!$('pError').textContent&&!$('mError').textContent)
    assert.deepEqual(problems,[])
    console.log('OK',msg)
  } catch(e) {
    const extra=await p.evaluate(()=>[location.hash,window.scrollY,document.body.scrollHeight,document.querySelector('#filmBadge')?.textContent,document.getElementById('pError')?.textContent,document.getElementById('mError')?.textContent]).catch(()=>null)
    console.error('FEHLER',msg,label,e.message.slice(0,1100),extra,problems.slice(0,4))
    errors.push(msg+' '+label)
  }finally{await p.close()}
}
;(async()=>{
 for(const name of browserNames){
  const browser=await pw[name].launch({headless:true,args:name==='chromium'?['--mute-audio']:[]})
  try{for(const [w,h] of configs)await run(browser,name,w,h)}
  finally{await browser.close()}
 }
 if(errors.length)process.exitCode=1
})().catch(err=>{console.error(err);process.exit(1)})
