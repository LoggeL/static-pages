import {icon, sketch} from './symbole.js';
import {shots,slideShot} from './aufnahmen.js';
import {preview,showViewer,hideViewer,viewerOpen,toggleZoom,zoomVisible} from './ansicht.js';
import {steps, research, chapters, prompts, studio, sources, live, slideLabels} from './inhalt.js';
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
const prompt = key=>`<div class="prompt"><div><strong>${key==='frage'?'Frage für den Chat':key==='recherche'?'Recherchefrage':'Dein Auftrag'}</strong>${copy(key)}</div><p>${esc(prompts[key])}</p></div>`;
const legal = ()=>`<div class="legal">${sources.map(([name,url])=>external(url,name)).join('')}</div>`;
const voiceActions=['voice','play','speech-play','script','replay'];
let index=0, frame=0, slide=0, topic=-1, device=null, quiz=null, solved=false, lastFocus, timer;
let ownCase='', format='podcast', doneChecks=new Set(), ownTitle='';
let researching=false;
const currentLesson=()=>researching?research:steps[index];
const page=()=>currentLesson().pages?.[frame];
const frameURL=f=>researching?'#recherche'+(f?'/'+(f+1):''):urlFor(index,f);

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
modal.addEventListener('close',()=>{
  if(modal.open)return;
  if(location.hash==='#uebungsfall')history.replaceState(null,'','#quellen');
  lastFocus?.focus?.({preventScroll:true});
  modal.innerHTML='';
});
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();}});
function overview(){
  displayModal('Alle Schritte',`<div class="overview">${steps.map((s,i)=>`<a href="#${s.id}" ${index===i?'aria-current="step"':''}><span>${i?pad(i):icon('mark')}</span>${s.name}${icon('next')}</a>`).join('')}</div>`);
}
const codes={
  share:{file:'kurs.svg',label:'Öffne diese Seite',title:'Öffne diese Seite',detail:'Scanne den Code mit der Handykamera, um die Anleitung zu öffnen.',url:live},
  notebooklm:{file:'notebooklm.svg',label:'NotebookLM',title:'NotebookLM öffnen',detail:'Scanne den Code, um NotebookLM im Browser zu öffnen. Melde dich dort mit deinem Google-Konto an.',url:studio},
  uebungsfall:{file:'uebungsfall.svg',label:'Übungsfall',title:'Übungsfall aufs Handy laden',detail:'Scanne den Code, um den Fall „Praxisanleitung im Frühdienst“ zu lesen, zu kopieren oder als Textdatei zu speichern.',url:live+'#uebungsfall'}
};
function qrButton(key) {
  const {file,label}=codes[key];
  return `<button data-do="${key}" class="qr-tile" aria-label="QR-Code vergrößern · ${label}" aria-haspopup="dialog">
    <img alt="" src="./bilder/${file}" width="112" height="112">
    <span><strong>${label}</strong><small>${icon('expand')} QR-Code vergrößern</small></span>
  </button>`;
}
function share(key){
  const {file,label,title,detail,url}=codes[key];
  displayModal(title,`<p>${detail}</p><img class="qr" src="./bilder/${file}" width="400" height="400" alt="QR-Code · ${label}"><div class="row">${copy(key,key==='share'?'Kurslink kopieren':'Link kopieren')}${key==='uebungsfall'?'<button class="text-link" data-do="case">Fall lesen</button>':external(url,'Öffnen')}</div>`,'share-modal');
}
const researchLink=()=>`<a class="research-link" href="#recherche">${icon('research')}<span><small>Alternative zu den Links</small>Mit Deep Research suchen</span>${icon('next')}</a>`;

