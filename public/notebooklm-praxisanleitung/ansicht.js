import {icon} from './symbole.js';
import {fitShot} from './aufnahmen.js';

const viewer=document.querySelector('#viewer');
let activeImage, enlarged=false, ownFullscreen=false;
const pixels = n=>n+'px';
const attr = value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');

// One full source image, also in the zoom view. The marker is positioned
// relative to the image, never to the letterboxed area around it.
function contents(image) {
  const {file,width,height,box,alt,flagged}=image;
  const img=`<img src="./bilder/${file}" alt="${attr(alt)}" width="${width}" height="${height}" draggable="false">`;
  if(!box)return img+(flagged?'<span class="error-ring"></span>':'');
  const [x,y,w,h]=box;
  const pos=(x+w/2>width*.62?'leftpin':'rightpin')+(y<height*.13?' pin-low':'');
  const rect=`left:${100*x/width}%;top:${100*y/height}%;width:${100*w/width}%;height:${100*h/height}%`;
  return img+`<span class="target ${pos}" style="${rect}" aria-hidden="true"><span class="pin">${icon('zoom')}</span></span>`;
}
export function preview(image, action, kind='detail'){
  return `<button class="shot" data-do="${kind}" aria-label="${attr(action)}. Ausschnitt vergrößern" aria-haspopup="dialog">
    ${contents(image)}
  </button>`;
}
const part = selector=>viewer.querySelector(selector);
function layout() {
  if(!viewer.open)return;
  const surface=part('.lens-stage');
  const r=fitShot(activeImage,enlarged,surface.clientWidth,surface.clientHeight);
  Object.assign(part('.lens-cut').style,{width:pixels(r.w),height:pixels(r.h)});
  Object.assign(part('.lens-inner').style,{width:pixels(r.width),height:pixels(r.height),left:pixels(r.left),top:pixels(r.top)});
}
function setZoom(next) {
  enlarged=next;
  viewer.classList.toggle('is-detail',enlarged);
  const title=next?'Gesamtbild':'Ausschnitt';
  const main=part('.lens-stage');
  main.setAttribute('aria-label',next?'Gesamtbild anzeigen':'Markierten Ausschnitt vergrößern');
  part('.lens-switch').innerHTML=icon(next?'unzoom':'zoom')+title;
  part('.lens-switch').setAttribute('aria-pressed',String(next));
  layout();
}
export const toggleZoom=()=>setZoom(!enlarged);
export const viewerOpen=()=>viewer.open;
export const zoomVisible=()=>enlarged;
export function hideViewer(){if(viewer.open)viewer.close();}
export function showViewer({image, title, caption, context, previous, next, actions='', detail=false, fullscreen=false}) {
  activeImage=image;
  const first=!viewer.open;
  const old=viewer.querySelector(':focus')?.dataset.do;
  viewer.innerHTML=`<div class="lens-head">
    <div><span>${context}</span><h2 id="lens-title">${title}</h2></div>
    <div class="lens-actions">${actions}<button class="lens-close" data-do="close-viewer" aria-label="Vollbild schließen">${icon('close')}</button></div>
    </div>
    <button class="lens-stage" data-do="toggle-zoom" aria-describedby="lens-caption" autofocus>
      <span class="lens-cut"><span class="lens-inner">${contents(image)}</span></span>
    </button>
    <div class="lens-foot">
      <p id="lens-caption">${caption}</p>
      <div class="lens-navigation">${previous}<button class="lens-switch" data-do="toggle-zoom"></button>${next}</div>
    </div>`;
  if(first) {
    // The full-window dialog works in embedded browsers and on iPhones too.
    if(fullscreen && document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(()=>{
        ownFullscreen=true;
        if(!viewer.open)exitFullscreen();
      }).catch(()=>{});
    }
    viewer.showModal();
  }
  setZoom(false);
  if(detail) {
    // Flush the overview layout once so the animation starts on the whole screen.
    part('.lens-cut').getBoundingClientRect();
    setZoom(true);
  }
  if(!first){
    const focus=old && part(`[data-do="${old}"]:not(:disabled)`);
    (focus||part('.lens-stage')).focus({preventScroll:true});
  }
}
function exitFullscreen(){
  if(ownFullscreen && document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
  ownFullscreen=false;
}
viewer.addEventListener('close',()=>{
  if(viewer.open)return;
  exitFullscreen();
  viewer.replaceChildren();
  activeImage=null;
});
document.addEventListener('fullscreenchange',()=>{
  if(ownFullscreen && !document.fullscreenElement)hideViewer();
});
if(typeof ResizeObserver!=='undefined')new ResizeObserver(layout).observe(viewer);
window.addEventListener('resize',layout);
