'use strict';
const $ = s=>document.querySelector(s), $$ = s=>[...document.querySelectorAll(s)];
const paths={
  play:'M6 4v16l14-8Z',pause:'M5 4h5v16H5zM14 4h5v16h-5z',
  prev:'M5 5v14M19 5 9 12l10 7z',next:'M19 5v14M5 5l10 7-10 7z',
  left:'M20 12H4m7-7-7 7 7 7',right:'M4 12h16m-7-7 7 7-7 7',
  up:'M12 20V4m-7 7 7-7 7 7',down:'M12 4v16m-7-7 7 7 7-7',
  link:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  share:'M12 14V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3',
  zoom:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 6 5 5M7 10h7m-3.5-3.5v7',
  repeat:'M16 2l4 4-4 4M20 6H7a4 4 0 0 0-4 4v1m5 11-4-4 4-4M4 18h13a4 4 0 0 0 4-4v-1',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-10v4m0 12v4M2 12h4m12 0h4m-9 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  quote:'M2 19v-7Q2 4 11 4v3q-5 0-5 5h5v7zm12 0v-7q0-8 9-8v3q-5 0-5 5h5v7z',
  reset:'M3 5v6h6m-6 0a9 9 0 1 1 2 7',menu:'M3 6h18M3 12h18M3 18h18',close:'M5 5l14 14m0-14L5 19',
  arrow:'m6 9 6 6 6-6'
};
const ic=name=>'<svg width="20" height="20" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="'+(['play','pause','quote'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
$$('[data-icon]').forEach(x=>x.outerHTML=ic(x.dataset.icon));
const pad=n=>String(n).padStart(2,'0');
const tm=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t)%60);
const tmr=t=>tm(Math.round(t));
const pressed=(el,b)=>el.setAttribute('aria-pressed',String(b));
const choose=(sel,active)=>$$(sel).forEach(b=>pressed(b,b===active));
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const between=(v,a,b)=>v>=a && v<=b;
function range(el,num){
  el.value=num;
  el.style.setProperty('--value',(100*(+el.value-Number(el.min))/(+el.max-Number(el.min)||1))+'%');
}
function menu(open){
  $('#nav').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',String(open));$('#menu').innerHTML=ic(open?'close':'menu');
}
$('#menu').onclick=()=>menu(!$('#nav').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.composedPath().includes($('#menu'))&&$('#nav').classList.contains('open'))menu(false)});
let ticking=false;
function nav(){
  ticking=false;
  const links=$$('#nav a'),active=links.filter(a=>$(a.hash).getBoundingClientRect().top<=Math.min(220,innerHeight*.32)).at(-1);
  links.forEach(l=>l.classList.toggle('active',active===l));
}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(nav)}},{passive:true});nav();
let notice;
function toast(message){
  $('#toast').textContent=message;$('#toast').hidden=false;
  clearTimeout(notice);notice=setTimeout(()=>$('#toast').hidden=true,2500);
}
async function share(url,title,mobile){
  if(mobile&&navigator.share){
    try{await navigator.share({title,url});return;}catch(err){if(err.name==='AbortError')return;}
  }
  try{await navigator.clipboard.writeText(url);toast('Link kopiert');}
  catch{prompt('Link zum Kopieren',url);}
}
const rootURL=location.href.split('#')[0].split('?')[0];
$('#share').onclick=()=>share(rootURL,document.title,true);
$('#shareScene').onclick=()=>share(rootURL+'#szene-'+current.id,current.title,false);
const rounds=fight.rounds,scenes=rounds.flatMap(r=>r.scenes),byId=id=>scenes.find(s=>s.id===Number(id));
const kinds={fix:'Korrektur',plus:'Stärke',read:'Beobachtung'},categories=['Distanz','Deckung','Balance','Ringführung'];
const film=$('#film'),seek=$('#seek'),player=$('#player'),key=3.6,last=7.58;
let current=byId(12),angle='a',still=true,enlarge=false,rate=1,loadingId=0;
const media=(s,cam)=>'media/'+s.id+(cam==='b'?'b':'')+'.mp4';
const poster=s=>'media/'+s.id+'.jpg';
function progress(t){
  const pos=Math.round((current.t+t-key)*100);
  $('#pos').textContent=tm(pos/100)+','+pad(pos%100);
  range(seek,t);seek.setAttribute('aria-valuetext',$('#pos').textContent);
}
function position(){
  $('#freeze').hidden=!still;$('#marker').hidden=!still;
  $('#toggleScreen').classList.toggle('marked',still);
  $('#viewPort').style.transform=enlarge?'scale(1.85)':'none';
  $('#viewPort').style.transformOrigin=(100*clamp((1.85*current.x-.5)/.85,0,1))+'% '+(100*clamp((1.85*current.y-.5)/.85,0,1))+'%';
  $('#zoom').disabled=angle==='b';
  pressed($('#zoom'),enlarge);
  $('#zoom span').textContent=enlarge?'Original':'Zoom';
  $('#detail').textContent=current.flag;
  $('#target b').textContent=still?'Standbild':'Zum Standbild';
  choose('[data-angle]',$('[data-angle="'+angle+'"]'));
}
function showFreeze(){
  loadingId++;film.pause();still=true;angle='a';$('#videoError').hidden=true;
  const mark=$('#marker');
  mark.style.left=(100*current.x)+'%';mark.style.top=(100*current.y)+'%';
  $('#freeze').src=poster(current);$('#freeze').alt=current.title+'. Markiert ist das Detail „'+current.flag+'“.';
  position();progress(key);updatePlay();
}
function updatePlay(){
  const moving=!film.paused&&!film.ended;
  $('#start').innerHTML=ic(moving?'pause':'play');
  $('#start').title=moving?'Pausieren':'Abspielen';
  $('#start').setAttribute('aria-label',moving?'Szene pausieren':'Szene abspielen');
  $('#toggleScreen').classList.toggle('playing',moving);
  $('#toggleScreen .circle').innerHTML=ic(moving?'pause':'play');
}
function showVideo(time,play=false){
  const token=++loadingId;
  still=false;position();progress(time);$('#videoError').hidden=true;
  const url=media(current,angle);
  if(film.getAttribute('src')!==url||film.error){film.preload='auto';film.src=url;film.load()}
  const adjust=()=>{if(token===loadingId){film.currentTime=clamp(time,0,Math.min(last,film.duration-.015));film.playbackRate=rate}};
  if(film.readyState>=1)adjust();else film.addEventListener('loadedmetadata',adjust,{once:true});
  if(play){
    pausePair();film.playbackRate=rate;
    film.play().catch(e=>{if(e.name!=='AbortError'&&token===loadingId)$('#videoError').hidden=false});
  }else film.pause();
  updatePlay();
}
function toggle(){
  if(!film.paused){film.pause();return}
  showVideo(still||film.ended||Number(seek.value)>=last-.02?0:Number(seek.value),true);
}
function syncSeek(){if(still||film.paused)return;progress(film.currentTime);requestAnimationFrame(syncSeek)}
film.onplaying=()=>{updatePlay();syncSeek()};
film.onpause=updatePlay;
film.onended=()=>{progress(last);updatePlay()};
film.onerror=()=>{if(!still)$('#videoError').hidden=false};
$('#toggleScreen').onclick=$('#start').onclick=toggle;
$('#target').onclick=showFreeze;
$('#zoom').onclick=()=>{enlarge=!enlarge;position()};
$$('[data-angle]').forEach(b=>b.onclick=()=>{
  if(angle===b.dataset.angle)return;
  const t=+seek.value,play=!film.paused;angle=b.dataset.angle;enlarge=false;
  if(angle==='a'&&!play&&Math.abs(t-key)<.02)showFreeze();else showVideo(t,play);
});
seek.oninput=()=>showVideo(+seek.value);
function step(delta){
  const time=clamp(+seek.value+(angle==='a'?.02:.04)*delta,0,angle==='a'?last:7.56);
  if(angle==='a'&&Math.abs(time-key)<.01)showFreeze();else showVideo(time);
}
$$('[data-step]').forEach(b=>b.onclick=()=>step(+b.dataset.step));
const nextRate=x=>x===1?.5:x===.5?.25:1;
const displayRate=x=>String(x).replace('.',',')+'×';
$('#speed').onclick=()=>{rate=nextRate(rate);film.playbackRate=rate;$('#speed').textContent=displayRate(rate);toast('Tempo '+displayRate(rate))};
$('#repeat').onclick=()=>{film.loop=!film.loop;pressed($('#repeat'),film.loop);toast(film.loop?'Schleife an':'Schleife aus')};
function expandCSS(b){player.classList.toggle('expanded',b);document.body.classList.toggle('locked',b)}
$('#expand').onclick=async()=>{
  if(document.fullscreenElement){await document.exitFullscreen();return}
  if(player.classList.contains('expanded')){expandCSS(false);return}
  if(player.requestFullscreen){try{await player.requestFullscreen();return}catch{}}
  expandCSS(true);
};
document.addEventListener('fullscreenchange',()=>expandCSS(document.fullscreenElement===player));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){menu(false);if(!document.fullscreenElement)expandCSS(false)}
  if(e.target.closest('input,button,summary,a,dialog')||e.metaKey||e.ctrlKey||$('#verdict').open)return;
  const box=player.getBoundingClientRect();if(box.top>innerHeight*.8||box.bottom<155)return;
  if(e.key===' '){e.preventDefault();toggle()}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
});
$('#roundTabs').innerHTML=rounds.map(r=>'<button class="roundTab" data-round="'+r.n+'"><b>Runde '+r.n+'</b> <small>'+tmr(r.start)+'</small></button>').join('');
function showScene(id,scroll=false,hash=false){
  const s=byId(id);if(!s)return;
  current=s;enlarge=false;
  const r=rounds[s.n-1],num=s.id%10,idx=scenes.indexOf(s);
  choose('[data-round]',$('[data-round="'+s.n+'"]'));
  $('#roundIntro').innerHTML='<div><h3>'+r.title+'</h3><small>'+tmr(r.start)+' bis '+tmr(r.end)+' · Videozeit</small></div><p>'+r.read+'</p>';
  $('#cornerLabel').textContent=s.n===5?'Nach dem Schlussgong':'Pause nach Runde '+s.n;
  $('#cornerCopy').textContent=r.corner;
  $('#sceneCount').textContent='Runde '+s.n+' · 6 Szenen';
  $('#sceneCopy').innerHTML='<div class="tags"><span class="kind '+s.kind+'">'+kinds[s.kind]+'</span><span>'+s.focus+'</span><time>R'+s.n+' · '+tm(s.t)+'</time></div>'+
  '<h3>'+s.title+'</h3><p>'+s.see+'</p><p>'+s.why+'</p><p class="cue"><small>Mein Tipp</small>'+s.cue+'</p>'+
  '<div class="paging"><button class="plain" id="prev" '+(idx===0?'disabled':'')+'>'+ic('left')+(num===1&&idx>0?'Runde '+(s.n-1):'Zurück')+'</button><span>Szene '+num+' / 6</span><button class="plain" id="next">'+(idx===29?'Zum Anfang':num===6?'Runde '+(s.n+1):'Weiter')+ic('right')+'</button></div>';
  $('#scenes').innerHTML=r.scenes.map(v=>'<button class="shot" data-id="'+v.id+'" aria-pressed="'+(s.id===v.id)+'"><span class="picture"><img src="'+poster(v)+'" loading="lazy" alt=""><time>'+tm(v.t)+'</time></span><strong>'+v.title+'</strong></button>').join('');
  $('#prev').onclick=()=>showScene(scenes[idx-1]?.id,true,true);
  $('#next').onclick=()=>showScene(scenes[(idx+1)%scenes.length].id,true,true);
  $('#scenes').querySelectorAll('button').forEach(b=>b.onclick=()=>showScene(+b.dataset.id,true,true));
  film.removeAttribute('src');film.load();showFreeze();
  if(hash)history.replaceState(null,'','#szene-'+id);
  if(scroll)$('#studio').scrollIntoView({block:'start'});
}
$$('[data-round]').forEach(b=>b.onclick=()=>{showScene(+b.dataset.round*10+1,false,true);$('#runden').scrollIntoView()});
function follow(){
  const match=location.hash.match(/^#szene-([1-5][1-6])$/);
  if(match){pausePair();showScene(+match[1],true)}
}
window.addEventListener('hashchange',follow);
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#szene-"]');
  if(link&&link.hash===location.hash){e.preventDefault();follow()}
});
const pairTime=$('#pairSeek');
let pair=[],pairIndex=0,comparisonsRunning=false,frame=0,pairRate=.5,epoch=0;
function pausePair(){
  comparisonsRunning=false;pair.forEach(v=>v.pause());cancelAnimationFrame(frame);
  $('#both').innerHTML=ic('play')+'Beide abspielen';
}
function choosePair(i){
  pausePair();epoch++;
  pair.forEach(v=>{v.removeAttribute('src');v.load()});
  pairIndex=i;
  choose('[data-pair]',$('[data-pair="'+i+'"]'));
  const d=fight.pairs[i];
  $('#split').innerHTML=d.ids.map((id,j)=>{
    const s=byId(id);
    return '<figure><video playsinline muted preload="none" poster="'+poster(s)+'" src="'+media(s,'a')+'" aria-label="'+s.title+'"></video><figcaption><a href="#szene-'+s.id+'">Runde '+s.n+' · '+tm(s.t)+' '+ic('right')+'</a><p>'+d.notes[j]+'</p></figcaption></figure>';
  }).join('');
  pair=$$('#split video');
  pair.forEach(v=>{v.muted=true;v.onclick=both;v.onended=()=>{if(comparisonsRunning){pausePair();range(pairTime,7.55)}}});
  range(pairTime,key);
  $('#pairText').innerHTML='<h3>'+d.title+'</h3><p>'+d.why+'</p><p>'+d.cue+'</p>';
}
function seekBoth(time){
  const token=++epoch;
  range(pairTime,time);
  pair.forEach(v=>{
    const jump=()=>{if(epoch===token)v.currentTime=time};
    if(v.readyState>=1)jump();else{v.addEventListener('loadedmetadata',jump,{once:true});v.preload='auto'}
  });
}
function both(){
  if(comparisonsRunning){pausePair();return}
  film.pause();comparisonsRunning=true;
  if(+pairTime.value>7.5||Math.abs(+pairTime.value-key)<.01)seekBoth(0);
  const token=epoch;
  $('#both').innerHTML=ic('pause')+'Pause';
  Promise.all(pair.map(v=>{v.playbackRate=pairRate;return v.play()})).then(()=>{
    const tick=()=>{
      if(epoch!==token||!comparisonsRunning)return;
      if(pair.some(v=>v.ended)){pausePair();return}
      if(Math.abs(pair[0].currentTime-pair[1].currentTime)>.095)pair[1].currentTime=pair[0].currentTime;
      range(pairTime,pair[0].currentTime);frame=requestAnimationFrame(tick);
    };tick()
  }).catch(err=>{if(token===epoch&&err.name!=='AbortError'){pausePair();toast('Bitte Wiedergabe erneut starten.')}});
}
$('#both').onclick=both;
pairTime.oninput=()=>{pausePair();seekBoth(+pairTime.value)};
$('#pairSpeed').onclick=()=>{pairRate=nextRate(pairRate);pair.forEach(v=>v.playbackRate=pairRate);$('#pairSpeed').textContent=displayRate(pairRate)};
$('#pairTabs').innerHTML=fight.pairs.map((p,i)=>'<button data-pair="'+i+'">'+p.k+'</button>').join('');
$$('[data-pair]').forEach(b=>b.onclick=()=>choosePair(+b.dataset.pair));
choosePair(0);showScene(12);
const examples=[[14,13,16,12],[23,26,24,22],[32,36,33,35],[44,42,43,45],[54,56,52,55]];
$('#scores').innerHTML='<table aria-label="Trainerbewertung pro Runde, Skala 1 bis 5"><thead><tr><th>Merkmal</th>'+rounds.map(r=>'<th scope="col">R'+r.n+'</th>').join('')+'</tr></thead><tbody>'+categories.map((name,k)=>'<tr><th scope="row">'+name+'</th>'+rounds.map((r,j)=>'<td><button class="grade" data-v="'+r.scores[k]+'" data-grade="'+j+k+'" aria-label="Runde '+r.n+', '+name+', '+r.scores[k]+' von 5">'+r.scores[k]+'</button></td>').join('')+'</tr>').join('')+'</tbody></table>';
function grade(j,k){
  const r=rounds[j],s=byId(examples[j][k]);
  choose('.grade',$('[data-grade="'+j+k+'"]'));
  $('#gradeCopy').innerHTML='<div class="big">'+r.scores[k]+'<span> / 5</span></div><h3>'+categories[k]+' · Runde '+r.n+'</h3><p>'+r.reasons[k]+'</p><a class="jump" href="#szene-'+s.id+'">'+ic('play')+tm(s.t)+' · '+s.title+'</a>';
}
$$('.grade').forEach(b=>b.onclick=()=>grade(...b.dataset.grade.split('').map(Number)));
grade(2,0);
const canvas=$('#canvas'),ctx=canvas.getContext('2d'),pinSeek=$('#pinSeek');
const center=(p)=>p.every(x=>between(x,.25,.75));
const toXY=p=>p.map(x=>900*x);
let view=[],sampleIndex=0,allPoints=true;
function plot(){
  ctx.clearRect(0,0,900,900);ctx.lineWidth=2;
  for(let i=1;i<8;i++){
    ctx.strokeStyle='#263041';ctx.beginPath();ctx.moveTo(i*112.5,0);ctx.lineTo(i*112.5,900);ctx.moveTo(0,i*112.5);ctx.lineTo(900,i*112.5);ctx.stroke()
  }
  ctx.fillStyle='#4485fd10';ctx.fillRect(225,225,450,450);ctx.strokeStyle='#a1b3d0';ctx.setLineDash([12,10]);ctx.lineWidth=2;ctx.strokeRect(225,225,450,450);ctx.setLineDash([]);
  function point(v,isA,emph){
    const [x,y]=toXY(v);
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle=isA?'#519aff':'#ff7162';ctx.strokeStyle=emph?'white':'#080e1a';ctx.lineWidth=emph?5:2;
    ctx.beginPath();
    if(isA)ctx.arc(0,0,emph?19:11,0,2*Math.PI);
    else{const r=emph?16:9;ctx.rotate(Math.PI/4);ctx.rect(-r,-r,r*2,r*2)}
    ctx.fill();ctx.stroke();ctx.restore()
  }
  ctx.globalAlpha=allPoints?.88:.13;
  for(const s of view){point(s.a,true,false);point(s.o,false,false)}
  ctx.globalAlpha=1;
  const s=view[sampleIndex];
  if(!allPoints){
    ctx.strokeStyle='#ebf3ffb0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...toXY(s.a));ctx.lineTo(...toXY(s.o));ctx.stroke();
    point(s.a,true,true);point(s.o,false,true);
  }
  pressed($('#showAll'),allPoints);
  $('#pinImg').src='media/p'+s.t+'.jpg';
  $('#pinImg').alt='Runde '+s.n+' bei '+tm(s.t)+'. Alex '+(center(s.a)?'im Zentrum':'außerhalb')+', Omed '+(center(s.o)?'im Zentrum.':'außerhalb.');
  $('#pinLabel').textContent='R'+s.n+' · '+tm(s.t);
  pinSeek.setAttribute('aria-valuetext',$('#pinImg').alt);
  range(pinSeek,sampleIndex);
  $('#canvas').setAttribute('aria-label',allPoints?'Geschätzte Positionen. '+$('#mapStats').innerText:$('#pinImg').alt);
}
function pickSample(i){sampleIndex=(i+view.length)%view.length;allPoints=false;plot()}
$('#showAll').onclick=()=>{allPoints=!allPoints;plot()};
canvas.onclick=e=>{
  const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;
  const d=([vx,vy])=>Math.hypot(vx-x,vy-y);
  const nearest=view.map(s=>Math.min(d(s.a),d(s.o)));
  pickSample(nearest.indexOf(Math.min(...nearest)));
};
pinSeek.oninput=()=>pickSample(+pinSeek.value);
$$('[data-move]').forEach(b=>b.onclick=()=>pickSample(sampleIndex+Number(b.dataset.move)));
const observations=[
  'Von 92 Standbildern sind 55 auswertbar. Der größte Unterschied zeigt sich zwischen den Runden 3 und 5. Wähle eine Runde und tippe einen Punkt an, um beide Positionen im Bild zu prüfen.',
  'In sieben der 13 Aufnahmen seid ihr beide im Zentrum. Das erklärt, warum du trotz zentraler Position häufig eng mit Omed stehst.',
  'Ihr seid gleich oft im Zentrum. Aber nur in vier Bildern steht ihr dort gemeinsam. Die Zahlen allein verdecken die Positionswechsel.',
  'Auf sechs Bildern stehst nur du im Zentrum. Die Gegenprobe siehst du gegen Ende der Runde, als du an der roten Ecke hängen bleibst.',
  'Von den 18 Momenten lassen sich nur neun sicher zuordnen. Der Unterschied von einem Bild ist zu klein für einen klaren Vorteil.',
  'Auf keinem dieser elf Bilder stehst du allein im Zentrum. Immer wenn du dort bist, steht Omed ebenfalls im mittleren Quadrat.'
];
function drawMap(n){
  view=fight.samples.filter(s=>s.a&&s.o&&(!n||s.n===n));
  pinSeek.max=view.length-1;
  sampleIndex=Math.max(0,view.findIndex(s=>s.t===(n===5?1613:1033)));allPoints=true;
  const count=key=>view.filter(s=>center(s[key])).length;
  choose('[data-map]',$('[data-map="'+n+'"]'));
  $('#mapStats').innerHTML='<div><strong>Alex '+count('a')+' / '+view.length+'</strong><strong>Omed '+count('o')+' / '+view.length+'</strong></div><p>'+observations[n]+'</p>';
  plot();
}
$('#mapTabs').innerHTML=Array.from({length:6},(_,i)=>'<button data-map="'+i+'" aria-label="'+(i?'Runde '+i:'Alle Runden')+'">'+(i?'R'+i:'Alle')+'</button>').join('');
$$('[data-map]').forEach(b=>b.onclick=()=>drawMap(Number(b.dataset.map)));
$('#mapMethod').textContent='Alle zehn Sekunden ein Bild, beginnend fünf Sekunden nach dem gerundeten Startgong. Die Ringfläche wurde anhand der vier Bodenecken perspektivisch entzerrt. Die Standorte sind Schätzungen, beim Kick zählt der Standfuß. Von 92 Bildern entfallen 28 wegen Verdeckungen, sieben wegen Unterbrechungen und zwei wegen unklarer Fußpositionen. Enge Situationen sind daher tendenziell unterrepräsentiert.';
drawMap(0);

