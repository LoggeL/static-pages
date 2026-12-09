import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile, stat } from 'node:fs/promises';
import { shots, slideShot, fitShot } from './site/aufnahmen.js';
import { steps, research, chapters, slideLabels, prompts, sources } from './site/inhalt.js';
import { speech, topics } from './site/material.js';
import { amplitude, sampleSeconds } from './site/hoerprobe.js';

const asset = path => new URL('./site/'+path,import.meta.url);
const exists = async path => assert((await stat(asset(path))).size>100,path);

test('Alle Schritte sind erreichbar und vertont', async () => {
  assert.equal(steps.length,9);
  assert.equal(new Set(steps.map(s=>s.id)).size,steps.length);
  assert.deepEqual(chapters.map(c=>c.start),[1,3,5,7]);
  for(const [i,s] of steps.entries()){
    if(i>0) assert(s.pages.length>0);
    const n=String(i).padStart(2,'0');
    assert(speech[n]?.length>50,n);
    await exists('audio/'+n+'.mp3');
  }
  assert(amplitude.length>50 && amplitude.every(x=>x>0 && x<=32));
  assert(sampleSeconds>=18 && sampleSeconds<20);
  await exists('audio/hoerprobe.mp3');
});
test('Jede Station mit Klickziel hat einen echten PC- und Handybildschirm',async()=>{
  for(const s of [...steps.slice(1,8),research])for(const page of s.pages) {
    if(page.more==='slides')continue;
    assert.equal(shots[page.shot]?.length,2,page.title);
    assert(page.action && page.alt);
  }
  assert.equal(slideLabels.length,4);
  assert.equal(research.pages.length,5);
  assert(speech.recherche.includes('Deep Research'));
  await exists('audio/recherche.mp3');
  for(const name of ['kurs','notebooklm','uebungsfall'])await exists('bilder/'+name+'.svg');
});

test('Vollbild und Ausschnitt halten das Klickziel auch nach einer Drehung im Bild',async()=>{
  const sizes=[[320,420],[844,236],[390,722],[768,804],[1366,600],[1920,930]];
  const frames=[...Object.values(shots).flat(),...slideLabels.map((_,i)=>slideShot(i+1))];
  for(const image of frames){
    const {file,width,height,box,crop:[x,y,w,h]}=image;
    await exists('bilder/'+file);
    assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=width && y+h<=height,file);
    if(box){
      const [tx,ty,tw,th]=box;
      assert(tx>=x && ty>=y && tw>0 && th>0 && tx+tw<=x+w && ty+th<=y+h,file);
    }
    for(const [vw,vh] of sizes){
      const a=fitShot(image,false,vw,vh), b=fitShot(image,true,vw,vh);
      assert.equal(a.w,a.width);
      assert.equal(a.h,a.height);
      assert(b.width>a.width && b.height>a.height,file);
      assert(b.w<=vw+1e-6 && b.h<=vh+1e-6,file);
      assert(Math.abs(b.width/b.height-width/height)<1e-6,file);
    }
  }
});

test('Übungsdatei und Vorlage verwenden dieselben drei Gesetzesquellen',async()=>{
  const text=await readFile(asset('Fruehdienst.txt'),'utf8');
  assert.equal(sources.length,3);
  assert.deepEqual(text.match(/https:\/\/[^\s]+/g),prompts.links.split('\n'));
  assert(text.includes('400') && text.includes('38'));
});
test('Jede Karte hat einen Fall, drei Leitfragen und amtliche oder fachliche Quellen',()=>{
  assert.equal(topics.length,4);
  for(const t of topics) {
    assert(t.title && t.hook && t.case && t.links.length);
    assert.equal(t.questions.length,3);
    for(const l of t.links) {
      assert(['www.gesetze-im-internet.de','www.gesetze-bayern.de','vdpb-praxisanleitung.de'].includes(new URL(l.url).hostname));
    }
  }
});
