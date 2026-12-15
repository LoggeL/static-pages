/* empty css                */import{E as e,v as t}from"./main-K6YUL-9f.js";var n=e=>{let t=Number(String(e).trim().replace(/\s/g,``).replace(`,`,`.`));return Number.isFinite(t)?t:NaN};function r(){let e=document.createElement(`dialog`);e.id=`calib-dialog`,e.setAttribute(`aria-labelledby`,`calib-title`),e.innerHTML=`
    <form method="dialog">
      <h2 id="calib-title">Maßstab kalibrieren</h2>
      <p>Gemessener Abstand der beiden Punkte: <b id="calib-measured"></b></p>
      <label for="calib-input">Tatsächliche Länge in Metern</label>
      <input id="calib-input" inputmode="decimal" autocomplete="off" value="2,00">
      <p class="note">Tipp: mehrere Referenzstrecken an verschiedenen Stellen erhöhen die Genauigkeit – der Faktor wird über alle gemittelt.</p>
      <menu>
        <button type="button" id="calib-cancel" class="btn">Abbrechen</button>
        <button value="ok" id="calib-ok" class="btn primary">Übernehmen</button>
      </menu>
    </form>`,t(`app`).append(e);let r=e.querySelector(`#calib-input`);return e.querySelector(`#calib-ok`).addEventListener(`click`,e=>{n(r.value)>0||(e.preventDefault(),r.classList.add(`invalid`),r.focus())}),e.querySelector(`#calib-cancel`).addEventListener(`click`,()=>e.close(`cancel`)),r.addEventListener(`input`,()=>r.classList.remove(`invalid`)),e}function i(i){let a=t(`calib-dialog`)??r(),o=a.querySelector(`#calib-input`);return new Promise(t=>{a.querySelector(`#calib-measured`).textContent=e(i),o.classList.remove(`invalid`),a.addEventListener(`close`,()=>{if(a.returnValue!==`ok`){t(null);return}let r=n(o.value),s=r/i;t(r>0&&(s>.5&&s<2||confirm(`Die eingegebene Länge (${e(r)}) weicht stark vom gemessenen Abstand (${e(i)}) ab. Trotzdem als Maßstab übernehmen?`))?r:null)},{once:!0}),a.returnValue=`cancel`,a.showModal(),o.select()})}export{i as openCalibration};