let drill=0,timer=null,left=180000,until=0;
function timerFace(){
  $('#countdown').textContent=tm(Math.ceil(left/1000));
  $('#elapsed').style.width=(1-left/180000)*100+'%';
  $('#clockStart').textContent=timer?'Pause':left===180000?'Timer starten':left<=0?'Wiederholen':'Fortsetzen';
}
function resetTimer(){
  clearInterval(timer);timer=null;left=180000;timerFace()
}
function exercise(i){
  if(i!==drill)resetTimer();
  drill=i;
  $$('.drill').forEach((el,j)=>{el.setAttribute('aria-expanded',String(j===i));el.nextElementSibling.hidden=j!==i});
  $('#goal').textContent=fight.drills[i].goal;
  $('#drillName').textContent='Runde '+(i+1)+' · '+fight.drills[i].tag;
}
$('#clockStart').onclick=()=>{
  if(timer){clearInterval(timer);timer=null;left=Math.max(0,until-Date.now());timerFace();return}
  if(left<=0)left=180000;
  until=Date.now()+left;
  timer=setInterval(()=>{
    left=Math.max(0,until-Date.now());
    if(!left){clearInterval(timer);timer=null;$('#drillName').textContent='Runde '+(drill+1)+' beendet';toast('Runde beendet')}
    timerFace()
  },125);
  exercise(drill);timerFace()
};
$('#reset').onclick=()=>{resetTimer();exercise(drill)};
$('#drills').innerHTML=fight.drills.map((d,i)=>'<div class="exercise"><button class="drill" aria-controls="drill-'+i+'"><b>0'+(i+1)+'</b>'+d.title+ic('arrow')+'</button><div class="detail" id="drill-'+i+'"><p>'+d.text+'</p><a class="trainRef" href="#szene-'+d.id+'">'+ic('play')+'Vorbild · '+tm(byId(d.id).t)+'</a></div></div>').join('');
$$('.drill').forEach((b,i)=>b.onclick=()=>exercise(i));exercise(0);
const dialog=$('#verdict'),jvideo=$('#judgement');
$$('[data-decision]').forEach(b=>b.onclick=()=>{
  film.pause();pausePair();dialog.showModal();jvideo.currentTime=0;jvideo.play().catch(()=>{});
});
$('#close').onclick=()=>dialog.close();
dialog.onclose=()=>{jvideo.pause()};
dialog.onclick=e=>{if(e.target===dialog&&(!between(e.clientX,dialog.getBoundingClientRect().left,dialog.getBoundingClientRect().right)||!between(e.clientY,dialog.getBoundingClientRect().top,dialog.getBoundingClientRect().bottom)))dialog.close()};
document.addEventListener('visibilitychange',()=>{if(document.hidden){film.pause();pausePair();jvideo.pause()}});
const autoPause=new IntersectionObserver(entries=>{
  for(const e of entries)if(!e.isIntersecting){if(e.target===player)film.pause();else pausePair()}
});
autoPause.observe(player);autoPause.observe($('#split'));
if(location.hash.startsWith('#szene-'))document.fonts.ready.then(follow);