function references(){
  displayModal('Quellen & Hinweise',`<h3>Das Beispiel aus dem Frühdienst</h3><p>Die Ausgangssituation ist erfunden. Die Rechnung beruht auf der praktischen Ausbildungszeit je Einsatz. Das vorgeschlagene Gespräch ist ein Beispiel. Prüft rechtliche Aussagen und regionale Vorgaben vor dem Einsatz im Kurs.</p>${legal()}
  <h3>Die Webansicht von Google</h3><p>Die Aufnahmen zeigen die deutsche Browseroberfläche am 9. Dezember 2026. NotebookLM öffnet sich hier als Gemini Notebook. In der App, bei anderen Konten oder nach einem Update können Funktionen anders heißen oder fehlen.</p>
  <div class="legal">${external('https://support.google.com/gemininotebook/answer/16212820?hl=de','Google-Hilfe zur Audio-Zusammenfassung')}${external('https://support.google.com/gemininotebook/answer/16757456?hl=de','Google-Hilfe zu Präsentationen')}</div>
  <div class="legal">${external('https://support.google.com/gemininotebook/answer/16215270?co=GENIE.Platform%3DDESKTOP&hl=de','Google-Hilfe zu Quellen und Deep Research')}</div>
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
      <div class="start-row"><div class="entry-actions"><a href="#oeffnen" class="primary large">Anleitung starten ${icon('next')}</a><button class="text-link" data-do="start-fullscreen">${icon('expand')} Im Vollbild starten</button></div>${qrButton('share')}</div>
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

const prevURL=()=>frame?frameURL(frame-1):researching?'#quellen':urlFor(index-1,(steps[index-1].pages?.length||1)-1);
const nextURL=()=>frame+1<currentLesson().pages.length?frameURL(frame+1):urlFor((index+1)%steps.length);
function controls() {
  const sub=currentLesson().pages.length>1;
  const label=index===8?'Zum Start':index===7 && frame===2?'Zu den Themenkarten':'Weiter';
  return `<div class="controls">
    <a class="back" href="${prevURL()}">${icon('back')} Zurück</a>
    ${sub?`<div class="frames">${currentLesson().pages.map((p,i)=>`<a aria-label="Bild ${i+1} · ${p.title}" href="${frameURL(i)}" ${i===frame?'aria-current="true"':''}></a>`).join('')}</div>`:''}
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
    case 'open':return `<div class="intro-open"><div class="qr-row">${qrButton('notebooklm')}<a class="primary action" href="${studio}" target="_blank" rel="noopener noreferrer">NotebookLM öffnen ${icon('external')}</a></div><p>Melde dich bei <strong>Gemini Notebook</strong> mit deinem Google-Konto an. Schon angemeldet? Dann geh direkt weiter.</p></div>`;
    case 'create':return `<p>Wähle <strong>Neues Notebook</strong>. Landest du gleich in einem leeren Notebook, kannst du es direkt benennen.</p>${tip('Die Lupe zeigt dir das Detail. Mit „Vollbild“ kannst du die ganze Anleitung groß durchklicken.','cursor')}`;
    case 'title':return `<div class="mini-quote">Praxisanleitung im Frühdienst ${copy('title','Titel kopieren')}</div>`;
    case 'download':return `<div class="qr-row">${qrButton('uebungsfall')}<div class="case-buttons"><a class="primary action" href="./Fruehdienst.txt" download>${icon('download')} Übungsfall laden</a><button class="text-link" data-do="case">Text lesen oder kopieren</button></div></div>${tip('Nutze nur freigegebene Unterlagen ohne Patientendaten.','lock')}${researchLink()}`;
    case 'links':return `<div class="prompt"><strong>Quellen zum Übungsfall</strong>${legal()}${copy('links','3 Links kopieren')}</div>${researchLink()}`;
    case 'research':return `<a href="#quellen/2" class="text-link">${icon('link')} Lieber die drei Links einfügen</a>`;
    case 'auftrag':return prompt('recherche');
    case 'check-sources':return `<div class="prompt"><strong>Vergleiche mit den amtlichen Texten</strong>${legal()}</div>`;
    case 'import':return `<a class="text-link" href="#quellen/2">${icon('link')} Fehlende Links ergänzen</a>`;
    case 'paste':return `<div class="row">${copy('links','3 Links kopieren')}</div>${tip('Am Handy länger ins Feld drücken und „Einfügen“ wählen. Am PC geht das mit Strg + V, am Mac mit ⌘ + V.')}`;
    case 'quiz':return quizBody();
    case 'proof':return `<div class="math"><strong>400 × 10 % = 40</strong><span>40 Stunden nötig, 38 geschafft. Es fehlen 2.</span></div>${legal()}${tip('Die Praxisanleitung soll geplant und strukturiert erfolgen. Bloßes Mitlaufen erfüllt diese Anforderung für sich genommen nicht.')}`;
    case 'podcast': case 'folien':return prompt(p.more);
    case 'listen':return `${player()}${transcript()}<p class="duration-hint">Unser Ergebnis dauert <strong>20:17 Minuten</strong>. Eure Kursfolge soll 10 bis 12 Minuten dauern. Prüft die Laufzeit und kürzt euer Drehbuch bei Bedarf.</p><button class="text-link" data-do="download-info">${icon('download')} So speicherst du deine Folge</button>${tip('Hörauftrag für die ganze Folge. Welche Aussage ist gesetzlich belegt, welche ist ein Vorschlag für das Gespräch?','headphone')}`;
    case 'slides':return `<div class="slide-test">${slide<3?tip('Schaut euch erst die Situation und dann die Rechnung an. Auf Folie 4 wartet der Fehler.','slides'):`<button class="copy" data-do="reveal">${icon('zoom')} ${solved?'Markierung ausblenden':'Fehler aufdecken'}</button>${solved?'<p role="status">Die letzte Notiz unten rechts ergibt keinen Sinn. Streiche sie. Als Hinweis reicht „Gemeinsam einen Ersatztermin finden“. Prüfe auch die kleinen Quellenangaben vor der Präsentation.</p>':''}`}</div>`;
    default:return '';
  }
}

