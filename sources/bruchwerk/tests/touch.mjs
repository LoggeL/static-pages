import {chromium,webkit} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'

// Mobile viewport, coarse pointer and real browser touch events. This tests
// the input path on a desktop browser, not the throughput of a phone's GPU.
const url=(process.env.URL||'http://127.0.0.1:4287/').split('#')[0]
const shots=process.env.SHOTS
if(shots)await mkdir(shots,{recursive:true})
const engine=process.env.WK?webkit:chromium
const browser=await engine.launch(engine===webkit?{}:{
  args:['--mute-audio','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]
})
const c=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:2})
await c.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;HTMLMediaElement.prototype.play=()=>Promise.resolve()})
const page=await c.newPage(),errors=[]
page.setDefaultTimeout(12500)
page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
const tap=s=>page.locator(s).tap(),on=s=>page.locator(s).waitFor({state:'visible'})
const wait=t=>page.waitForTimeout(t)
const shot=async label=>{if(shots)await page.screenshot({path:shots+'/'+label+'.png',scale:'css'})}
async function check(label){
  await wait(140)
  const conflicts=await page.evaluate(()=>{
    const rects=[]
    const nodes=document.querySelectorAll('#brand,.mission,#utilities,#power,#time,#dock,#timeFlag,#stageActions,#tally,#tapeActions,#legend,#schedule,#hints,#cityNav,#stats,#tape')
    const issues=[]
    for(const node of nodes){
      const r=node.getBoundingClientRect()
      if(!r.width||!r.height||getComputedStyle(node).visibility==='hidden')continue
      const name=node.id||node.className
      if(r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)issues.push(name+' cropped')
      for(const [id,p] of rects){
        const x=Math.min(r.right,p.right)-Math.max(r.left,p.left)
        const y=Math.min(r.bottom,p.bottom)-Math.max(r.top,p.top)
        if(x>2&&y>2)issues.push(name+' + '+id+' '+Math.round(x)+'×'+Math.round(y))
      }
      rects.push([name,r])
    }
    return issues
  })
  if(conflicts.length){console.log(label,conflicts);errors.push(label+': '+conflicts.join(', '))}
  await shot(label)
}
async function size(width,height){
  await page.setViewportSize({width,height})
  await wait(260)
}
async function gestures(){
  const session=await c.newCDPSession(page)
  const touch=(type,...points)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  await touch('Start',[198,442])
  for(let i=1;i<=9;i++)await touch('Move',[198+i*10,442+i*3])
  await touch('End')
  await touch('Start',[151,422],[244,442])
  for(let i=1;i<=7;i++)await touch('Move',[151-i*6,422-i*2],[244+i*6,442+i*2])
  await touch('End')
  await wait(360)
  assert.match(await page.locator('#moveInfo').innerText(),/16 Z/)
  await shot('gesture')
  await tap('#home')
  await wait(620)
}
try{
  await page.goto(url+'#nordstadt')
  await page.locator('#loading').waitFor({state:'hidden',timeout:30000})
  await on('#siteName')
  assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'false')
  if(engine===chromium)await gestures()
  for(const [w,h] of [[320,568],[568,320],[667,375],[844,390],[740,512],[768,1024],[390,844]]){
    await size(w,h)
    await tap('#reset')
    await check('home'+w)
    await tap('#plan')
    await check('plan'+w)
    await tap('#cancelPlan')
  }
  await tap('#openAtlas')
  await on('#cityAtlas');await shot('atlas')
  await page.locator('#blockList').selectOption('A8')
  await wait(650)
  await check('wind')
  await tap('#home');await wait(700)
  await tap('#tool1')
  await page.touchscreen.tap(198,495)
  await page.waitForFunction(()=>document.querySelector('#moveInfo').innerText.startsWith('15 Z'))
  await on('#replay')
  await check('first')
  await tap('#replay')
  await check('tape')
  await tap('#closeTape')
  await tap('#reset')
  await tap('#sites')
  await on('#siteGrid')
  await shot('maps')
  await tap('[data-job="5"]')
  await tap('#farView')
  await wait(450)
  await tap('#tool1')
  await page.touchscreen.tap(184,455)
  await check('cascade')
  await tap('#nearView')
  await tap('#stress')
  await wait(560)
  await check('cascade-stress')
  await size(844,390)
  await check('cascade-wide')
  await tap('#stress')
  await tap('#plan')
  await page.touchscreen.tap(421,206)
  await check('cascade-plan')
  await tap('#execute')
  await wait(230)
  await tap('#pause')
  await check('cascade-pause')
  await tap('#sites')
  await tap('[data-job="17"]')
  await tap('#tool1')
  await page.touchscreen.tap(471,192)
  await on('#tally')
  await check('harbor-wide')
  await size(390,844)
  await check('harbor')
  await size(320,568)
  await check('harbor-small')
  await tap('#sites')
  await tap('[data-job="16"]')
  await check('quarry-small')
  await size(390,844)
  await check('quarry')
  await size(844,390)
  await check('quarry-wide')
  assert.deepEqual(errors,[])
  console.log('OK',engine.name(),'Touch · Stadtplan · Planen · Wiederholung · Kaskade · Westhafen · Steinbruch')
}catch(e){
  await shot('problem');console.log(errors)
  throw e
}finally{await browser.close()}
