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
    await check(()=>$('pairSeek').value==='32'&&$('stampA').textContent.includes('16,07')&&$('stampB').textContent.includes('40,07')&&$('still').hidden)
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
    label='Drei Einzelbilder pro Haken'
    await click('.toDetail')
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
      await check(()=>curEvent.hold===mainFrame&&frameAt($('mainMovie').currentTime)===mainFrame)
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
    for(const hash of ['#vergleich-4-50-ganz-ohne','#aktion-6-671','#blick-4-start','#serie-hold','#serie-wind','#serie-drive','#schlagbahn','#schlagbahn-glove','#schlagbahn-path','#rhythmus']){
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