const deviceQuery=matchMedia('(max-width: 650px)');
const isMobile=()=>device??deviceQuery.matches;
const downloadPicture={shot:'speichern',action:'Herunterladen',title:'Folge speichern',alt:'Im Dreipunktmenü der Audio-Zusammenfassung steht Herunterladen unter Umbenennen.',text:'Öffne in der Zeile deiner Folge das Dreipunktmenü und wähle <strong>Herunterladen</strong>. In unserem Test war es eine M4A-Datei. Nutze für die Abgabe nur eure interne Kursplattform.'};
let saving=false;
function currentImage(p) {
  if(p.more==='slides')return {...slideShot(slide+1),alt:slideLabels[slide],flagged:solved&&slide===3};
  const [pc,phone]=shots[p.shot];
  return {...(phone && isMobile()?phone:pc),alt:p.alt};
}
function slideNav(){
  return `<div class="slide-nav"><button data-do="slide-prev" class="circle" aria-label="Vorige Folie" ${slide===0?'disabled':''}>${icon('back')}</button><span>Folie ${slide+1} von 4</span><button data-do="slide-next" class="circle" aria-label="Nächste Folie" ${slide===3?'disabled':''}>${icon('next')}</button></div>`;
}
function media(p){
  const slides=p.more==='slides', phone=!!shots[p.shot]?.[1];
  const label=slides?'Beispielfolien':phone?`<button data-do="device" class="device" aria-label="Zur ${isMobile()?'PC-':'Handy'}ansicht wechseln">${icon(isMobile()?'phone':'screen')} ${isMobile()?'Handyansicht':'PC-Ansicht'} ${icon('down')}</button>`:icon('screen')+' Webansicht';
  return `<figure class="media palette-${Math.floor((index-1)/2)}">
    <div class="framebar"><span>${label}</span>
    <button class="zoom" data-do="fullscreen" aria-label="Vollbild öffnen">${icon('expand')} Vollbild</button></div>
    <div class="photo">${preview(currentImage(p),p.action)}</div>
    <figcaption>${slides?slideNav():`<button data-do="detail" class="click-hint">${icon('zoom')} ${p.action} <span>· Zoom</span></button>`}</figcaption>
  </figure>`;
}
function viewerNavigate(dir){
  if(saving){hideViewer();return;}
  if(page().more==='slides' && slide+dir>=0 && slide+dir<4){changeSlide(dir);return;}
  history.pushState(null,'',dir<0?prevURL():nextURL());
  route({keepViewer:true});
}
function screen({detail=false,fullscreen=false,download=false}={}) {
  saving=download;
  const p=saving?downloadPicture:page();
  const slides=p.more==='slides', num=currentLesson().pages.length;
  const withQR=p.more==='open'?'notebooklm':p.more==='download'?'uebungsfall':'';
  const key={auftrag:'recherche',quiz:'frage',links:'links',paste:'links',podcast:'podcast',folien:'folien'}[p.more];
  const copyLabel=key==='links'?'Links kopieren':key==='frage'||key==='recherche'?'Frage kopieren':'Auftrag kopieren';
  const actions=(key?`<button class="lens-qr" data-copy="${key}" aria-label="${copyLabel}">${icon('copy')}<span>${copyLabel}</span></button>`:'')
    +(withQR?`<button data-do="${withQR}" class="lens-qr" aria-label="QR-Code für ${withQR==='notebooklm'?'NotebookLM':'den Übungsfall'}">${icon('qr')}<span>${withQR==='notebooklm'?'NotebookLM':'Übungsfall'}</span></button>`:'')
    +(p.more==='listen'?`<button class="lens-qr" data-do="play" aria-label="Hörprobe abspielen oder pausieren">${icon('headphone')}<span>Hörprobe</span></button>`:'')
    +(p.more==='download'||p.more==='links'?`<a class="lens-qr" href="#recherche" aria-label="Mit Deep Research suchen">${icon('research')}<span>Deep Research</span></a>`:'')
    +`<button class="lens-sound" data-do="voice" aria-pressed="${$('#voice').getAttribute('aria-pressed')}" aria-label="Erzählstimme im Vollbild">${icon($('#voice').getAttribute('aria-pressed')==='true'?'voice':'mute')}</button>`;
  const label=slides?'Folie '+(slide+1)+' von 4':researching?'Deep Research · '+(frame+1)+'/'+num:
    'Schritt '+index+' von 8'+(num>1?' · Bild '+(frame+1)+'/'+num:'');
  const previous=`<button data-do="view-back" class="lens-back" aria-label="${saving?'Zur Anleitung':'Vorheriges Bild'}">${icon('back')}<span>Zurück</span></button>`;
  const next=`<button data-do="view-next" class="lens-next" aria-label="${saving?'Zur Anleitung':'Weiter'}"><span>${saving?'Fertig':slides && slide===3?'Themen':'Weiter'}</span>${icon('next')}</button>`;
  const caption=slides?(slide===3?'Findest du die erfundene Beschriftung auf der letzten Folie?':'Tippe auf die Folie, um sie zu vergrößern.'):
    p.more==='open'?'Scanne den QR-Code für NotebookLM oder öffne <strong>notebooklm.google.com</strong>. Klicke auf die orange Lupe, um den Anmeldeknopf zu sehen.':
    p.more==='download'?'Lade dein Material hoch oder arbeite mit dem Übungsfall. Öffne ihn über den QR-Code oben. Verwende nur freigegebene Unterlagen ohne Patientendaten.':p.text;
  showViewer({image:currentImage(p),title:slides?'Recht auf Praxisanleitung':p.action,context:label,caption,previous,next,actions,detail,fullscreen});
}

