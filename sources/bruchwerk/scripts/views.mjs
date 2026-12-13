import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {sites} from '../src/sites.js'
import sharp from 'sharp'

// Only the local development bundle exposes a deterministic still camera.
const browser=await chromium.launch({args:['--mute-audio','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
try{
  const page=await browser.newPage({viewport:{width:960,height:564}})
  await page.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;HTMLMediaElement.prototype.play=()=>Promise.resolve()})
  await page.goto(process.env.URL||'http://127.0.0.1:4287/')
  await page.waitForFunction(()=>window.app)
  await mkdir('assets/sites',{recursive:true})
  for(const [i,site] of sites.entries()){
    if(process.argv.length>2&&!process.argv.slice(2).includes(site.id))continue
    await page.evaluate(i=>window.app.still(i),i)
    const frame=await page.screenshot()
    await sharp(frame).resize(480,282).webp({quality:82}).toFile('assets/sites/'+site.id+'.webp')
    console.log(site.id)
  }
}finally{await browser.close()}
