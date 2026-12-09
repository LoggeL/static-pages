import {icon, sketch} from './symbole.js';
import {steps, chapters, prompts, studio, sources, live, slideLabels} from './inhalt.js';
import {topics} from './material.js';
import {player, transcript, setStep, initSound, audioAction} from './ton.js';

const $ = selector => document.querySelector(selector);
const main = $('#inhalt'), modal = $('#modal'), toast=$('#toast');
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2,'0');
const urlFor = (index,frame=0) => '#'+steps[index].id+(frame?'/'+(frame+1):'');
const external = (url,text,cls='text-link') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text} ${icon('external')}</a>`;
const copy = (key,label='Kopieren')=>`<button class="copy" data-copy="${key}">${icon('copy')} ${label}</button>`;
const tip = (text,symbol='bulb')=>`<p class="tip">${icon(symbol)}<span>${text}</span></p>`;
const prompt = key=>`<div class="prompt"><div><strong>${key==='frage'?'Frage für den Chat':'Dein Auftrag'}</strong>${copy(key)}</div><p>${esc(prompts[key])}</p></div>`;
const legal = ()=>`<div class="legal">${sources.map(([name,url])=>external(url,name)).join('')}</div>`;
const voiceActions=['voice','play','speech-play','script','replay'];
let index=0, frame=0, slide=0, topic=-1, device=null, quiz=null, solved=false, lastFocus, timer;
let ownCase='', format='podcast', doneChecks=new Set(), ownTitle='';
const page = () => steps[index].pages?.[frame];

function notify(text) {
  clearTimeout(timer);
  toast.textContent=text;
  toast.classList.add('visible');
  timer=setTimeout(()=>toast.classList.remove('visible'),2800);
}
function displayModal(title,content,cls='') {
  if(!modal.open) lastFocus=document.activeElement;
  modal.className=cls;
  modal.innerHTML=`<div class="dialog-head"><h2 id="modal-title">${title}</h2><button class="circle" aria-label="Schließen" data-do="close">${icon('close')}</button></div><div class="dialog-body">${content}</div>`;
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
}
function closeModal(){if(modal.open) modal.close();}
modal.addEventListener('close',()=>{lastFocus?.focus?.({preventScroll:true}); modal.innerHTML='';});
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
function overview(){
  displayModal('Alle Schritte',`<div class="overview">${steps.map((s,i)=>`<a href="#${s.id}" ${index===i?'aria-current="step"':''}><span>${i?pad(i):icon('mark')}</span>${s.name}${icon('next')}</a>`).join('')}</div>`);
}
function share(){
  displayModal('Mit der Gruppe teilen',`<p>Scanne den QR-Code mit der Handykamera, um diese Anleitung zu öffnen.</p><img class="qr" src="./bilder/kurs.svg" width="270" height="270" alt="QR-Code zur Startseite dieses Kurses"><div class="row">${copy('share','Kurslink kopieren')}${external(live,'Öffnen')}</div>`,'share-modal');
}
function references(){
  displayModal('Quellen & Hinweise',`<h3>Das Beispiel aus dem Frühdienst</h3><p>Die Ausgangssituation ist erfunden. Die Rechnung beruht auf der praktischen Ausbildungszeit je Einsatz. Das vorgeschlagene Gespräch ist ein Beispiel. Prüft rechtliche Aussagen und regionale Vorgaben vor dem Einsatz im Kurs.</p>${legal()}
  <h3>Die Webansicht von Google</h3><p>Die Aufnahmen zeigen die deutsche Browseroberfläche am 9. Dezember 2026. NotebookLM öffnet sich hier als Gemini Notebook. In der App, bei anderen Konten oder nach einem Update können Funktionen anders heißen oder fehlen.</p>
  <div class="legal">${external('https://support.google.com/gemininotebook/answer/16212820?hl=de','Google-Hilfe zur Audio-Zusammenfassung')}${external('https://support.google.com/gemininotebook/answer/16757456?hl=de','Google-Hilfe zu Präsentationen')}</div>
  <h3>Was du hörst und siehst</h3><p>Hörprobe und Folien stammen aus dem Beispiel-Notebook. Die Erzählstimme ist mit Gemini 3.8 Flash TTS erzeugt. Alle Aufnahmen sind als Lernbeispiele gedacht. Die vier Themenkarten verlinken die jeweiligen Originalquellen.</p>
  <h3>Datenschutz</h3><p>Deine eigenen Texte bleiben auf dieser Seite im Arbeitsspeicher. Erst wenn du sie in NotebookLM einfügst, gibst du sie an Google weiter. Nutze erfundene Fälle und freigegebenes Material. Lass Namen, Patientendaten, interne Dienstpläne und Akten weg.</p>
  <p class="credits">Schriften <a href="./fonts/dm-sans-LICENSE.txt">DM Sans</a>, <a href="./fonts/bricolage-grotesque-LICENSE.txt">Bricolage Grotesque</a> und <a href="./fonts/caveat-LICENSE.txt">Caveat</a> · <a href="../">Static Pages</a></p>`);
}

const spark=`<svg class="burst" viewBox="0 0 96 79" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="6" aria-hidden="true"><path d="M22 51Q15 33 12 13M37 45Q45 21 55 6M52 56Q69 43 88 38"/></svg>`;
function home(){
  return `<section class="hero" aria-labelledby="headline">
    <div class="intro">
      <div class="eyebrow"><span class="pulse">${icon('mark')}</span> Praxisanleitung mit NotebookLM</div>
      <h1 id="headline">Dein erster<br><span class="ink">Lernpodcast<span class="period">.</span><svg class="underline" viewBox="0 0 420 24" preserveAspectRatio="none" aria-hidden="true"><path d="M5 18Q145 -3 413 10Q239 6 95 19" fill="none" stroke="currentColor" stroke-width="5.3" stroke-linecap="round" stroke-linejoin="round"/></svg></span></h1>
      <p>Die Anleitung im Frühdienst fällt aus. Was jetzt? Mach aus diesem Fall einen Podcast und passende Folien für deine Gruppe.</p>
      <div class="start-row"><a href="#oeffnen" class="primary large">Anleitung starten ${icon('next')}</a><span>${icon('layers')} 8 Schritte</span></div>
    </div>
    <div class="art">
      <div class="dots"></div>${spark}
      <img class="hero-image" src="./bilder/kopfhoerer.webp" width="1360" height="907" alt="Orange Kopfhörer auf einem aufgeschlagenen Notizblock" fetchpriority="high">
      <div class="doodle" aria-hidden="true">Hör mal rein!<svg viewBox="0 0 101 60"><path d="M88 7C88 33 58 51 9 40M21 31 7 40 19 54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      ${player(true)}
    </div>
  </section>
  <section class="quick" aria-labelledby="quick-title">
    <div class="section-title"><h2 id="quick-title">Direkt einsteigen</h2><button class="text-link" data-do="overview">${icon('list')} Alle Schritte</button></div>
    <div class="shortcuts">${chapters.map((c,i)=>`<a href="${urlFor(c.start)}" class="shortcut">${sketch(i)}<div><span class="small-caps">Schritt ${c.start} + ${c.start+1}</span><strong>${['Notebook anlegen','Quellen prüfen','Podcast erstellen','Folien & Themen'][i]}</strong></div>${icon('next')}</a>`).join('')}</div>
  </section>`;
}

function progress(){
  return `<div class="progressbar">
    <button class="step-index" data-do="overview" aria-label="Schritt ${index} von 8. Alle Schritte öffnen">${icon('list')} Schritt ${index} <span>von 8</span>${icon('down')}</button>
    <div class="segments" aria-label="Schritte">${steps.slice(1).map((s,i)=>`<a href="#${s.id}" class="${i+1===index?'here':i+1<index?'before':''}" title="${s.name}" aria-label="Schritt ${i+1} · ${s.name}" ${i+1===index?'aria-current="step"':''}></a>`).join('')}</div>
    ${external(studio,'NotebookLM öffnen','text-link outbound')}
  </div>`;
}

const prevURL=()=>frame?urlFor(index,frame-1):urlFor(index-1,(steps[index-1].pages?.length||1)-1);
const nextURL=()=>frame+1<steps[index].pages.length?urlFor(index,frame+1):urlFor((index+1)%steps.length);
function controls() {
  const sub=steps[index].pages.length>1;
  const label=index===8?'Zum Start':index===7 && frame===2?'Zu den Themenkarten':'Weiter';
  return `<div class="controls">
    <a class="back" href="${prevURL()}">${icon('back')} Zurück</a>
    ${sub?`<div class="frames">${steps[index].pages.map((p,i)=>`<a aria-label="Bild ${i+1} · ${p.title}" href="${urlFor(index,i)}" ${i===frame?'aria-current="true"':''}></a>`).join('')}</div>`:''}
    <a class="primary" href="${nextURL()}">${label} ${index===8?icon('replay'):icon('next')}</a></div>`;
}
function quizBody(){
  return `<div class="quiz">
    <div class="answers">${[0,2,40].map(n=>`<button data-quiz="${n}" aria-pressed="${quiz===n}">${n} Stunden</button>`).join('')}</div>
    <div class="feedback" aria-live="polite">${quiz===null?'Entscheide dich, bevor du den Chat fragst.':quiz===2?'Richtig! 10 % von 400 sind 40 Stunden. 40 minus 38 ergibt 2.':quiz===0?'38 von 400 sind erst 9,5 %. Wie viel fehlt bis zur 40?':'40 Stunden sind das gesamte Minimum. Zieh die 38 geleisteten Stunden ab.'}</div>
  </div>${prompt('frage')}`;
}
function extra(p){
  switch(p.more){
    case 'open':return `<div class="intro-open"><div class="row"><a class="primary action" href="${studio}" target="_blank" rel="noopener noreferrer">NotebookLM öffnen ${icon('external')}</a></div><p>Melde dich bei <strong>Gemini Notebook</strong> mit deinem Google-Konto an. Schon angemeldet? Dann geh direkt weiter.</p></div>`;
    case 'create':return `<p>Wähle <strong>Neues Notebook</strong>. Landest du gleich in einem leeren Notebook, kannst du es direkt benennen.</p>${tip('Klicke zum Üben auf die orange Markierung im Bild. In einem zweiten Tab kannst du die Schritte direkt nachmachen.','cursor')}`;
    case 'title':return `<div class="mini-quote">Praxisanleitung im Frühdienst ${copy('title','Titel kopieren')}</div>`;
    case 'download':return `<div class="row"><a class="primary action" href="./Fruehdienst.txt" download>${icon('download')} Übungsfall laden</a><button class="text-link" data-do="case">Text lesen</button></div>${tip('Für eigene Fälle nutze erfundene Situationen oder freigegebene Unterlagen. Keine Patientendaten hochladen.','lock')}`;
    case 'links':return `<div class="prompt"><strong>Quellen zum Übungsfall</strong>${legal()}${copy('links','3 Links kopieren')}</div>`;
    case 'paste':return `<div class="row">${copy('links','3 Links kopieren')}</div>${tip('Am Handy länger ins Feld drücken und „Einfügen“ wählen. Am PC geht das mit Strg + V, am Mac mit ⌘ + V.')}`;
    case 'quiz':return quizBody();
    case 'proof':return `<div class="math"><strong>400 × 10 % = 40</strong><span>40 Stunden nötig, 38 geschafft. Es fehlen 2.</span></div>${legal()}${tip('Die Praxisanleitung soll geplant und strukturiert erfolgen. Bloßes Mitlaufen erfüllt diese Anforderung für sich genommen nicht.')}`;
    case 'podcast': case 'folien':return prompt(p.more);
    case 'listen':return `${player()}${transcript()}<p class="duration-hint">Unser Ergebnis dauert <strong>20:17 Minuten</strong>. Eure Kursfolge soll 10 bis 12 Minuten dauern. Prüft die Laufzeit und kürzt euer Drehbuch bei Bedarf.</p><button class="text-link" data-do="download-info">${icon('download')} So speicherst du deine Folge</button>${tip('Hörauftrag für die ganze Folge. Welche Aussage ist gesetzlich belegt, welche ist ein Vorschlag für das Gespräch?','headphone')}`;
    case 'slides':return `<div class="slide-test">${slide<3?tip('Schaut euch erst die Situation und dann die Rechnung an. Auf Folie 4 wartet der Fehler.','slides'):`<button class="copy" data-do="reveal">${icon('zoom')} ${solved?'Markierung ausblenden':'Fehler aufdecken'}</button>${solved?'<p role="status">Die letzte Notiz unten rechts ergibt keinen Sinn. Streiche sie. Als Hinweis reicht „Gemeinsam einen Ersatztermin finden“. Prüfe auch die kleinen Quellenangaben vor der Präsentation.</p>':''}`}</div>`;
    default:return '';
  }
}

function picture(p,large=false) {
  const [file,x,y,w,h]=p.mobile && (device??matchMedia('(max-width: 650px)').matches) ? p.mobile : [p.file,...p.rect];
  const rect=`left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
  const markerPos=(x+w>89?'leftpin':'rightpin')+(y<9?' pin-low':'');
  const play=p.more==='listen';
  const box=`<span class="target ${markerPos}" style="${rect}"><span class="pin">${icon('cursor')}</span></span>`;
  return `<div class="shot ${large?'zoomed':''}">
    <img src="./bilder/${file}" alt="${esc(p.alt)}" ${large?'':'data-do="zoom"'} draggable="false">
    ${large?box:play?`<button data-do="play" class="target ${markerPos}" style="${rect}" aria-label="Hörprobe über die Markierung abspielen oder pausieren"><span class="pin">${icon('cursor')}</span></button>`:`<a href="${nextURL()}" class="target ${markerPos}" style="${rect}" aria-label="${p.action} · weiter in der Anleitung"><span class="pin">${icon('cursor')}</span></a>`}
    </div>`;
}
function slideImage(large=false){
  return `<div class="slide-pic ${solved&&slide===3?'flagged':''}"><img src="./bilder/folie-${slide+1}.webp" width="1150" height="642" alt="${slideLabels[slide]}" ${large?'':'data-do="zoom"'}></div>`;
}
function slideNav(){
  return `<div class="slide-nav"><button data-do="slide-prev" class="circle" aria-label="Vorige Folie" ${slide===0?'disabled':''}>${icon('back')}</button><span>Folie ${slide+1} von 4</span><button data-do="slide-next" class="circle" aria-label="Nächste Folie" ${slide===3?'disabled':''}>${icon('next')}</button></div>`;
}
function media(p){
  const showMobile=device??matchMedia('(max-width: 650px)').matches;
  const slides=p.more==='slides';
  return `<figure class="media palette-${Math.floor((index-1)/2)}">
    <div class="framebar"><span>${slides?'Beispielfolien':p.mobile?`<button data-do="device" class="device" aria-label="Zur ${showMobile?'PC-':'Handy'}ansicht wechseln">${icon(showMobile?'phone':'screen')} ${showMobile?'Handyansicht':'PC-Ansicht'} ${icon('down')}</button>`:`${icon('screen')} Webansicht`}</span>
    <button class="zoom" data-do="zoom" aria-label="Bild vergrößern">${icon('expand')} <span>Vergrößern</span></button></div>
    <div class="photo">${slides?slideImage():picture(p)}</div>
    <figcaption>${slides?slideNav():p.more==='listen'?`<button data-do="play" class="click-hint">${icon('headphone')} Hörprobe starten / pausieren</button>`:`<a href="${nextURL()}" class="click-hint">${icon('cursor')} ${p.action}</a>`}</figcaption>
  </figure>`;
}
function zoom(){
  const p=page();
  displayModal(p.more==='slides'?'Recht auf Praxisanleitung':p.action, p.more==='slides'?slideImage(true)+slideNav():`<div class="zoom-scroll">${picture(p,true)}</div><p class="zoom-note">Auf kleinen Bildschirmen kannst du den Ausschnitt verschieben.</p>`,'wide');
  const scroller = modal.querySelector('.zoom-scroll');
  if (scroller) {
    const target = scroller.querySelector('.target');
    const center = () => {
      const area = scroller.getBoundingClientRect(), box = target.getBoundingClientRect();
      scroller.scrollBy({left:box.x + box.width/2 - area.x - area.width/2, top:box.y + box.height/2 - area.y - area.height/2, behavior:'instant'});
    };
    const img = scroller.querySelector('img');
    if (img.complete) center(); else img.addEventListener('load',center,{once:true});
  }
}