function lesson(){
  const p=page(), length=currentLesson().pages.length;
  return `${progress()}<section class="lesson">
    <div class="lesson-copy">
    <div class="eyebrow">${currentLesson().name} ${length>1?`<span>·</span> ${frame+1}/${length}`:''}</div>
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
  const optional=id===research.id;
  const i=(optional||id==='uebungsfall')?3:Math.max(0,steps.findIndex(s=>s.id===id));
  const n=Number(part)-1;
  const length=(optional?research:steps[i]).pages?.length||0;
  const f=Number.isInteger(n)&&n>=0&&n<length?n:0;
  const selected=i===8?(part==='eigen'?4:Number.isInteger(n)&&n>=0&&n<4?n:-1):-1;
  return [i,f,selected,optional];
}
function route({initial=false,keepViewer=false}={}) {
  closeModal();
  const [i,f,selected,optional]=parseRoute();
  const stay=keepViewer&&viewerOpen()&&i>0&&i<8;
  if(!stay)hideViewer();
  researching=optional;
  const switching=i===8 && topic!==selected;
  if(switching) {doneChecks=new Set();format='podcast';}
  if(index!==i||f!==frame) {slide=0; solved=false;}
  index=i; frame=f; topic=selected;
  document.title=(index?currentLesson().name:'Dein erster Lernpodcast')+' · Lernstudio';
  $('#overview').classList.toggle('active',index!==8);
  $('#themenlink').classList.toggle('active',index===8);
  main.className='wrap '+(index===0?'start-page':index===8?'topic-page':'teach-page');
  main.innerHTML=index===0?home():index===8?groups():lesson();
  if(index===8)updateCustom();
  setStep(index,researching?'recherche':undefined);
  if(stay)screen();
  if(location.hash==='#uebungsfall')readCase(true);
  if(!initial&&!stay)main.focus({preventScroll:true});
  if(switching && selected>=0 && !initial){
    const target=matchMedia('(max-width:760px)').matches?$('#workshop'):$('.group-tabs');
    target.scrollIntoView({block:'start'});
  } else window.scrollTo({top:0,behavior:'instant'});
}
function updatePicture(){
  if(!$('.view'))return;
  $('.view').innerHTML=media(page());
  if(viewerOpen())screen({download:saving,detail:zoomVisible()});
}
function changeSlide(by){
  slide=Math.max(0,Math.min(3,slide+by));

  updatePicture();
  $('.extra').innerHTML=extra(page());
  if(viewerOpen())return;
  const selector=(by>0 && slide<3) || slide===0?'slide-next':'slide-prev';
  main.querySelector('[data-do="'+selector+'"]')?.focus({preventScroll:true});
}
async function clipboard(key,el) {
  let text=prompts[key];
  if(key==='title')text='Praxisanleitung im Frühdienst';
  if(Object.hasOwn(codes,key))text=codes[key].url;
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
async function readCase(fromCode=false){
  try{
    const r=await fetch('./Fruehdienst.txt');
    if(!r.ok)throw Error();
    const text=await r.text();
    if(fromCode && location.hash!=='#uebungsfall')return;
    displayModal('Übungsfall',`<div class="row">${copy('fall','Fall kopieren')}<a href="./Fruehdienst.txt" download class="text-link">Datei herunterladen ${icon('download')}</a></div><p id="casetext">${esc(text)}</p>`);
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
    route({keepViewer:el.closest('#viewer')!==null});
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
  if(voiceActions.includes(a)){
    audioAction(a);
    if(a==='voice' && viewerOpen()){
      const button=$('.lens-sound'), state=$('#voice').getAttribute('aria-pressed');
      button.setAttribute('aria-pressed',state);
      button.innerHTML=icon(state==='true'?'voice':'mute');
    }
    return;
  }
  switch(a){
    case 'overview':overview();break;
    case 'share':case 'uebungsfall':case 'notebooklm':share(a);break;
    case 'close':closeModal();break;
    case 'case':readCase();break;
    case 'download-info':screen({download:true});break;
    case 'start-fullscreen':
      history.pushState(null,'','#oeffnen');
      route();
      screen({fullscreen:true});
      break;
    case 'fullscreen':screen({fullscreen:true});break;
    case 'detail':screen({detail:true});break;
    case 'close-viewer':hideViewer();break;
    case 'toggle-zoom':toggleZoom();break;
    case 'view-back':viewerNavigate(-1);break;
    case 'view-next':viewerNavigate(1);break;
    case 'references':references();break;
    case 'device':device=!isMobile();updatePicture();$('.device').focus({preventScroll:true});break;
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
  if(viewerOpen()&&!modal.open){e.preventDefault();viewerNavigate(dir);return;}
  if(page()?.more==='slides'&&!modal.open&&e.target.closest('.slide-nav')){e.preventDefault();changeSlide(dir);return;}
  if(modal.open||index===8||(!index&&dir<0))return;
  e.preventDefault();
  history.pushState(null,'',dir<0?prevURL():nextURL());
  route();
});
window.addEventListener('hashchange',()=>{if(location.hash!=='#inhalt')route();});
deviceQuery.addEventListener('change',()=>{device=null;updatePicture();});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
initSound(notify);
route({initial:true});
