// Erst die lokale Seite bauen und per HTTP bereitstellen. Aufruf: node vorschau.cjs URL ZIEL.jpg
const {chromium}=require('playwright')
const [url,output]=process.argv.slice(2)
;(async()=>{
 const b=await chromium.launch({headless:true,args:['--mute-audio']})
 try{
  const p=await b.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1})
  await p.goto(url)
  await p.waitForFunction(()=>document.querySelector('#still').hidden&&document.querySelector('#traces').childElementCount===2)
  await p.evaluate(async()=>{
    await document.fonts.ready
    const cover=document.createElement('div')
    cover.id='cover'
    const hero=document.querySelector('#dualScreen').cloneNode(true)
    hero.classList.add('wide')
    hero.querySelector('video').remove()
    hero.querySelector('img').hidden=false
    hero.querySelector('.expand').remove()
    cover.innerHTML=`<style>
      #cover{position:fixed;inset:0;display:grid;grid-template-columns:492px 708px;z-index:90;background:radial-gradient(ellipse at 18% 0%,#1e3662,#0e1624 44%,#0b0f16);overflow:hidden}
      #cover .info{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:0 40px}
      #cover .brand{gap:15px;margin-bottom:64px}
      #cover .brand b{font-size:38px}
      #cover .brand img{width:44px;height:40px}
      #cover .kicker{font-size:17px}
      #cover h1{font-size:92px;line-height:.96;margin:25px 0 42px -4px;letter-spacing:-.7px}
      #cover p{line-height:1.28;font-size:26px;font-weight:580;letter-spacing:-.4px;color:#d9e3f6}
      #cover .dualScreen{width:708px;height:630px;border-left:3px solid #0b111c}
      #cover .filmLabel{font-size:17px;height:34px;gap:12px}
      #cover .filmLabel b{font-size:19px}
      #cover .stamp{font-size:20px;bottom:22px}
      #cover .stamp .icon{width:21px;height:21px}
    </style>
    <div class="info">${document.querySelector('a.brand').outerHTML}<div class="kicker"><i></i> Alex Grunwald</div>
    <h1>Der linke <em>Haken.</em></h1>
    <p>Wie entsteht der Bogen?<br>Der Ansatz in Zeitlupe.</p></div>`
    cover.append(hero)
    document.body.append(cover)
    for(const im of cover.querySelectorAll('img')) await im.decode()
    await document.fonts.ready
  })
  await p.screenshot({path:output,type:'jpeg',quality:94})
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)})
