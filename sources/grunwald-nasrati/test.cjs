const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const URL=process.argv[2]||'http://127.0.0.1:8437/';
const live=URL.includes('github.io');
async function qa(engine,width,height,tag){
 const b=await engine.launch({headless:true});
 const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600,locale:'de-DE'});
 p.setDefaultTimeout(live?20000:7500);
 let errs=[],req=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('response',x=>{if(x.status()>=400)req.push(x.url()+' '+x.status())});
 const click=async selector=>p.locator(selector).click();
 const value=async selector=>p.locator(selector).textContent();
 const wait=async f=>p.waitForFunction(f);
 const note=(...s)=>console.log(tag,...s);
 try{
 await p.goto(URL,{waitUntil:'load'});await p.evaluate(()=>document.fonts.ready);
 note('load',await p.title(),await p.evaluate(()=>document.querySelector('video').canPlayType('video/mp4;codecs="avc1.4d402a"')));
 assert.equal(await p.locator('.grade').count(),20);
 assert.equal(await p.locator('.roundTab').count(),5);
 assert.equal(await p.locator('.shot').count(),6);
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 if(width<600){await click('#menu');await click('#nav a[href="#runden"]');assert.equal(await p.locator('#nav').isVisible(),false)}
 await click('[data-round="4"]');await click('[data-id="43"]');
 assert.ok((await value('#sceneCopy')).includes('Du kippst'));
 assert.ok(p.url().endsWith('#szene-43'));
 await click('#zoom');assert.equal(await p.locator('#zoom').getAttribute('aria-pressed'),'true');
 await click('#speed');assert.equal(await value('#speed'),'0,5×');
 await click('#start');await wait(()=>!film.paused && film.currentTime>.1 && film.currentTime<3.6);await click('#start');
 await wait(()=>film.paused && !film.seeking);
 const before=await p.evaluate(()=>film.currentTime);
 await click('[data-angle="b"]');await wait(()=>film.readyState>=2 && film.src.endsWith('43b.mp4')&& !film.seeking &&film.currentTime>0);
 const after=await p.evaluate(()=>film.currentTime);
 assert.ok(Math.abs(before-after)<.15,[before,after]);
 await click('#target');await click('[data-step="1"]');await wait(()=>film.readyState>=2 && Math.abs(film.currentTime-3.62)<.03);
 await click('#repeat');assert.ok(await p.evaluate(()=>film.loop));await click('#repeat');
 await click('#next');assert.ok(p.url().endsWith('#szene-44'));
 await click('#prev');assert.ok(p.url().endsWith('#szene-43'));
 note('player, camera, next/prev, step, loop OK',before,after);
 if(!live&&tag==='desktop'){
   const t=await p.evaluate(async()=>{
    const values=[];for(const s of scenes){
    showScene(s.id);await document.querySelector('#freeze').decode();
    for(const a of ['a','b']){ angle=a;showVideo(3.6); await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(new Error(s.id+' '+a+' '+film.error?.message)),3500);film.addEventListener('seeked',()=>{clearTimeout(timeout);ok()},{once:true})});values.push([s.id,a,film.currentTime,film.videoWidth])}
    }return values;
   });
   assert.equal(t.length,60);assert.ok(t.every(x=>Math.abs(x[2]-3.6)<.04&&x[3]>700));
   note('60 angles and 30 stills OK')
 }
 await click('[data-pair="2"]');await click('#both');
 await wait(()=>Array.from(document.querySelectorAll('#split video')).every(v=>!v.paused&&v.currentTime>.17));await click('#both');
 const pairTimes=await p.evaluate(()=>[...document.querySelectorAll('#split video')].map(v=>v.currentTime));
 assert.ok(Math.abs(pairTimes[1]-pairTimes[0])<.24,JSON.stringify(pairTimes));note('comparison',pairTimes);
 await click('#pairSpeed');await click('[data-grade="42"]');assert.ok((await value('#gradeCopy')).includes('Balance · Runde 5'));
 await click('#gradeCopy a');await wait(()=>window.location.hash==='#szene-52'&&document.querySelector('#freeze').src.includes('52.jpg'));
 note('grading OK');await click('[data-map="3"]');assert.ok((await value('#mapStats')).includes('8 / 10'));
 await click('[data-map="5"]');assert.ok((await value('#mapStats')).includes('4 / 11'));
 await click('#canvas');await click('[data-move="1"]');await p.locator('#pinImg').scrollIntoViewIfNeeded();await p.locator('#pinImg').evaluate(img=>img.decode());
 await click('#showAll');await click('[aria-controls="drill-1"]');await click('#clockStart');await p.waitForTimeout(1150);
 await click('#clockStart');assert.ok(!['03:00','00:00'].includes(await value('#countdown')));
 await click('#reset');assert.equal(await value('#countdown'),'03:00');
 await click('.result');await wait(()=>!document.querySelector('#judgement').paused&&document.querySelector('#judgement').currentTime>.08);
 await click('#close');assert.equal(await p.locator('#verdict').isVisible(),false);
 await p.goto(URL+'#szene-36');await p.reload();await wait(()=>document.querySelector('#freeze').src.includes('36.jpg'));
 await p.waitForTimeout(350);
 const y=await p.locator('#studio').evaluate(el=>el.getBoundingClientRect().top);
 assert.ok(y<150&&y>-2,'Y bei direktem Link '+y);
 note('pins, workout, decision, incoming links OK',errs,req);
 assert.deepEqual(errs,[]);assert.deepEqual(req,[]);
 } catch(e){console.error(tag,e,errs,req,await p.evaluate(()=>[...document.querySelectorAll('video')].map(v=>[v.currentSrc,v.readyState,v.paused,v.currentTime,v.error?.message])));process.exitCode=1;await p.screenshot({path:'testerror-'+tag+'.jpg'})}finally{await b.close()}
}
(async()=>{for(const cfg of [[chromium,1380,920,'desktop'],[webkit,390,844,'mobile'],[chromium,360,760,'small']])await qa(...cfg)})()
