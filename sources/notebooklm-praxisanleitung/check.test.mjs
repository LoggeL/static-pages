import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile, stat } from 'node:fs/promises';
import { steps, chapters, slideLabels, prompts, sources } from './site/inhalt.js';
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
test('Markierungen liegen innerhalb der zugehörigen Bildschirmfotos',async()=>{
  for(const s of steps.slice(1,8))for(const page of s.pages) {
    if(page.more==='slides')continue;
    for(const [file,x,y,w,h] of [[page.file,...page.rect],page.mobile].filter(Boolean)){
      await exists('bilder/'+file);
      assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=100 && y+h<=100,file);
    }
    assert(page.action && page.alt);
  }
  assert.equal(slideLabels.length,4);
  for(const i of slideLabels.keys()) await exists('bilder/folie-'+(i+1)+'.webp');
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
