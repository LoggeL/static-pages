// Füllt die Seite aus daten.js und verbindet die Bedienung mit der 3D-Ansicht.
{
  const D = window.DATEN, A = D && D.aufbau, R = D && D.regeln;
  const $ = id => document.getElementById(id);
  const z = (v, n = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: n });
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const melde = t => { $('meldung').hidden = false; $('meldung').innerHTML = `<p>${t}</p>`; };

  $('meldung').hidden = true;
  if (!D) {
    melde('Die Datei daten.js fehlt. Sie muss im selben Ordner wie index.html liegen und entsteht mit <code>python3 bauen.py</code>.');
  } else {
    // Die Schiene besteht aus Segmenten für je drei Fächer
    const segmente = n => Math.ceil(n / A.faecher_je_segment), breite = n => segmente(n) * A.faecher_je_segment * A.raster + A.rand;
    const gesamt = D.teile.reduce((s, t) => s + t.gramm * t.anzahl, 0), stueck = D.teile.reduce((s, t) => s + t.anzahl, 0);
    // Passregel aus model/rack.py. dicke zählt samt Gummifüßen. Mit Adapter, sonst direkt zwischen den Führungen mit dem dicksten Filz, der noch genug Spiel lässt.
    function passregel(dicke) {
      const wand = (R.licht - 2 * R.pass - dicke - 2 * (R.filz + R.spiel)) / 2;
      if (wand >= R.rand) return { art: 'adapter', wand, filz: R.filz, rest: 2 * R.spiel };
      const filz = R.filz_direkt.find(f => R.zwischen - dicke - 2 * f >= R.rest_min - 1e-6);
      if (filz) return { art: 'direkt', filz, rest: R.zwischen - dicke - 2 * filz };
      const braucht = dicke + 2 * Math.min(...R.filz_direkt) + R.rest_min;
      return { art: 'nicht', knapp: R.zwischen - dicke - 2 * Math.min(...R.filz_direkt), braucht, raster: Math.ceil(A.raster + braucht - R.zwischen) };
    }
    window.passregel = passregel;
    const geschaetzt = g => g.guete === 's';

    $('eckdaten').innerHTML = [['Geräte', D.geraete.length], ['Fächer', A.faecher], ['breit, heute etwa ' + z(A.breite_heute), z(breite(A.faecher)) + ' mm'], ['PETG', z(gesamt) + ' g']]
      .map(([t, w]) => `<div><dt>${h(t)}</dt><dd class="zahl">${h(w)}</dd></div>`).join('');

    // Geräteliste
    $('liste').innerHTML = [...D.geraete].sort((a, b) => a.fach - b.fach).map(g => `<li data-id="${h(g.id)}"><span class="nr">${g.fach}</span>
      <button class="wer" data-tun="waehlen">${h(g.name)}${g.rolle ? `<small>${h(g.rolle)}</small>` : ''}</button>
      <button class="tat raus" data-tun="ziehen" aria-pressed="false" aria-label="${h(g.name)} herausziehen">Raus</button>
      ${g.dock ? `<button class="tat dock" data-tun="andocken" aria-pressed="false" aria-label="Dock-Kabel an ${h(g.name)}">Dock</button>` : '<span class="ohne">kein USB-C</span>'}</li>`).join('');

    const lage = g => {
      const oben = g.tablet ? 'Oberkante' : g.akku ? 'Scharnier und Akku' : 'Scharnier';
      return `${oben} ${g.scharnier}, ${g.tablet ? 'Display' : 'Deckel'} zeigt nach ${Rack.deckelseite(g)}`;
    };
    // Ein Satz dazu, was mit den Kabeln passiert
    const steckregel = g => !g.dock ? 'Kein USB-C, das Dock-Kabel passt hier nicht. Der Ladestecker steckt von oben, also vor dem Herausziehen immer zuerst abstecken.'
      : g.usbc === 2 ? 'Zwei USB-C-Ports: Das Ladekabel bleibt stecken, das Dock-Kabel kommt in den zweiten Port.'
      : 'Nur ein USB-C-Port: Das Ladekabel kommt ab und parkt in seiner Öse, solange lädt das Dock mit.';
    function karte(s) {
      const g = s.gewaehlt && rack.geraet(s.gewaehlt);
      if (!g) { $('karte').innerHTML = '<h3>Warum Portseiten hier kein Problem sind</h3><p>Die Seite mit den Ports zeigt immer nach vorn. Sitzen sie auf der anderen Seite, steht das Gerät einfach umgedreht im selben Träger.</p>'; return; }
      const L = g.lade, gen = rack.varianteVon(g.id) || (g.varianten && g.varianten[0].id);
      const wahl = g.varianten ? `<div class="wahl" role="group" aria-label="Generation"><span>Generation</span>${g.varianten.map(v => `<button data-v="${h(v.id)}" aria-pressed="${v.id === gen}">${h(v.name)}</button>`).join('')}</div>` : '';
      $('karte').innerHTML = `<h3>${h(g.name)}</h3>${wahl}<p class="regel">${h(steckregel(g))}</p><dl class="werte">` + [
        ['Maße', `${z(g.lang, 1)} × ${z(g.kurz, 1)} × ${z(g.dicke, 1)} mm, ${z(g.gewicht_g / 1000, 2)} kg${geschaetzt(g) ? ', geschätzt' : ''}`],
        ['Vorn', g.vorn], ['Im Fach', lage(g)],
        ['Adapter', `${g.adapter === 'duo' ? 'Duo-Adapter für zwei Geräte' : g.adapter ? 'Eigener Adapter, vorn und hinten' : 'Keiner'}, ${z(g.filz, 1)} mm Filz${g.adapter ? '' : ' direkt am Träger'}`],
        ['Spiel', `${z(g.rest, 1)} mm insgesamt${g.zuschlag ? `, ${z(g.zuschlag, 1)} mm für Gummifüße schon abgezogen` : ''}`],
        ['Laden', `${L.art}. ${L.kante ? `Buchse an der ${L.ort}, etwa ${z(L.ab_vorn)} mm von vorn` : `Port etwa ${z(L.abstand)} mm über der Auflage`} (geschätzt, ±${z(L.tol)} mm)`],
        g.tipp && ['Tipp', g.tipp], ['Luft', g.luft]].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${h(v)}</dd>`).join('') + `</dl><p class="messen"><b>Vor dem Druck messen:</b> ${h(g.messen)}</p>`;
    }
    function auffrischen(s) {
      for (const li of $('liste').children) {
        const id = li.dataset.id, raus = s.geraete[id].raus, k = li.querySelector('.raus');
        li.classList.toggle('an', s.gewaehlt === id);
        k.setAttribute('aria-pressed', raus); k.textContent = raus ? 'Rein' : 'Raus';
        k.setAttribute('aria-label', `${D.geraete.find(g => g.id === id).name} ${raus ? 'zurückstellen' : 'herausziehen'}`);
        li.querySelector('.dock')?.setAttribute('aria-pressed', s.dock === id);
      }
      karte(s);
    }

    // 3D
    let rack = null;
    if (!window.THREE || !THREE.OrbitControls) melde('Die 3D-Bibliothek fehlt. Der Ordner <code>lib</code> muss neben index.html liegen. Alles Weitere auf der Seite funktioniert trotzdem.');
    else if (!window.MODELL) melde('Die Datei modell.js fehlt. Sie entsteht mit <code>python3 bauen.py</code>.');
    else {
      try { rack = Rack.start($('szene'), D, MODELL, () => rack && auffrischen(rack.stand())); }
      catch (e) { console.error(e); melde('Die 3D-Ansicht startet nicht. Meist ist WebGL im Browser abgeschaltet. Alles Weitere auf der Seite funktioniert trotzdem.'); }
    }
    window.rack = rack;
    if (rack) {
      auffrischen(rack.stand());
      $('liste').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) rack[b.dataset.tun](b.closest('li').dataset.id); });
      $('karte').addEventListener('click', ev => {
        const v = ev.target.closest('button[data-v]'); if (!v) return;
        const id = rack.stand().gewaehlt; rack.variante(id, rack.geraet(id).varianten.find(x => x.id === v.dataset.v));
        $('karte').querySelector(`[data-v="${v.dataset.v}"]`)?.focus();
      });
      $('schalter').innerHTML = [['geraete', 'Geräte', 1], ['kabel', 'Kabel', 1], ['wangen', 'Adapter', 1], ['explosion', 'Explosion', 0]].map(([n, t, an]) => `<button data-s="${n}" aria-pressed="${!!an}">${t}</button>`).join('');
      $('schalter').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const an = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', an); rack.sicht(b.dataset.s, an); });
      $('kamera').innerHTML = [['schraeg', 'Schräg'], ['vorn', 'Vorn'], ['oben', 'Oben'], ['hinten', 'Hinten']].map(([n, t]) => `<button data-b="${n}">${t}</button>`).join('') + '<button class="rund" data-z="0.8" aria-label="Näher">+</button><button class="rund" data-z="1.25" aria-label="Weiter weg">−</button>';
      $('kamera').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.b) rack.blick(b.dataset.b); else rack.zoom(+b.dataset.z); });
    } else { $('liste').hidden = $('anleitung').hidden = true; }

    // Render
    $('bilder').hidden = !D.render.length;
    $('bilderliste').innerHTML = D.render.map(r => `<figure id="bild-${h(r.id)}"><a class="rahmen" href="${h(r.datei)}"><img src="${h(r.datei)}" alt="${h(r.titel)}"></a><figcaption>${h(r.titel)}</figcaption></figure>`).join('');
    for (const b of document.querySelectorAll('.bilder img')) {
      const weg = () => { b.closest('figure').remove(); $('bilder').hidden = !$('bilderliste').children.length; };
      if (b.complete && !b.naturalWidth) weg(); else b.addEventListener('error', weg);
    }

    // Rechner
    const felder = { dicke: 17, laenge: 312, gewicht: 1.4, faecher: A.faecher };
    for (const [k, v] of Object.entries(felder)) { if (!$(k).value) $(k).value = v; $(k).addEventListener('input', rechnen); }
    $('fuesse').addEventListener('change', rechnen);
    function rechnen() {
      const w = {}; let falsch = null;
      for (const k of Object.keys(felder)) { w[k] = $(k).valueAsNumber; if (!$(k).checkValidity() || !(w[k] > 0)) falsch = falsch || k; }
      if (falsch) { $('urteil').textContent = 'Eingabe prüfen'; $('begruendung').textContent = `${$(falsch).closest('label').firstChild.textContent}: Werte von ${z($(falsch).min, 1)} bis ${z($(falsch).max, 1)} sind möglich.`; return; }
      const zuschlag = $('fuesse').checked ? 0 : R.fuss, dicke = w.dicke + zuschlag, p = passregel(dicke);
      // Kippgrenze: Schwerpunkt in der Gerätemitte über der hinteren Auflagekante
      const laengeMax = 2 * (R.auflage_ende - R.geraet_y), zuLang = w.laenge >= laengeMax, gruende = [];
      if (zuschlag) gruende.push(`Gerechnet mit ${z(dicke, 1)} mm, davon ${z(zuschlag, 1)} mm für Gummifüße.`);
      if (p.art === 'nicht' && p.knapp >= 0) gruende.push(`Selbst mit ${z(Math.min(...R.filz_direkt), 1)} mm Filz bleiben nur ${z(p.knapp, 1)} mm Spiel, weniger als beim Latitude E6510 mit ${z(R.rest_min, 1)} mm. Es könnte klemmen.`);
      else if (p.art === 'nicht') gruende.push(`Mit dünnem Filz und Spiel braucht es ${z(p.braucht, 1)} mm, zwischen den Führungen sind ${z(R.zwischen, 1)} mm. Dafür müsste der Träger neu gerechnet werden, mit mindestens ${z(p.raster)} mm Raster.`);
      if (!zuLang && p.art === 'direkt') gruende.push(`Für einen Adapter ist es zu dick. Es steht direkt zwischen den Führungen, mit ${z(p.filz, 1)} mm Filz je Seite und ${z(p.rest, 1)} mm Spiel insgesamt.`);
      if (!zuLang && p.art === 'adapter') gruende.push(`Dazu kommen je Seite ${z(R.filz, 1)} mm Filz und ${z(R.spiel, 2)} mm Spiel. Der Adapter wird zweimal gedruckt, vorn und hinten.`);
      if (zuLang) gruende.push(`Ab ${z(laengeMax)} mm Länge liegt der Schwerpunkt hinter der hinteren Auflage, das Gerät kippt nach hinten.`);
      else if (p.art !== 'nicht') {
        const mehr = [w.laenge > R.lang_geprueft && `länger als ${z(R.lang_geprueft, 1)} mm`, w.gewicht > R.kg_geprueft && `schwerer als ${z(R.kg_geprueft, 2)} kg`].filter(Boolean);
        if (mehr.length) gruende.push(`Achtung: ${mehr.join(' und ')}, dafür ist das Kippen nicht durchgerechnet.`);
      }
      $('urteil').textContent = !zuLang && p.art === 'nicht' && p.knapp >= 0 ? 'Zu knapp' : zuLang || p.art === 'nicht' ? 'Passt nicht' : p.art === 'direkt' ? 'Passt ohne Adapter' : `Passt, Adapter mit ${z(p.wand, 1)} mm Wand`;
      $('begruendung').textContent = gruende.join(' ');
      zeichnen(dicke, p);
      const neu = breite(w.faecher), max = Math.max(neu, A.breite_heute, breite(A.faecher)), frei = segmente(w.faecher) * A.faecher_je_segment - w.faecher;
      $('balken').innerHTML = [['Heute', A.breite_heute, 'etwa ', 'alt'], [`${z(w.faecher)} ${w.faecher === 1 ? 'Fach' : 'Fächer'}`, neu, '', '']]
        .map(([n, v, vor, k]) => `<div class="${k}"><span>${n}</span><b style="width:${Math.max(24, v / max * 100)}%">${vor}${z(v)} mm</b></div>`).join('') +
        `<p>Dafür brauchst du ${z(w.faecher)} Träger und ${segmente(w.faecher) * 2} Schienensegmente zu ${z(A.faecher_je_segment * A.raster)} mm.${frei ? ` Auf der Schiene ${frei === 1 ? 'bleibt ein Platz' : `bleiben ${frei} Plätze`} frei.` : ''}</p>`;
    }
    function zeichnen(dicke, p) {
      const s = $('schnitt'), b = s.clientWidth || 600, wand = (A.raster - R.licht) / 2, m = Math.min((b - 24) / (Math.max(R.licht, dicke) + 2 * wand + 22), 9.5);
      const mitte = b / 2, X = v => mitte + v * m, r = (x0, x1, y0, y1, f, e = '') => `<rect x="${X(x0)}" y="${y0}" width="${Math.max(0, (x1 - x0) * m)}" height="${y1 - y0}" fill="${f}" ${e}/>`;
      const L = R.licht / 2, G = R.zwischen / 2, d = dicke / 2, paar = (a, e, y0, y1, f) => r(-e, -a, y0, y1, f) + r(a, e, y0, y1, f);
      const mit = p.art === 'adapter', innen = mit ? L - R.pass - p.wand : G;
      let o = paar(L, L + wand, 46, 160, '#8c9593') + r(-L - wand, L + wand, 154, 166, '#8c9593');
      if (mit) o += paar(innen, L - R.pass, 54, 154, '#38a5b1');
      o += paar(G, L + 0.1, 46, 154, '#8c9593');                      // Führungsrippen greifen in den Adapter
      if (p.art !== 'nicht') o += paar(innen - p.filz, innen, 60, 148, 'var(--orange)');
      o += r(-d, d, 26, 154, p.art === 'nicht' ? '#b3261e' : '#26292d', 'rx="3"');
      o += `<text x="${mitte}" y="16" text-anchor="middle">Gerät ${z(dicke, 1)} mm</text><text x="${mitte}" y="186" text-anchor="middle">Zwischen den Führungen ${z(R.zwischen, 1)} mm</text>`;
      if (mit) o += `<text x="${X(L + wand) + 8}" y="100">Adapter</text><text x="${X(-L - wand) - 8}" y="100" text-anchor="end">Adapter</text>`;
      s.innerHTML = o;
    }
    rechnen();
    const groesse = new ResizeObserver(rechnen); groesse.observe($('schnitt'));

    // Druckteile
    const datei = t => [['stl', 'STL'], ['step', 'STEP']].filter(([k]) => t[k]).map(([k, n]) => `<a href="${h(t[k])}" download>${n}</a>`).join(' ');
    $('teile').innerHTML = D.teile.map(t => `<tr><td>${h(t.name)}<small>${t.masse.map(v => z(v)).join(' × ')} mm</small></td>
      <td class="r" data-l="Anzahl">${z(t.anzahl)}</td><td class="r" data-l="Je Stück">${z(t.gramm, 1)} g</td><td class="r" data-l="Zusammen">${z(t.gramm * t.anzahl)} g</td><td class="datei">${datei(t)}</td></tr>`).join('');
    $('summe').innerHTML = `<tr><td>Zusammen</td><td class="r" data-l="Anzahl">${z(stueck)}</td><td></td><td class="r" data-l="Gewicht">${z(gesamt)} g</td><td></td></tr>`;
    $('downloads').innerHTML = (D.dreimf ? `<a class="knopf" href="${h(D.dreimf)}" download>Alle Teile als 3MF</a>` : '') + `<p class="klein">${D.dreimf ? 'In der 3MF-Datei liegt jedes Teil einmal, die Stückzahl steht im Namen. ' : ''}Gewichte sind aus dem Volumen geschätzt, ohne Brim. Modellstand ${new Date(D.modell_stand).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}.</p>`;

    // Prüfung am Modell
    const P = D.pruefung, grad = (k, n) => z(k[n][0]) + '°', kleinst = k => Object.entries(k).reduce((a, e) => e[1][0] < a[1][0] ? e : a), richtung = { links: 'nach links', rechts: 'nach rechts', vorn: 'nach vorn', hinten: 'nach hinten' };
    const voll = kleinst(P.kipp_voll), schief = kleinst(P.kipp_schief), einzeln = kleinst(P.kipp_einzeln), reste = D.geraete.map(g => g.rest);
    const knapp = D.geraete.reduce((a, g) => g.rest < a.rest ? g : a), einKraft = Math.min(...Object.values(P.kipp_einzeln).map(v => v[1]));
    $('pruefliste').innerHTML = [
      ['Passung', `${P.schnitt === 'keine' ? `${z(P.paare)} benachbarte Teilepaare geprüft, keines überschneidet sich.` : `Überschneidungen gefunden: ${P.schnitt}`} ${P.geraete_frei === P.geraete ? `Alle ${P.geraete} Geräte` : `${P.geraete_frei} von ${P.geraete} Geräten`} lassen sich im Modell frei nach vorn herausziehen. Das Spiel liegt bei ${z(Math.min(...reste), 1)} bis ${z(Math.max(...reste), 1)} mm, am engsten ist es beim ${knapp.name}.`],
      ['Kippen', `Das volle Rack wiegt etwa ${z(P.kg_voll, 1)} kg und kippt erst ab ${z(voll[1][0])}° ${richtung[voll[0]]}. Steht nur der Latitude E6510 ganz links darin, sind es ${z(schief[1][0])}° ${richtung[schief[0]]}.`],
      ['Einzelner Träger', `Ohne Schiene kippt ein Träger mit dem E6510 leicht: schon ab ${z(einzeln[1][0])}° oder etwa ${z(Math.round(einKraft * 10) * 10)} g seitlichem Druck an der Oberkante. Geräte erst einstellen, wenn die Träger auf den Schienen sitzen.`],
      ['Trägerwand, nur geschätzt', `Bei ${z(P.wand[1][0])} N seitlich, also etwa ${z(P.wand[1][0] / 10)} kg, bleibt rechnerisch Sicherheit ${z(P.wand[1][1], 1)}, die Wand gibt oben ${z(P.wand[1][2], 1)} mm nach. Bei ${z(P.wand[P.wand.length - 1][0])} N ist es nur noch ${z(P.wand[P.wand.length - 1][1], 1)}. Wie gut die Schichten haften, entscheidet der Druck.`],
      ['Druckbarkeit', `${P.teile_gut === P.teile ? `Alle ${P.teile}` : `${P.teile_gut} von ${P.teile}`} Teile sind geschlossene Körper und passen auf die Druckplatte. ${P.halt_nein ? `${P.halt_nein} Steckverbindungen halten im Modell nicht.` : `Alle ${P.halt} geprüften Steckverbindungen greifen im Modell.`}`],
    ].map(([k, v]) => `<div><h3>${h(k)}</h3><p>${h(v)}</p></div>`).join('');
    $('druck').innerHTML = D.druck.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');          // kommt fertig maskiert aus bauen.py
    $('warnung').innerHTML = D.warnung.map(w => `<p>${w}</p>`).join('');
    $('freigabe').hidden = D.modell_freigegeben === true;
    $('anleitungliste').innerHTML = D.anleitung.map((a, i) => `<details${i === 0 ? ' open' : ''}><summary>${h(a.titel)}</summary><div>${a.html}</div></details>`).join('');

    // Kabel und Strom
    const K = D.kabel, name = id => D.geraete.find(g => g.id === id)?.name || id, liste = a => a.map(name).join(', ');
    $('kabeltext').textContent = `Jedes Ladekabel kommt aus der Kabelwanne hinten, läuft durch die Rinne im Träger nach vorn und steckt dort in der inneren Öse eines Kabelreiters. Die äußere Öse hält das Dock-Kabel. Umstecken heißt: Dock-Kabel am einen Fach ausclippen, am anderen einclippen und von Hand anstecken. In der Wanne liegen je Kabel ${z(K.reserve.empfohlen_mm)} mm lose Schlaufe. Damit soll ein Gerät auch mit vergessenem Kabel ganz herauskommen. Für ${K.reserve.gilt_nicht_fuer.map(name).join(' und ')} gilt das nicht: Dort steckt der Stecker von oben.`;
    $('netzteile').innerHTML = K.netzteile.liste.map(n => `<div><h3>${n.id === 'C' ? '' : `Netzteil ${h(n.id)}: `}${h(n.name)}</h3><p class="zahl">${z(n.summe_w)} W</p><p>${h(liste(n.geraete))}</p><p>${h(n.klasse)}</p></div>`).join('');
    $('netzteilhinweis').textContent = `${K.netzteile.warum_getrennt} Standort: ${K.netzteile.platz}`;
    $('kabelplan').innerHTML = K.ladekabel.map(k => `<tr><td>${h(k.name)}</td><td data-l="Anschluss" class="breit">${h(k.anschluss)}</td><td class="r" data-l="Weg">${z(k.summe_mm / 10)} cm</td><td class="r" data-l="Mit Reserve">${z(k.mit_auszugreserve_mm / 10)} cm</td><td class="r" data-l="Kaufen">${typeof k.kaufen_m === 'number' ? z(k.kaufen_m, 1) + ' m' : h(k.kaufen_m)}</td></tr>`).join('')
      + `<tr><td>Dock-Kabel</td><td data-l="Anschluss" class="breit">${h(K.dock.annahme)}</td><td class="r" data-l="Weg">${z(K.dock.summe_mm / 10)} cm</td><td class="r" data-l="Mit Reserve">${z(K.dock.mit_auszugreserve_mm / 10)} cm</td><td class="r" data-l="Kaufen">${z(K.dock.kaufen_m, 1)} m</td></tr>`;
    $('kabelstand').textContent = `Alle Längen sind gerechnet, nicht gemessen. ${K.raster_geplant}`;
    $('einkauf').innerHTML = D.einkauf.map(e => `<li><b>${h(e.was)}</b><em>${h(e.anzahl)}</em><br>${h(e.wofuer)}${e.worauf.length ? `<small>${e.worauf.map(w => h(w[0].toUpperCase() + w.slice(1))).join('. ')}.</small>` : ''}</li>`).join('');
    $('hinweise').innerHTML = K.alte_geraete.map(a => `<div><h3>${h(name(a.id))}: ${h(a.empfehlung)}</h3><p>${h(a.adapterkabel ? a.dafuer[0] + ' ' + a.adapterkabel.replace('UNBESTÄTIGT: ', '') : a.dafuer[0] + ' ' + a.dagegen[0])}</p><p>${h(a.probe)}</p></div>`).join('')
      + `<div><h3>Magnetische USB-C-Aufsätze: ${h(K.magnetstecker.empfehlung.replace(/\.$/, ''))}</h3><p>${K.magnetstecker.gruende.slice(0, 2).map(h).join(' ')}</p><p>Stattdessen: ${h(K.magnetstecker.stattdessen)}</p></div>`
      + `<div><h3>Was das Dock können muss</h3><p>${h(K.dock.kabel)}</p><p>${h(K.dock.laden)}</p></div>`;
    $('quellen').innerHTML = K.quellen.map(q => `<li><a href="${h(q.url)}">${h(q.wozu)}</a> (${h(q.art)})</li>`).join('');

    // Nachmessen und offene Punkte
    const guete = { h: 'Hersteller', t: 'Testberichte', s: 'geschätzt' };
    $('messliste').innerHTML = D.geraete.map(g => `<tr><td>${h(g.name)}</td><td data-l="Angenommen">${z(g.lang, 1)} × ${z(g.kurz, 1)} × ${z(g.dicke, 1)} mm</td><td data-l="Quelle" class="${geschaetzt(g) ? 'warn' : ''}">${h(guete[g.guete] || g.guete)}</td><td data-l="Nachmessen" class="breit">${h(g.messen)}</td></tr>`).join('');
    $('offenliste').innerHTML = D.offen.map(o => `<div><h3>${h(o.titel)}</h3><p>${h(o.text)}</p></div>`).join('') + `<div><h3>Für die Kabel klären</h3><ul>${K.offen.map(o => `<li>${h(o)}</li>`).join('')}</ul></div>`;
  }
}
