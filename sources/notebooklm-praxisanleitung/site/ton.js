import {icon} from './symbole.js';
import {speech} from './material.js';
import {sampleText, amplitude, sampleSeconds} from './hoerprobe.js';

const narration = new Audio();
const sample = new Audio();
narration.preload = sample.preload = 'none';
const strip = document.querySelector('#speech');
const button = document.querySelector('#voice');
const pad = n => String(n).padStart(2,'0');
const time = v => Math.floor(v/60) + ':' + pad(Math.floor(v%60));
let active = false;
let current = 0, voiceKey = '00';
let message;
let pausedForSample = false;

export function player(home = false) {
  return `<div class="player ${home?'floating':''}">
    <button class="sample-play" data-do="play" aria-label="Hörprobe abspielen">${icon('play')}</button>
    <div class="soundbody">
      <div class="soundtitle"><strong>Hörprobe</strong><span>Frühdienst</span><time class="elapsed">${time(sampleSeconds)}</time></div>
      <div class="track">
        <svg preserveAspectRatio="none" viewBox="0 0 ${amplitude.length*4} 32" aria-hidden="true">${amplitude.map((peak,i)=>`<rect x="${i*4}" y="${16-peak/2}" width="2.35" height="${peak}" rx="1.15"/>`).join('')}</svg>
        <input aria-label="In der Hörprobe springen" name="position" type="range" min="0" step="0.05" max="${sampleSeconds}" value="0">
      </div>
    </div>
  </div>`;
}

export const transcript = () => `<details class="transcript"><summary>Hörprobe mitlesen</summary>${sampleText.map(t=>`<p>${t}</p>`).join('')}</details>`;

function updateSample() {
  const box = document.querySelector('.player');
  if(!box) return;
  const timer = box.querySelector('.elapsed');
  const range = box.querySelector('input');
  const duration = sample.duration || sampleSeconds;
  const pos = sample.currentTime;
  const play = box.querySelector('.sample-play');
  const playing = !sample.paused;
  if (play.dataset.state !== String(playing)) {
    play.innerHTML = icon(playing?'pause':'play');
    play.dataset.state = String(playing);
    play.setAttribute('aria-label',playing?'Hörprobe pausieren':'Hörprobe abspielen');
  }
  timer.textContent = time(pos >= 0.05 && !sample.ended ? pos : Math.round(duration));
  range.max = duration;
  range.value = pos;
  range.setAttribute('aria-valuetext',time(pos)+' von '+time(duration));
  const bars = box.querySelectorAll('rect');
  bars.forEach((bar,i) => bar.classList.toggle('heard',!sample.ended && pos/duration>i/bars.length));
}

function updateNarration() {
  if(!active) return;
  const control = strip.querySelector('[data-do="speech-play"]');
  const paused = narration.paused;
  control.innerHTML = icon(paused?'play':'pause');
  control.setAttribute('aria-label', paused?'Erzählstimme abspielen':'Erzählstimme pausieren');
  strip.querySelector('progress').value = narration.currentTime/(narration.duration||1);
  strip.querySelector('time').textContent = time(narration.currentTime);
}
async function start(audio) {
  try { await audio.play(); }
  catch(e) {
    if(e.name!=='AbortError') message('Wiedergabe pausiert. Tippe auf das Play-Symbol oder nutze den Lesetext.');
  }
}
function speak() {
  if(!active) return;
  sample.pause();
  const key=voiceKey;
  strip.innerHTML=`<div class="wrap narrator">
    <button data-do="speech-play" aria-label="Erzählstimme abspielen">${icon('play')}</button>
    <button data-do="replay" aria-label="Diesen Schritt erneut vorlesen" title="Noch einmal hören">${icon('replay')}</button>
    <span>${key==='recherche'?'Recherche':current ? 'Schritt '+current : 'Einstieg'}</span>
    <progress max="1" value="0" aria-label="Fortschritt der Erzählstimme"></progress><time>0:00</time>
    <button class="read" data-do="script" aria-expanded="false">Mitlesen ${icon('down')}</button>
  </div><p class="wrap" hidden>${speech[key]}</p>`;
  narration.src = './audio/'+key+'.mp3';
  start(narration);
}
export function audioAction(action) {
  if (action==='voice') {
    active=!active;
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('.voice-label').textContent=active?'Stimme an':'Stimme aus';
    button.querySelector('[data-icon]').innerHTML=icon(active?'voice':'mute');
    strip.hidden=!active;
    if(active) speak();
    else {narration.pause(); strip.innerHTML='';}
  }
  if(action==='play') {
    if(!sample.paused) { sample.pause(); return; }
    pausedForSample = !narration.paused;
    narration.pause();
    if(!sample.src) sample.src='./audio/hoerprobe.mp3';
    start(sample);
  }
  if(action==='speech-play'||action==='replay') {
    if(action==='replay') narration.currentTime=0;
    if(action==='replay'||narration.paused){sample.pause(); start(narration);}
    else narration.pause();
  }
  if(action==='script'){
    const body=strip.querySelector('p');
    body.hidden=!body.hidden;
    strip.querySelector('.read').setAttribute('aria-expanded',String(!body.hidden));
  }
}
export function setStep(index, key=pad(index)) {
  sample.pause();
  if(sample.src) sample.currentTime=0;
  if(key!==voiceKey) {
    voiceKey=key;
    narration.pause();
    current=index;
    speak();
  }
  updateSample();
}
export function initSound(notify) {
  message=notify;
  document.addEventListener('input',e=>{
    if(!e.target.matches('.player input'))return;
    if(!sample.src) {sample.src='./audio/hoerprobe.mp3';sample.preload='metadata';}
    sample.currentTime=Number(e.target.value);
    updateSample();
  });
  for (const event of ['timeupdate','loadedmetadata','pause','play','ended']) {
    narration.addEventListener(event,updateNarration);
    sample.addEventListener(event,updateSample);
  }
  sample.addEventListener('ended',()=>{
    if(pausedForSample && active && !narration.ended) message('Über die Leiste oben kannst du die Erzählstimme fortsetzen.');
    pausedForSample=false;
  });
}
