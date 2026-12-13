import {chromium,webkit} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {sites} from '../src/sites.js'
import {pathFor,chapters} from '../src/campaign.js'

// End-to-end: only input events and rendered UI, also works against the
// minified release and file:// offline document. All tests are silent.
const url=(process.env.URL||'http://127.0.0.1:4287/').split('#')[0]
const shots=process.env.SHOTS
if(shots)await mkdir(shots,{recursive:true})
const wk=process.env.WK
const browser=wk?await webkit.launch():await chromium.launch({
  args:['--mute-audio','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]
})
const context=await browser.newContext({viewport:{width:1440,height:900}})
await context.addInitScript(()=>{
  window.AudioContext=window.webkitAudioContext=undefined
  HTMLMediaElement.prototype.play=()=>Promise.resolve()
})
const p=await context.newPage()
const errors=[]
p.setDefaultTimeout(15500)
p.on('pageerror',err=>{errors.push(err.message.slice(0,320));console.log('Fehler',err.message.slice(0,320))})
p.on('response',x=>{if(x.status()>=400)errors.push(x.status()+' '+x.url().slice(0,160))})
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
const shot=async label=>{if(shots)await p.screenshot({path:shots+'/'+label+'.png'})}
const $=s=>p.locator(s)
const on=async s=>$(s).waitFor({state:'visible'})
const click=async s=>$(s).click()
const text=async s=>$(s).innerText()
const key=async k=>p.keyboard.press(k)
const wait=async ms=>p.waitForTimeout(ms)
const navigate=async hash=>{
  await p.goto(url+hash,{waitUntil:'domcontentloaded'})
  await $('#loading').waitFor({state:'hidden',timeout:30000})
  await on('#siteName')
}
const moves=async n=>p.waitForFunction(n=>document.querySelector('#moveInfo').innerText.startsWith(n+' Z'),n)
const drag=async(x,y,a,b,button='left')=>{
  await p.mouse.move(x,y);await p.mouse.down({button})
  await p.mouse.move(a,b,{steps:9});await p.mouse.up({button})
}
// A failed alpha test on Metal left dark rectangles behind the trees.
async function horizonView(){
  const rgb=await sharp(await p.screenshot()).resize(360,225).removeAlpha().raw().toBuffer()
  let black=0
  for(let y=60;y<91;y++)for(let x=307;x<358;x++){
    const i=3*(360*y+x)
    if(rgb[i]<18&&rgb[i+1]<18&&rgb[i+2]<18)black++
  }
  assert.ok(black<80,'Schwarze Flächen am Waldrand, dunkle Pixel '+black)
}
// The shallow valley stream shares a material with the city canal. Using
// vehicle poses as wave heights can hide both red pylons behind a white sheet
// of water without raising a WebGL error. Check the actual composite.
async function bridgeView(){
  const rgb=await sharp(await p.screenshot()).resize(360,225).removeAlpha().raw().toBuffer()
  let bright=0,paint=0
  for(let y=26;y<168;y++)for(let x=75;x<285;x++){
    const i=3*(360*y+x),r=rgb[i],g=rgb[i+1],b=rgb[i+2]
    if(r>167&&g>227&&b>221)bright++
    if(r>96&&g<r*.51&&b<r*.51)paint++
  }
  assert.ok(bright<2600&&paint>65,'Hochbahn verdeckt, helle Pixel '+bright+', rote Pixel '+paint)
}
try{
  await navigate('#nordstadt')
  assert.equal(await text('#siteName'),'Nordstadt')
  assert.equal(await $('#sound').getAttribute('aria-pressed'),'false')
  assert.equal(await $('.tool').count(),5)
  await shot('01-city')
  const rect=await $('#mapCanvas').boundingBox()
  await p.mouse.click(rect.x+rect.width*.92,rect.y+rect.height*.92)
  await p.waitForFunction(()=>document.querySelector('#mapTitle').textContent==='N18')
  await wait(480)
  await shot('02-lot')
  await key('g');await on('#cityAtlas')
  await shot('02-atlas')
  await $('#blockList').selectOption('C4')
  await p.waitForFunction(()=>document.querySelector('#mapTitle').textContent==='C4')
  await wait(480);await shot('02-bridge')
  await key('g');await click('#aerial');await wait(710)
  await shot('02-aerial')
  await key('c');await key('t')
  await on('#legend')
  await wait(560)
  await shot('03-stress')
  await key('t')
  await click('#sites')
  await on('#siteGrid')
  assert.equal(await $('.job').count(),sites.length)
  await wait(270)
  assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('.job')).every(a=>a.querySelector('.cardhead').getBoundingClientRect().bottom<=a.getBoundingClientRect().bottom+.1)))
  await shot('04-sites')
  await click('[data-chapter="1"]')
  await click('[data-job="2"]')
  assert.equal(await text('#siteName'),'Schüttwerk')
  assert.ok(p.url().endsWith('#schuettwerk/profi'))
  await click('#plan')
  await on('#schedule')
  await p.mouse.click(608,390)
  await p.mouse.click(790,390)
  assert.equal(await $('#markers span').count(),2)
  await click('#undo')
  assert.equal(await $('#markers span').count(),1)
  await p.mouse.click(790,390)
  await click('#interval')
  assert.equal(await text('#interval'),'1 s')
  await wait(250)
  await shot('05-sequence')
  // Use two simultaneous gates for balanced output.
  for(let i=0;i<10&&await text('#interval')!=='0 s';i++)await click('#interval')
  assert.equal(await text('#interval'),'0 s')
  await click('#execute')
  await moves(2)
  await wait(1330)
  await key('p')
  await on('#timeFlag')
  await shot('06-grains')
  await key('p')
  await on('.mission.won')
  assert.equal(await $('#moveInfo .lit').count(),3)
  await shot('07-win')
  await click('#replay')
  await on('#tape')
  await wait(350)
  await click('#playTape')
  await $('#seek').fill('265')
  await drag(693,415,839,384)
  await click('#speed')
  await wait(220)
  await shot('08-replay')
  await key('Escape')
  await on('.mission.won')
  await click('#next')
  assert.equal(await text('#siteName'),'Staudamm')
  await click('#tool1')
  await p.mouse.click(723,525)
  await moves(5)
  await p.waitForFunction(()=>parseInt(document.querySelector('#percent').textContent)>=2)
  await wait(1300)
  await shot('09-dam')
  await key('v')
  await on('#tape')
  await $('#seek').fill('840')
  await wait(110)
  await shot('10-water-replay')
  await click('#closeTape')
  await click('#sites')
  assert.equal(await $('[data-job="2"] .lit').count(),3)
  await click('[data-chapter="2"]')
  await click('[data-job="0"]')
  await on('#dock')
  assert.equal(await text('#siteName'),'Kesselhaus')
  await click('#more')
  assert.equal(await $('#strength').inputValue(),'105')
  await key('5')
  await drag(496,562,925,568)
  await moves(1)
  await key('Space')
  await wait(300)
  await shot('11-saw')
  await key('Space')
  await key('4')
  await drag(710,462,820,414)
  await moves(2)
  await key('3')
  await p.mouse.click(669,448)
  await moves(3)
  await key('r')
  await moves(0)
  await key('h')
  await on('#restore');await click('#restore')
  await click('#settings')
  await $('select[data-option="light"]').selectOption('1')
  await $('input[data-option="stats"]').check()
  await click('#closeModal')
  await on('#stats')
  await wait(740)
  await shot('12-evening')
  await horizonView()
  await p.reload()
  await $('#loading').waitFor({state:'hidden',timeout:30000})
  await click('#sites')
  await click('[data-chapter="1"]')
  if(!url.startsWith('file:'))assert.equal(await $('[data-job="2"] .lit').count(),3)
  await click('[data-chapter="0"]')
  await click('[data-job="5"]')
  await click('#farView')
  await wait(480)
  await shot('13-upper')
  await click('#nearView')
  await wait(510)
  await shot('14-lower')
  await click('#help');await on('.guide')
  await key('Escape')
  await navigate('#hochbahn')
  await p.waitForFunction(()=>document.querySelector('#siteName').innerText==='Hochbahn')
  await wait(230)
  await bridgeView()
  await shot('15-bridge')
  if(process.env.ALL){
    for(let i=0;i<sites.length;i++){
      await navigate(pathFor(2,i))
      await p.waitForFunction(name=>document.querySelector('#siteName').innerText===name,sites[i].name)
      await p.mouse.click(720,460)
      await moves(1)
      await wait(265)
      await shot('site-'+sites[i].id)
    }
  }
  assert.deepEqual(errors,[])
  console.log('OK',new URL(url).protocol,new URL(url).host||'offline',wk?'WebKit':'Chromium',sites.length,'Baustellen',chapters.flat().length,'Aufträge')
}catch(err){
  await shot('error')
  console.log('Adresse',p.url().slice(0,120),errors,await $('#moveInfo').textContent({timeout:800}).catch(()=>''),await $('#loadText').textContent({timeout:800}).catch(()=>''))
  throw err
}finally{await browser.close()}