function lesson(){
  const p=page(), length=steps[index].pages.length;
  return `${progress()}<section class="lesson">
    <div class="lesson-copy">
    <div class="eyebrow">${steps[index].name} ${length>1?`<span>·</span> ${frame+1}/${length}`:''}</div>
    <h1>${p.title}</h1>
    <p>${p.text}</p>
    <div class="extra">${extra(p)}</div>${p.hint?tip(p.hint):''}
    </div>
    <div class="view">${media(p)}</div>
    </section>${controls()}`;
}

function groupPrompt() {
  const personal=topic===4;
  if (personal&&!ownCase.trim())return '';
  const t=topics[topic];
  const subject=personal?(ownTitle.trim()||'Mein Lernfall'):t.title;
  const intro=personal?ownCase.trim():`„${t.hook}“ ${t.case}`;
  const q=personal?'Was ist daran schwierig? Welche Handlungsoptionen gibt es? Wie erkläre ich die Entscheidung einer neuen Kollegin?':t.questions.join(' ');
  const task=format==='podcast'
    ? 'Erstellt einen deutschsprachigen Lernpodcast für Praxisanleitende. Startet mitten im Gespräch. Eine Person fragt nach, die andere erklärt in Alltagssprache. Plant für 10 bis 12 Minuten. Endet mit einem Merksatz und einer Frage an die Gruppe. Nur gesprochener Dialog.'
    : 'Erstelle vier kurze deutschsprachige Folien für Praxisanleitende. Zeige zuerst den Fall, dann die Frage, auf der dritten Folie die begründete Lösung und zuletzt einen Satz für das Gespräch. Nutze große Schrift, pro Folie eine Kernaussage.';
  return `${task}\n\n${subject}\n${intro}\n\n${q}\n\nVerwende nur die ausgewählten Quellen. Trenne Bundesrecht, bayerische Vorgaben und Vorschläge für die Praxis. Nenne zu jeder Rechtsaussage die genaue Fundstelle. Lass offen, was nicht belegt ist.`;
}

