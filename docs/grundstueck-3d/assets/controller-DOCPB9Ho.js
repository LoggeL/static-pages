const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./plan2d-COafBZm-.js","./main-K6YUL-9f.js","./main-DC7UxY2A.css","./floor-art-CrHo6Z7X.js","./rolldown-runtime-DK3Fl9T5.js","./dims-1JGeQsBf.js","./dims-D72L6HWi.css","./spec-n6hPneYX.js","./dimensions-DY5pmGTO.js","./services-DFtFTi7_.js","./roof-art-CU3ga2OR.js","./plan2d-Bbc30pwN.css","./services-plan-dltP_Uzf.js"])))=>i.map(i=>d[i]);
import{n as e,t}from"./services-DFtFTi7_.js";import{t as n}from"./spec-n6hPneYX.js";import{n as r,t as i}from"./dimensions-DY5pmGTO.js";import{i as a,t as o}from"./site-D9TByNM0.js";import{T as s,h as c,p as l,r as u,w as d}from"./main-K6YUL-9f.js";var f=e=>`${s.format(e)} m`,p=e=>`${d.format(e)} m`,m=e=>`${d.format(e)} m²`,h=e=>`${s.format(e)} m²`,g=e=>String(e).replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]),_={west:`Grenzwand 215/3`,grenzwand:`Grenzwand 215/3`,boundary:`Grenzwand 215/3`,east:`Hof/Kanal`,hof:`Hof/Kanal`,courtyard:`Hof/Kanal`,south:`Dautengasse`,dautengasse:`Dautengasse`,street:`Dautengasse`,north:`Garten (Flst. 215)`,garten:`Garten (Flst. 215)`,garden:`Garten (Flst. 215)`};function v(e){let t=String(e?.id||``).toLowerCase();return _[t]?_[t]:String(e?.label||e?.id||``).replace(/\bWest\b/gi,`Grenzwand 215/3`).replace(/\bOst\b/gi,`Hof/Kanal`).replace(/\bSüd\b/gi,`Dautengasse`).replace(/\bNord\b/gi,`Garten`)}function y(e=n){let t=e.stairs?.slabOpening||e.stairs?.box,r=t?+((t.u1-t.u0)*(t.v1-t.v0)).toFixed(2):0,i=e.levels.og.rooms||[],a=i.find(e=>e.isOpening||e.id===`og_treppe`||/treppenloch/i.test(e.name)),o=e.levels.og.stairOpeningAreaM2??a?.areaM2??r,s=(e.levels.eg.rooms||[]).filter(e=>!e.isOpening&&!/treppenloch/i.test(e.name)),c=e.levels.eg.netAreaM2??+s.reduce((e,t)=>e+t.areaM2,0).toFixed(2),l=+i.filter(e=>e!==a&&!e.isOpening&&e.id!==`og_treppe`&&!/treppenloch/i.test(e.name)).reduce((e,t)=>e+t.areaM2,0).toFixed(2);return{egAreaM2:c,ogWithoutOpeningM2:e.levels.og.netAreaWithoutStairOpeningM2??(e.levels.og.stairOpeningAreaM2!=null&&e.levels.og.netAreaM2!=null?Math.min(e.levels.og.netAreaM2,l>0?l:e.levels.og.netAreaM2):l),stairOpeningM2:o}}function b(e,t){return e?e.accessSummary?e.accessSummary:e.splitLevel?`Split-Level-Eingang (Entwurfsannahme)`:e.shortLabel?e.shortLabel:t:t}var x=class{constructor(e,t){this.cfg=e,this.ground=t,this.spec=n,this.planMod=null,this.baugrenzeOverlay=c(e,t,l),this.recompute(e.sewer.corridor_m)}recompute(n){this.placement=o(this.cfg,this.ground,this.spec,n,l);let{length:r,width:i}=this.spec.footprint,a=this.cfg.boundaries.find(e=>e.name===`Flurstück 214`),s=this.placement.transform,c=a.points.map(([e,,t])=>{let[n,a]=s.toLocalXZ(e,t);return[n+r/2,a+i/2]});return this.parcelPlan=c,this.services=t(this.spec,c),this.serviceWorld=this.services.routes.map(t=>({...t,color:e[t.system].bright,dash:e[t.system].screenDash,points:t.points.map(([e,t,n])=>s.toWorld3(e-r/2,n,t-i/2,this.placement.terrain.okffEgY))})),this.serviceStationsWorld=this.services.stations.map(t=>({...t,color:e[t.system].bright,point:s.toWorld3(t.point[0]-r/2,t.point[2],t.point[1]-i/2,this.placement.terrain.okffEgY)})),this.placement}getFocusPoints(){return a(this.placement,this.spec)}getOverlayData(e=`full`){let t=r(this.spec,e),n=this.placement.transform,i=this.placement.terrain.okffEgY+.06,a=([e,t])=>{let[r,a]=n.toWorldXZ(e,t);return[r,i,a]},o=e=>e.map(a),s=this.placement.sewer.conflictPolyXZ,c=s?s.map(([e,t])=>[e,i+.02,t]):null,l=null;if(c&&this.placement.sewer.conflictActive){let e=0,t=0;for(let n of s)e+=n[0],t+=n[1];l={at:[e/s.length,i+.05,t/s.length],text:`DN250-Konflikt: Haus ${f(this.placement.sewer.overlapActive_m)} im Schutzstreifen (±${p(this.placement.sewer.corridorActive_m)})`}}let u=[...t.stairSteps,...t.splitStairSteps],d=t.exteriorSteps.map(o),m=e===`cutaway`?[a([0,-this.spec.footprint.width/2-.5]),a([0,this.spec.footprint.width/2+.5])]:null;return{mode:e,services:this.serviceWorld,serviceStations:this.serviceStationsWorld,showRoof:t.showRoof,footprint:o(t.footprintLocal),eaves:o(t.eaveCornersLocal),ridge:t.ridgeLocal.map(a),walls:(t.walls||[]).map(e=>({ext:e.ext,poly:o(e.poly)})),openings:(t.openings||[]).map(e=>({kind:e.kind,a:a(e.a),b:a(e.b)})),stairSteps:u.map(o),exteriorParts:d,stairOpening:t.stairOpening?o(t.stairOpening):null,rooms:(t.rooms||[]).map(e=>({name:e.name,areaM2:e.areaM2,at:a(e.at)})),entrance:t.entranceArrow?{from:a(t.entranceArrow.from),to:a(t.entranceArrow.to),label:`Eingang (Dautengasse)`}:null,dims:t.outerDims?{length:t.outerDims.length,width:t.outerDims.width,lengthAt:a(t.outerDims.lengthAt),widthAt:a(t.outerDims.widthAt)}:null,conflictPoly:c,conflictLabel:l,cutLine:m}}renderPanelHtml(){let e=this.placement,t=e.clearances,n=e.roofHull,r=e.sewer,i=e.baugrenze,a=e.heightsSummary,o=this.spec.bplanCheck,c=y(this.spec),l=e.terrain.doors,u=(e,t)=>`<span class="h-badge ${e}">${g(t)}</span>`,_=(e,t)=>`<div class="h-row"><span>${g(e)}</span><b>${t}</b></div>`,v=(e,t)=>`<li><span>${g(e)}</span>${t}</li>`,x=(e,t,n)=>`<details class="h-sec" data-key="${e}"><summary>${g(t)}</summary>${n}</details>`,S=r.conflictActive?u(`bad`,`Haus ragt ${f(r.overlapActive_m)} in den Schutzstreifen (±${p(r.corridorActive_m)})`):u(`ok`,`Haus außerhalb des Schutzstreifens (±${p(r.corridorActive_m)})`),C=`(Lage ±${p(i.uncertainty_m)})`,w=i.exceeded?u(`bad`,`${f(-i.clearance_m)} über die Linie hinaus ${C}`):u(i.withinUncertainty?`warn`:`ok`,`${f(i.clearance_m)} vor der Linie ${C}`),T=n.boundary215_3_m>=-.005?`${f(n.boundary215_3_m)} (bündig 0,00 m)`:`Übertritt ${f(-n.boundary215_3_m)}`,E=n.street_m>=-.005?`${f(n.street_m)} (kein Überbau)`:`Übertritt ${f(-n.street_m)}`,D=b(this.spec.entrance?.main,`Split-Level-Eingang`),O=b(this.spec.entrance?.side,`Podest + Außentreppe`),k=b(this.spec.entrance?.garden,`Gartenstufe`),A=e=>e.map(e=>_(e.name,h(e.areaM2))).join(``),j=e=>{let t=this.services.routes.filter(t=>t.system===e);return`${t.length} Trassen · ${t.filter(e=>e.mark===`outlet`).length} Abgänge`};return`
      <div class="h-meta">
        <span><b>${f(this.spec.footprint.length)} × ${f(this.spec.footprint.width)}</b> · BGF ${m(this.spec.footprint.areaM2)}/Gesch.</span>
        <span class="h-sub">EG Innenfläche ${h(c.egAreaM2)} · OG Innenfläche ohne Treppenloch ${h(c.ogWithoutOpeningM2)} (+ ${h(c.stairOpeningM2)} Treppenöffnung; keine WoFlV)</span>
      </div>
      <ul class="h-checks">
        ${v(`DN250-Kanal`,S)}
        ${v(`Blaue Baugrenze`,w)}
        ${v(`2 Stellplätze/WE`,u(`bad`,`Nicht konfliktfrei nachgewiesen`))}
      </ul>

      ${x(`lage`,`Lage und Abstände auf Flurstück 214`,`
        ${_(`DN250-Kanal (Wand ↔ Achse)`,f(r.axisDist_m))}
        ${_(`Hofaußentreppe bis Kanalachse`,f(r.stairAxisDist_m))}
        <p class="h-note">Überdeckung je Annahme: ±2,0 m → <b>${f(r.overlap20_m)}</b> · ±2,5 m → <b>${f(r.overlap25_m)}</b> · ±3,0 m → <b>${f(r.overlap30_m)}</b> (Dachkante Hof/Kanal zur Achse: ${f(r.roofAxisDist_m)}).</p>
        ${_(`Grenzwand 215/3 (I.3)`,`Wand ${f(t.boundary215_3_m)} · Dach ${T}`)}
        ${_(`Dautengasse (Straßenrand)`,`Wand ${f(t.street_m)} · Dach ${E}`)}
        ${_(`Grenze Hof/Kanal (zu 213)`,`Wand ${f(t.hof213_m)} · Dach ${f(n.hof213_m)}`)}
        ${_(`Gartenseite (zu Flst. 215)`,`Wand ${f(t.garden215_m)}`)}
        ${_(`Bestand Haus Nr. 4 / Nr. 6 / Nr. 3`,`${f(t.haus4_m)} / ${f(t.haus6_m)} / ${f(t.haus3_m)}`)}
        <p class="h-note">${g(e.parking.summary)}</p>`)}

      ${x(`hoehen`,`Gebäudehöhen und Gelände`,`
        <p class="h-sub">Alle Höhen sind Entwurfsannahmen · DEM q=${e.terrain.qMin}</p>
        ${_(`Gelände am Baukörper`,`${f(e.terrain.minY)} bis ${f(e.terrain.maxY)} (Δ ${f(e.terrain.spanY)})`)}
        ${_(`OKFF EG (Bezug ±0,00 m)`,`${f(a.okffEg.worldY)} · ${s.format(a.okffEg.nhn)} m NHN`)}
        ${_(`Wand-Traufpunkt (OK OG-Decke)`,`${f(a.eaveWall.local)} · ${s.format(a.eaveWall.nhn)} m NHN`)}
        ${_(`Dachkante Grenzwand 215/3 (Attika)`,`${f(a.roofEdgeBoundary.local)} · ${s.format(a.roofEdgeBoundary.nhn)} m NHN`)}
        ${_(`Traufkante UK / OK Hof/Kanal (0,45 m)`,`${f(a.roofEdgeHofUnder.local)} / ${f(a.roofEdgeHofTop.local)}`)}
        ${_(`First der Dachflächen`,`${f(a.ridge.local)} ab OKFF EG`)}
        ${_(`Oberkante Firstziegel`,`${f(this.spec.heights.ridgeCapTopY)} · ca. ${f(e.terrain.okffEgNhn+this.spec.heights.ridgeCapTopY)} NHN`)}
        <p class="h-note">First über Geländetiefpunkt: ${f(a.ridge.aboveMinGround)} · Hangsockel ${f(e.terrain.plinthDepth)} tief. Höhenunterschiede zum Gelände an den Türen: Dautengasse ${l.main?f(l.main.drop_m):`–`} (${g(D)}), Hof/Kanal ${l.side?f(l.side.drop_m):`–`} (${g(O)}), Garten ${l.garden?f(l.garden.drop_m):`–`} (${g(k)}).</p>`)}

      ${x(`raeume`,`Räume und Haustechnik`,`
        <p class="h-sub">Erdgeschoss (${h(c.egAreaM2)})</p>
        ${A(this.spec.levels.eg.rooms)}
        <p class="h-sub">Obergeschoss (${h(c.ogWithoutOpeningM2)})</p>
        ${A(this.spec.levels.og.rooms)}
        <p class="h-sub">Leitungsentwurf; Übergabepunkte enden an der Straßengrenze Flst. 214.</p>
        ${_(`Trinkwasser`,j(`water`))}
        ${_(`Strom`,j(`power`))}`)}

      ${x(`bplan`,`B-Plan „Ortskern“ und Annahmen`,`
        <p class="h-note"><b>Flurstück 214:</b> ${g(e.parcel.areaInfo.label)}.</p>
        <p class="h-note"><b>Flurstück 215 (${m(e.parcel215.area_m2)}):</b> ${g(e.parcel215.status)}</p>
        <p class="h-note"><b>Gestaltung laut Satzung</b> · Beide Dachseiten gleich geneigt, mindestens 30°. Zulässig sind rote bis rotbraune unglasierte Tonziegel oder Betondachsteine. Der Entwurf hat ein Satteldach mit ${d.format(o.roofPitchDeg)}° und Tonziegeln. Für die Fassaden gelten Hochformat-Öffnungen (min. H/B ${s.format(o.actualMinRatioHB)} ≥ 1,25), max. Öffnungsanteil ${d.format(o.maxOpeningSharePct)} % (&lt; 50 %), min. Pfeiler ${f(o.actualMinPierM)} (≥ 0,24 m), farblich abgesetzte Fenstergesimse, 2 Stellplätze/WE, Grenzbauten nach I.3.</p>
        <p class="h-note"><b>Entwurfsannahme Fassade:</b> Heller, matter Putz. Die Satzung erlaubt Putz und nennt hierfür keinen bestimmten Farbton.</p>
        <p class="h-note"><a href="${g(e.bplanUrl)}" target="_blank" rel="noopener noreferrer">Original-B-Plan</a></p>`)}

      ${x(`dateien`,`Planheft und 3D-Dateien`,`
        <p class="h-note"><a href="./Hausentwurf-Wattenheim.pdf" target="_blank" rel="noopener">Planheft (PDF)</a></p>
        <p class="h-note"><a href="./blender/haus.glb" download="Wohnhaus-214.glb">3D-Modell (GLB)</a></p>
        <p class="h-note"><a href="./blender/Wohnhaus-214.blend" download="Wohnhaus-214.blend">Blender-Datei (.blend)</a></p>`)}

      <p class="h-disc">${g(e.disclaimer)}</p>
    `}async renderPlanDialog(e,t,n={}){this.planMod||=(t.canvas.innerHTML=`<p class="plan-loading">Grundriss- und Schnittzeichnung wird geladen …</p>`,await u(()=>import(`./plan2d-COafBZm-.js`),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11]),import.meta.url));let r=this.placement,a={okffWorldY:r.terrain.okffEgY,nhnOffset:r.terrain.nhnOffset,minY:r.terrain.minY,maxY:r.terrain.maxY,meanY:r.terrain.avgY,plinthDepth:r.terrain.plinthDepth,plinthBottomLocalY:r.terrain.plinthBottomLocalY,doors:r.terrain.doors,corners:r.terrain.corners,sectionCross:r.terrain.sectionCross,sectionLong:r.terrain.sectionLong,baugrenze:r.baugrenze,sewer:r.sewer,heightsSummary:r.heightsSummary},o=i(this.spec,{okffWorldY:r.terrain.okffEgY,nhnOffset:r.terrain.nhnOffset,terrainMinY:r.terrain.minY,terrainMeanY:r.terrain.avgY}),c=``;if(e===`eg`||e===`og`||e===`dach`)c=this.planMod.renderFloorPlanSvg(this.spec,e,{terrainInfo:a,placement:r,dimensions:o});else{let t=e===`section-long`||e===`long`?`long`:`cross`;c=this.planMod.renderSectionSvg(this.spec,a,{axis:t,placement:r,dimensions:o})}if((e===`eg`||e===`og`)&&(n.water||n.power||n.sketch)){let[{servicePlanMarkup:t},{referenceMarkup:r}]=await Promise.all([u(()=>import(`./services-plan-dltP_Uzf.js`),__vite__mapDeps([12,9]),import.meta.url),u(()=>import(`./sketch-overlay-Dkhm_pSe.js`),[],import.meta.url)]),i=(n.sketch?r(e,this.spec.footprint):``)+t(this.services,e,n);c=c.replace(`</svg>`,i+`</svg>`)}typeof c==`string`?t.canvas.innerHTML=c:c instanceof Node&&(t.canvas.innerHTML=``,t.canvas.appendChild(c));let l=y(this.spec),p=r.heightsSummary,m=this.spec.bplanCheck,_=this.spec.provenance,b=m.facades.map(e=>`<tr>
      <td>${g(v(e))}</td>
      <td>${e.openingCount}</td>
      <td>${d.format(e.openingSharePct)} %</td>
      <td>${e.minRatioHB==null?`–`:s.format(e.minRatioHB)}</td>
      <td>${e.minPierM==null?`–`:f(e.minPierM)}</td>
    </tr>`).join(``);t.meta.innerHTML=`
      <div class="plan-grid">
        <section>
          <h3>Maße und Flächen</h3>
          <ul>
            <li><b>Außenmaße:</b> ${f(o.outer.lengthM)} <span class="tag v">Vorgabe</span> × ${f(o.outer.widthM)} <span class="tag e">Entwurfstiefe</span> · BGF ${h(o.outer.bgfPerFloorM2)}/Gesch.</li>
            <li><b>Innenflächen (Entwurf, keine Wohnfläche nach WoFlV):</b> EG ${h(l.egAreaM2)} · OG ohne Treppenloch ${h(l.ogWithoutOpeningM2)} (Treppenöffnung separat ${h(l.stairOpeningM2)})</li>
            <li><b>Treppe EG ↔ OG:</b> Halbgewendelte U-Treppe nach DIN 18065 (${o.stairs.risers} Stg., Treppenloch ${h(l.stairOpeningM2)}); abweichende Skizzenmotive sind im Skizzenoverlay sichtbar und in den Annahmen dokumentiert.</li>
            <li><b>Höhen ab OKFF EG <span class="tag e">Entwurfsannahme</span>:</b> Wand-Traufe ${f(p.eaveWall.local)} · Dachkante Grenzwand 215/3 (bündig/Attika) ${f(p.roofEdgeBoundary.local)} · Traufkante Hof/Kanal UK/OK ${f(p.roofEdgeHofUnder.local)} / ${f(p.roofEdgeHofTop.local)} · First der Dachflächen ${f(p.ridge.local)} (${s.format(p.ridge.nhn)} m NHN), Oberkante Firstziegel ${f(this.spec.heights.ridgeCapTopY)}</li>
            <li><b>Orientierung (LVermGeo ALKIS, EPSG:25832):</b> Modellachse +Z = Dautengasse (~NO 58°), −Z = Garten/Flst. 215, +X = Hof/Kanal, −X = Grenzwand 215/3.</li>
          </ul>
        </section>
        <section>
          <h3>Fassadenbilanz (B-Plan Wattenheim „Ortskern“)</h3>
          <table class="plan-tbl">
            <thead><tr><th>Fassade</th><th>Öffn.</th><th>Anteil (&lt;50%)</th><th>min H/B (≥1,25)</th><th>min Pfeiler (≥0,24m)</th></tr></thead>
            <tbody>${b}</tbody>
          </table>
          <p class="plan-small"><b>Örtliche Bauvorschriften</b> · Beidseits gleiche Neigung ab 30°. Der Entwurf verwendet ein Satteldach mit ${d.format(m.roofPitchDeg)}° und folgender Deckung. ${g(m.roofCovering)}, Hochformat H/B ≥ 1,25, Öffnungen &lt; 50 %, Pfeiler ≥ 0,24 m, abgesetzte Fenstergesimse.</p>
          <p class="plan-small"><b>Entwurfsannahme Fassade:</b> Heller, matter Putz. Die Satzung erlaubt Putz und nennt hierfür keinen bestimmten Farbton.</p>
        </section>
      </div>
      <div class="plan-legend">
        <h4>Quellen-Legende &amp; Annahmen</h4>
        <div class="legend-cols">
          <div><span class="tag v">Vorgabe</span><ul>${_.vorgabe.map(e=>`<li>${g(e)}</li>`).join(``)}</ul></div>
          <div><span class="tag f">Foto-Näherung</span><ul>${_.foto.map(e=>`<li>${g(e)}</li>`).join(``)}</ul></div>
          <div><span class="tag i">Interpretation</span><ul>${_.interpretation.map(e=>`<li>${g(e)}</li>`).join(``)}</ul></div>
          <div><span class="tag e">Entwurfsannahme</span><ul>${_.entwurf.map(e=>`<li>${g(e)}</li>`).join(``)}</ul></div>
        </div>
        <p class="h-disc">${g(r.disclaimer)} · <a href="${g(r.bplanUrl)}" target="_blank" rel="noopener noreferrer">Original-B-Plan Wattenheim „Ortskern“</a></p>
      </div>
    `}};export{x as HouseController,y as computeFloorAreas};