function workshop(){
  const personal=topic===4, t=topics[topic];
  const questions=t?`<div class="case-content"><span class="small-caps">Eure Szene</span><h2>„${t.hook}“</h2><p>${t.case}</p>
    <h3>Das klärt ihr in der Folge</h3><ol>${t.questions.map(q=>`<li>${q}</li>`).join('')}</ol>
    <details class="topic-sources"><summary>Quellen ansehen (${t.links.length})</summary><div class="legal">${t.links.map(l=>external(l.url,l.label)).join('')}</div></details><div class="row">${copy('sources','Quellenlinks kopieren')}</div></div>`:
    `<div class="case-content"><span class="small-caps">Euer eigener Fall</span><h2>Was beschäftigt euch auf Station?</h2>
    <label for="ownTitle">Thema</label><input id="ownTitle" autocomplete="off" maxlength="100" placeholder="Feedback nach der Übergabe" value="${esc(ownTitle)}">
    <label for="ownCase">Erfundene Situation und eure Frage</label><textarea id="ownCase" maxlength="800" rows="5" placeholder="Eine neue Kollegin fragt nach der Übergabe …">${esc(ownCase)}</textarea>${tip('Keine echten Personendaten eintragen. Der Text bleibt bis zum Neuladen hier im Browser.','lock')}</div>`;
  return `<section class="workshop">${questions}
    <div class="case-output"><h2>Euer Auftrag an die KI</h2>
    <p>Legt für euer Thema ein eigenes Notebook an. Fügt ${personal?'eure geprüften Quellen':'die verlinkten Texte über „Websites“'} hinzu. Öffnet im Studio das gewünschte Format.</p>
    <div class="formats">${['podcast','folien'].map((f,i)=>`<button data-format="${f}" aria-pressed="${f===format}">${icon(i?'slides':'mic')} ${i?'Folien':'Podcast'}</button>`).join('')}</div>
    <div class="generated"><p id="customPrompt">${esc(groupPrompt()||'Trage zuerst einen fiktiven Fall und eine Frage ein.')}</p>
    ${copy('custom','Auftrag kopieren')}</div></div>
  </section>
  <section class="delivery"><h2>Vor der Kursrunde</h2><p>Für eure eigene Aufnahme könnt ihr die KI-Folge als Hörvorlage nutzen. Verteilt Moderation, Quellencheck und Praxisrolle. Gebt die fertige Aufnahme nur auf der internen Kursplattform ab.</p>
    ${['Ein konkreter Fall und ein Lösungsvorschlag sind hörbar.','Paragrafen, Zahlen und Bayern-Fristen sind mit der Kursleitung geprüft.','Alle Stimmen sind verständlich. Die Kursfolge dauert 10 bis 12 Minuten.'].map((c,i)=>`<label><input type="checkbox" data-check="${i}" ${doneChecks.has(i)?'checked':''}>${c}</label>`).join('')}
    <strong id="done" role="status">${checkText()}</strong></section>`;
}
const checkText=()=>doneChecks.size===3?'Bereit für die Kursrunde. Welche Frage wollt ihr den anderen stellen?':doneChecks.size+' von 3 geprüft';
function groups(){
  return `${progress()}<section class="groups">
    <div class="eyebrow">Themenkarten · Praxisanleitung in Bayern</div><h1>Jetzt seid ihr dran.</h1>
    <p>Wählt eure Gruppe oder erfindet eine eigene Szene. Ihr bekommt Leitfragen, passende Quellen und einen Auftrag zum Kopieren.</p>
    <div class="group-tabs">${topics.map((t,i)=>`<a href="#themen/${i+1}" ${topic===i?'aria-current="true"':''}><span class="small-caps">Gruppe ${i+1}</span>${t.title}${icon('next')}</a>`).join('')}<a href="#themen/eigen" ${topic===4?'aria-current="true"':''}><span class="small-caps">Freie Wahl</span>Eigenes Thema ${icon('plus')}</a></div>
    <div id="workshop">${topic<0?'':workshop()}</div>
    ${topic<0?`<div class="big-tip">${icon('mic')}<div><h2>Eine Folge in 10 bis 12 Minuten</h2><p>Einigt euch zuerst auf einen Satz, den eure Zuhörerinnen und Zuhörer mitnehmen sollen. Dann plant die Folge rückwärts. Welcher Fall macht diesen Satz verständlich?</p><div class="timeline">${['1 bis 2 Min. | Szene','3 Min. | Rechtslage','4 bis 5 Min. | Lösung','1 bis 2 Min. | Fazit'].map(t=>`<span>${t.replace(' | ','<br>')}</span>`).join('')}</div></div></div>`:''}</section>${controls()}`;
}
function updateCustom(){
  if(!$('#customPrompt'))return;
  const text=groupPrompt();
  $('#customPrompt').textContent=text||'Trage zuerst einen fiktiven Fall und eine Frage ein.';
  $('[data-copy="custom"]').disabled=!text;
  document.querySelectorAll('[data-format]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.format===format)));
}
function parseRoute(){
  const [id,part]=location.hash.slice(1).split('/');
  const i=Math.max(0,steps.findIndex(s=>s.id===id));
  const n=Number(part)-1;
  const f=Number.isInteger(n)&&n>=0&&n<steps[i].pages?.length?n:0;
  const selected=i===8?(part==='eigen'?4:Number.isInteger(n)&&n>=0&&n<4?n:-1):-1;
  return [i,f,selected];
}
function route({initial=false}={}) {
  closeModal();
  const [i,f,selected]=parseRoute();
  const switching=i===8 && topic!==selected;
  if(switching) {doneChecks=new Set();format='podcast';}
  if(index!==i||f!==frame) {slide=0; solved=false;}
  index=i; frame=f; topic=selected;
  document.title=(index?steps[index].name:'Dein erster Lernpodcast')+' · Lernstudio';
  $('#overview').classList.toggle('active',index!==8);
  $('#themenlink').classList.toggle('active',index===8);
  main.className='wrap '+(index===0?'start-page':index===8?'topic-page':'teach-page');
  main.innerHTML=index===0?home():index===8?groups():lesson();
  if(index===8)updateCustom();
  setStep(index);
  if(!initial)main.focus({preventScroll:true});
  if(switching && selected>=0 && !initial){
    const target=matchMedia('(max-width:760px)').matches?$('#workshop'):$('.group-tabs');
    target.scrollIntoView({block:'start'});
  } else window.scrollTo({top:0,behavior:'instant'});
}
function updatePicture(){
  if(!$('.view'))return;
  $('.view').innerHTML=media(page());
}
function changeSlide(by){
  slide=Math.max(0,Math.min(3,slide+by));
  if(modal.open)zoom();
  updatePicture();
  $('.extra').innerHTML=extra(page());
  const parent=modal.open?modal:main;
  const selector=by>0 && slide<3 || slide===0?'slide-next':'slide-prev';
  parent.querySelector('[data-do="'+selector+'"]')?.focus({preventScroll:true});
}
async function clipboard(key,el) {
  let text=prompts[key];
  if(key==='title')text='Praxisanleitung im Frühdienst';
  if(key==='share')text=live;
  if(key==='custom')text=groupPrompt();
  if(key==='sources')text=topics[topic].links.map(l=>l.url).join('\n');
  if(key==='fall')text=$('#casetext').textContent;
  if(!text)return;
  try {
    await navigator.clipboard.writeText(text);
    const prior=el.innerHTML;
    el.innerHTML=icon('check')+' Kopiert';
    el.disabled=true;
    setTimeout(()=>{el.innerHTML=prior; el.disabled=false;updateCustom();},1600);
  } catch {
    displayModal('Text kopieren',`<p>Markiere den Text und kopiere ihn über dein Gerät.</p><textarea id="manual" readonly rows="9">${esc(text)}</textarea>`);
    $('#manual').select();
  }
}
async function readCase(){
  try{
    const r=await fetch('./Fruehdienst.txt');
    if(!r.ok)throw Error();
    const text=await r.text();
    displayModal('Übungsfall',`<div class="row">${copy('fall','Fall kopieren')}<a href="./Fruehdienst.txt" download class="text-link">Datei laden ${icon('download')}</a></div><p id="casetext">${esc(text)}</p>`);
  }catch{notify('Öffne den Fall über „Übungsfall laden“.');}
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button,a,[data-do]');
  if(!el)return;
  if(el.getAttribute('href')?.startsWith('#') && !el.classList.contains('skip')){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    const hash=el.getAttribute('href');
    if(location.hash===hash){closeModal(); window.scrollTo(0,0);return;}
    history.pushState(null,'',hash);
    route();
    return;
  }
  if(el.dataset.copy){clipboard(el.dataset.copy,el);return;}
  if(el.dataset.quiz!=null){
    quiz=Number(el.dataset.quiz);
    $('.extra').innerHTML=quizBody();
    $('[data-quiz="'+quiz+'"]').focus({preventScroll:true});
    return;
  }
  if(el.dataset.format){format=el.dataset.format; updateCustom();return;}
  const a=el.dataset.do;
  if(voiceActions.includes(a)){audioAction(a);return;}
  switch(a){
    case 'overview':overview();break;
    case 'share':share();break;
    case 'close':closeModal();break;
    case 'case':readCase();break;
    case 'download-info':displayModal('Folge speichern','<p>Öffne in der Zeile deiner Folge das Dreipunktmenü. Wähle <strong>Herunterladen</strong> und speichere die Datei auf deinem Gerät. In unserem Test war es eine M4A-Datei. Nutze für die Abgabe nur eure interne Kursplattform.</p><img class="menu-shot" src="./bilder/menue.webp" alt="Menü der Folge. Herunterladen steht unter Umbenennen.">');break;
    case 'references':references();break;
    case 'zoom':zoom();break;
    case 'device':device=!(device??matchMedia('(max-width:650px)').matches);updatePicture();$('.device').focus({preventScroll:true});break;
    case 'slide-prev':changeSlide(-1);break;
    case 'slide-next':changeSlide(1);break;
    case 'reveal':solved=!solved;updatePicture();$('.extra').innerHTML=extra(page());$('[data-do="reveal"]').focus({preventScroll:true});break;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='ownCase'){ownCase=e.target.value;updateCustom();}
  if(e.target.id==='ownTitle'){ownTitle=e.target.value;updateCustom();}
  if(e.target.dataset.check!=null){
    const n=Number(e.target.dataset.check);
    if(e.target.checked) doneChecks.add(n);else doneChecks.delete(n);
    $('#done').textContent=checkText();
  }
});
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.repeat)return;
  const dir=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(!dir)return;
  if(page()?.more==='slides'&&(modal.open||e.target.closest('.slide-nav'))){e.preventDefault();changeSlide(dir);return;}
  if(modal.open||index===8||(!index&&dir<0))return;
  e.preventDefault();
  history.pushState(null,'',dir<0?prevURL():nextURL());
  route();
});
window.addEventListener('hashchange',()=>{if(location.hash!=='#inhalt')route();});
matchMedia('(max-width: 650px)').addEventListener('change',()=>{device=null;updatePicture();});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
initSound(notify);
route({initial:true});
