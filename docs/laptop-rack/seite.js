// Füllt die Seite aus daten.js und verbindet die Bedienung mit der 3D-Ansicht.
{
  const D = window.DATEN, T = D && D.turm;
  const $ = id => document.getElementById(id);
  const z = (v, n = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: n });
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const melde = t => { $('meldung').hidden = false; $('meldung').innerHTML = `<p>${t}</p>`; };

  $('meldung').hidden = true;
  if (!D) {
    melde('Die Datei daten.js fehlt. Sie muss im selben Ordner wie index.html liegen und entsteht mit <code>python3 bauen.py</code>.');
  } else {
    const S = D.stapeln, gesamt = D.teile.reduce((s, t) => s + t.gramm * t.anzahl, 0), stueck = D.teile.reduce((s, t) => s + t.anzahl, 0);
    const geschaetzt = g => g.guete === 's', gross = s => s[0].toUpperCase() + s.slice(1), name = id => D.geraete.find(g => g.id === id)?.name || id;
    const kipp = n => S && S.tabelle.find(r => r.etagen === n), heute = T.etagen.length;
    // Module nach Höhe, das niedrigste zuerst
    const module = Object.entries(D.module).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.licht - b.licht);

    $('freigabe').hidden = D.modell_freigegeben === true;
    $('eckdaten').innerHTML = [['Geräte', D.geraete.length], ['Etagen', heute], ['hoch', z(T.hoehe) + ' mm'], ['PETG, geschätzt', z(gesamt) + ' g']]
      .map(([t, w]) => `<div><dt>${h(t)}</dt><dd class="zahl">${h(w)}</dd></div>`).join('');

    // Etagenliste von oben nach unten, wie der echte Turm
    $('liste').innerHTML = [...D.geraete].sort((a, b) => b.etage - a.etage).map(g => `<li data-id="${h(g.id)}"><span class="nr">${g.etage}</span>
      <button class="wer" data-tun="waehlen">${h(g.name)}</button>
      <button class="tat raus" data-tun="ziehen" aria-pressed="false" aria-label="${h(g.name)} herausziehen">Raus</button>
      ${g.dock ? `<button class="tat dock" data-tun="andocken" aria-pressed="false" aria-label="Dock-Kabel an ${h(g.name)}">Dock</button>` : '<span class="ohne">kein USB-C</span>'}</li>`).join('');

    // Ein Satz dazu, was mit den Kabeln passiert
    const steckregel = g => !g.dock ? 'Kein USB-C, das Dock-Kabel passt hier nicht. Der Ladestecker steckt seitlich, also vor dem Herausziehen immer zuerst abstecken.'
      : g.usbc === 2 ? 'Zwei USB-C-Ports: Das Ladekabel bleibt stecken, das Dock-Kabel kommt in den zweiten Port.'
      : 'Nur ein USB-C-Port: Das Ladekabel kommt ab und parkt in seiner Öse, solange lädt das Dock mit.';
    // Nur bei Änderung neu setzen, sonst liest der Screenreader die Karte ständig vor. Der Fokus auf der Generation bleibt.
    let karteneu = '';
    function zeigeKarte(neu) {
      if (neu === karteneu) return;
      const v = $('karte').contains(document.activeElement) && document.activeElement.dataset.v;
      $('karte').innerHTML = karteneu = neu;
      if (v) $('karte').querySelector(`[data-v="${v}"]`)?.focus({ preventScroll: true });
    }
    function karte(s) {
      const g = s.gewaehlt && turm.geraet(s.gewaehlt);
      if (!g) { zeigeKarte('<h3>Warum Portseiten hier kein Problem sind</h3><p>Die Seite mit den Ports zeigt immer nach vorn. Sitzen sie auf der anderen Seite, liegt das Gerät einfach umgedreht in derselben Etage.</p>'); return; }
      const L = g.lade, gen = turm.varianteVon(g.id) || (g.varianten && g.varianten[0].id);
      const wahl = g.varianten ? `<div class="wahl" role="group" aria-label="Generation"><span>Generation</span>${g.varianten.map(v => `<button data-v="${h(v.id)}" aria-pressed="${v.id === gen}">${h(v.name)}</button>`).join('')}</div>` : '';
      zeigeKarte(`<h3>${h(g.name)}</h3>${wahl}<p class="regel">${h(steckregel(g))}</p><dl class="werte">` + [
        ['Etage', `${g.etage} von unten, ${g.modul}`],
        ['Maße', `${z(g.lang, 1)} × ${z(g.kurz, 1)} × ${z(g.dicke, 1)} mm, ${z(g.gewicht_g / 1000, 2)} kg${geschaetzt(g) ? ', geschätzt' : ''}${g.fuss ? `. Dazu ${z(g.fuss, 1)} mm Gummifüße` : ''}`],
        ['Vorn', g.vorn],
        ['Luft', `oben ${z(g.luft_oben, 1)} mm, seitlich je ${z(g.luft_seite, 1)} mm`],
        ['Adapter', g.adapter ? 'Eigener Adapter, steckt im Boden' : 'Keiner'],
        ['Laden', `${L.art}. ${L.kante ? `Buchse in der ${g.portseite === 'links' ? 'linken' : 'rechten'} Scharnierkante, etwa ${z(L.ab_vorn)} mm von vorn` : `Port etwa ${z(L.abstand)} mm vom Scharnier`} (geschätzt, ±${z(L.tol)} mm)`],
        g.tipp && ['Tipp', g.tipp]].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${h(v)}</dd>`).join('') + `</dl><p class="messen"><b>Vor dem Druck messen:</b> ${h(g.messen)}</p>`);
    }
    function auffrischen(s) {
      for (const li of $('liste').querySelectorAll('[data-id]')) {
        const id = li.dataset.id, raus = s.geraete[id].raus, k = li.querySelector('.raus');
        li.classList.toggle('an', s.gewaehlt === id);
        k.setAttribute('aria-pressed', raus); k.textContent = raus ? 'Rein' : 'Raus';
        k.setAttribute('aria-label', `${name(id)} ${raus ? 'einschieben' : 'herausziehen'}`);
        li.querySelector('.dock')?.setAttribute('aria-pressed', s.dock === id);
      }
      karte(s); stapel(s);
    }

    // Etage drauf: Zahlen und Hinweis zum Turm, wie er gerade im Bild steht
    let art = module[0].id, zuletzt = null;
    $('art').innerHTML = module.map(m => `<button data-art="${m.id}" aria-pressed="${m.id === art}">${gross(m.id)}<small>${z(m.hoehe)} mm</small></button>`).join('');
    function stapel(s) {
      const n = s.etagen.length, extra = s.etagen.filter(e => e.extra), stand = extra.map(e => e.modul).join(); if (stand === zuletzt) return; zuletzt = stand;
      const k = kipp(n), gramm = extra.reduce((a, e) => a + D.module[e.modul].gramm, 0), zuHoch = S && n > S.max;
      $('turmwerte').innerHTML = [['Höhe', z(s.hoehe) + ' mm'], ['PETG dazu', (gramm ? '+' : '') + z(gramm) + ' g'], ...(k ? [['kippt ab (voll beladen)', z(k.voll) + ' N'], ['kippt ab (nur oben)', z(k.oben) + ' N']] : [])]
        .map(([t, w]) => `<div><dt>${t}</dt><dd class="zahl">${w}</dd></div>`).join('');
      $('stapelhinweis').className = zuHoch ? 'alarm' : S && n === S.max ? 'grenze' : '';
      $('stapelhinweis').textContent = !S ? 'Wie hoch der Turm frei stehen darf, wird noch gerechnet. Bis dahin nicht über den heutigen Plan hinaus bauen.'
        : S.max < heute ? `Nach der Rechnung steht schon der geplante Turm mit ${heute} Etagen nicht sicher genug frei. Oben an der Wand sichern.`
        : zuHoch ? `Ab ${S.max + 1} Etagen nur mit Befestigung oben an der Wand. Ein Teil dafür gibt es noch nicht. ` + (S.nachgeben_grenze && k.nachgeben > S.nachgeben_grenze ? `${n} Etagen geben oben schon bei leichtem Druck (10 N) rechnerisch ${z(k.nachgeben, 1)} mm nach, die Grenze sind ${z(S.nachgeben_grenze)} mm.` : k.reserve && k.reserve < S.reserve_grenze ? `Stößt jemand mit 30 N (rund 3 kg) gegen die Oberkante, bleibt bei ${n} Etagen rechnerisch nur ${z(k.reserve, 1)}-fache Reserve gegen Bruch, das Ziel ist ${S.reserve_grenze}-fach.` : 'So hoch ist die Festigkeit nicht gerechnet.')
        : S.max >= D.etagen_max ? (n === S.max ? `Weiter als bis Etage ${n} ist nicht gerechnet. Höher nur mit Halt an der Wand.` : `Gerechnet ist freies Stehen bis ${S.max} Etagen, erprobt ist es nicht.`)
        : n === S.max ? `Etage ${n} ist die letzte, die nach der Rechnung frei stehen darf.`
        : `Frei stehend sind höchstens ${S.max} Etagen gerechnet, also noch ${S.max - n} dazu.`;
      // Die Tabelle aus dem Modell kennt oberhalb des Plans nur flache Etagen
      if (S && extra.some(e => e.modul === 'hoch')) $('stapelhinweis').textContent += ' Gerechnet sind die Zusatzetagen als flache, mit hohen steht der Turm etwas wackliger.';
      $('drauf').disabled = n >= D.etagen_max; $('ab').disabled = !extra.length;
      $('liste').querySelectorAll('.leer').forEach(li => li.remove());
      $('liste').insertAdjacentHTML('afterbegin', [...extra].reverse().map(e => `<li class="leer"><span class="nr">${e.nr}</span><span class="wer">Neue Etage, leer<small>${e.modul}, ${z(D.module[e.modul].licht)} mm lichte Höhe</small></span></li>`).join(''));
      for (const tr of $('kipptabelle').children) tr.classList.toggle('jetzt', +tr.dataset.n === n);
    }

    // Welcher Handgriff im Bild gerade läuft
    const handgriff = s => [...$('handgriffe').children].forEach((li, i) => li.classList.toggle('jetzt', s.handgriff === i + 1));

    // Statik: Fazit, Nachweise, zwei Diagramme
    const Q = D.statik;
    $('statik').hidden = !Q;
    if (Q) {
      const A = Q.vorher, B = Q.jetzt, alt = `${z(Q.boden_vorher)} mm Boden`, neu = `${z(Q.boden_jetzt)} mm Boden`, k1 = v => Number(v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      $('fazit').textContent = 'Er hält. Die Böden sind jetzt steif genug.';
      $('fazittext').textContent = `Der erste Entwurf war zu weich: Seine ${z(Q.boden_vorher)} mm dicken Böden gaben stark nach, und weil sie die Pfosten verbinden, schwankte damit der ganze Turm. Jetzt sind sie ${z(Q.boden_jetzt)} mm dick. Das halbiert Durchhang und Schwanken und verdoppelt die Reserve gegen Bruch.`;
      $('befund').innerHTML = [[`${k1(B.reserve_ruhe)}-fach`, 'Reserve gegen Bruch in Ruhe', `Vorher: ${k1(A.reserve_ruhe)}-fach`],
        [`${k1(B.durchhang)} mm`, 'hängt der weichste Boden nach Monaten durch', `Vorher: ${k1(A.durchhang)} mm`],
        [`${k1(B.seite10)} mm`, 'weicht die Oberkante aus, wenn du mit 10 N (rund 1 kg) von der Seite drückst', `Vorher: ${k1(A.seite10)} mm`]]
        .map(([w, t, n]) => `<div><p class="zahl">${h(w)}</p><p>${h(t)}</p><p>${h(n)}</p></div>`).join('');
      $('statikbild').hidden = !Q.bild;
      if (Q.bild) $('statikbild').innerHTML = `<a href="${h(Q.bild)}"><img src="${h(Q.bild)}" width="1920" height="1120" loading="lazy" alt="Zwei berechnete Türme nebeneinander, Verformung sechsfach überzeichnet. Links mit ${alt} hängen vor allem der oberste und der unterste Boden deutlich durch, rechts mit ${neu} nur leicht."></a><figcaption>Ergebnis der Berechnung unter dem Gewicht aller sieben Geräte. Der oberste Boden hängt am stärksten, weil über ihm keine Etage mehr die Pfosten festhält.</figcaption>`;
      $('kopfvorher').textContent = `Vorher, ${alt}`; $('kopfjetzt').textContent = `Jetzt, ${neu}`;
      const wert = (n, v) => n.einheit === 'fach' ? `${n.n ? k1(v) : z(v)}-fach` : `${k1(v)} ${n.einheit}`, urteil = { ja: 'erfüllt', knapp: 'knapp erfüllt', nein: 'nicht erfüllt' };
      $('nachweise').innerHTML = Q.nachweise.map(n => `<tr><td>${h(n.name)}<small>${h(n.dazu)}</small></td><td class="r" data-l="Ziel">${n.art === 'min' ? 'ab' : 'bis'} ${n.einheit === 'fach' ? `${z(n.grenze, 1)}-fach` : `${z(n.grenze, 1)} ${n.einheit}`}</td>` + [['vorher', 'Vorher'], ['jetzt', 'Jetzt']].map(([k, l]) => `<td class="r ${n[k + '_status']}" data-l="${l}">${wert(n, n[k])}<b>${urteil[n[k + '_status']]}</b></td>`).join('') + '</tr>').join('');

      // Diagramme: links Durchhang je Etage, rechts Weg der Oberkante über der Kraft
      const legende = `<div class="legende"><span><i style="background:var(--vorher)"></i>Vorher, ${alt}</span><span><i style="background:var(--jetzt)"></i>Jetzt, ${neu}</span></div>`;
      const oben = [...A.etagen].reverse(), xb = v => 150 + v * 40, balken = (y, v, f) => `<path d="M150 ${y}h${v * 40 - 4}a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4H150z" fill="var(--${f})"/>`;
      const links = `<svg viewBox="0 0 520 390" role="group" aria-label="Balkendiagramm: Durchhang je Etage in Millimetern">` + [0, 2, 4, 6, 8].map(v => `<line class="gitter" x1="${xb(v)}" x2="${xb(v)}" y1="6" y2="356"/><text class="achse" x="${xb(v)}" y="376" text-anchor="middle">${v}${v === 8 ? ' mm' : ''}</text>`).join('')
        + oben.map((e, i) => { const b = B.etagen.find(x => x.geraet === e.geraet), y = 14 + i * 49, g = name(e.geraet).replace('ThinkPad ', '').replace('Latitude ', '').replace(' Zoll', '"').replace(/ \(.*\)/, '').replace('iPad Pro 12,9', 'iPad Pro').replace('Surface Pro 7', 'Surface Pro');
          return `<text x="0" y="${y + 19}">${e.etage}  ${h(g)}</text>${balken(y, e.dauer, 'vorher')}${balken(y + 15, b.dauer, 'jetzt')}<text x="${xb(e.dauer) + 6}" y="${y + 12}">${k1(e.dauer)}</text><text x="${xb(b.dauer) + 6}" y="${y + 27}">${k1(b.dauer)}</text><rect class="treffer" tabindex="0" x="0" y="${y - 8}" width="516" height="46" data-x="${xb(e.dauer / 2)}" data-y="${y}" data-t="<b>${h(name(e.geraet))}</b><br>Vorher: frisch ${k1(e.frisch)} mm, nach Monaten ${k1(e.dauer)} mm<br>Jetzt: frisch ${k1(b.frisch)} mm, nach Monaten ${k1(b.dauer)} mm"/>`; }).join('') + '</svg>';
      const px = f => 40 + f * 10.6, py = w => 356 - w * 21, linie = (d, f) => `<polyline points="${d.map(([a, w]) => `${px(a)},${py(w)}`).join(' ')}" fill="none" stroke="var(--${f})" stroke-width="2.5" stroke-linejoin="round"/>` + d.slice(1).map(([a, w]) => `<circle cx="${px(a)}" cy="${py(w)}" r="4" fill="var(--${f})" stroke="var(--grund)" stroke-width="2"/>`).join('');
      const letzte = d => d[d.length - 1], rechts = `<svg viewBox="0 0 520 390" role="group" aria-label="Liniendiagramm: Weg der Oberkante über der seitlichen Kraft">` + [0, 4, 8, 12, 16].map(v => `<line class="gitter" x1="40" x2="464" y1="${py(v)}" y2="${py(v)}"/><text class="achse" x="32" y="${py(v) + 5}" text-anchor="end">${v}</text>`).join('') + '<text class="achse" x="40" y="6">mm</text>'
        + [0, 10, 20, 30, 40].map(f => `<text class="achse" x="${px(f)}" y="376" text-anchor="middle">${f}${f === 40 ? ' N' : ''}</text>`).join('') + linie(A.seite, 'vorher') + linie(B.seite, 'jetzt')
        + `<text x="${px(40) + 9}" y="${py(letzte(A.seite)[1]) + 5}">${k1(letzte(A.seite)[1])}</text><text x="${px(40) + 9}" y="${py(letzte(B.seite)[1]) + 5}">${k1(letzte(B.seite)[1])}</text>`
        + A.seite.slice(1).map(([f, w], i) => { const v = B.seite[i + 1][1], l = (px(f) + px(A.seite[i][0])) / 2, r = i + 2 < A.seite.length ? (px(f) + px(A.seite[i + 2][0])) / 2 : px(f) + 14; return `<rect class="treffer" tabindex="0" x="${l}" y="10" width="${r - l}" height="346" data-x="${px(f)}" data-y="${py(w)}" data-t="<b>${f} N von der Seite</b><br>Vorher: ${k1(w)} mm<br>Jetzt: ${k1(v)} mm"/>`; }).join('') + '</svg>';
      $('kurven').innerHTML = `<figure><figcaption><h3>So weit hängen die Böden nach Monaten durch</h3><p>Gewicht gleichmäßig verteilt. Trägt das steife Laptopgehäuse nur an seinen Rändern, ist es ein bis zwei Drittel davon.</p></figcaption>${legende}${links}<div class="tipp" hidden></div></figure><figure><figcaption><h3>So weit weicht die Oberkante zur Seite aus</h3><p>Voll beladen, 7 Etagen. Nach vorn und hinten sind es jetzt ${k1(B.tiefe10)} mm bei 10 N.</p></figcaption>${legende}${rechts}<div class="tipp" hidden></div></figure>`;
      for (const fig of $('kurven').children) {
        const t = fig.querySelector('.tipp'), svg = fig.querySelector('svg');
        const zeige = ev => { const r = ev.target.closest('.treffer'); if (!r) { t.hidden = true; return; } t.innerHTML = r.dataset.t; t.hidden = false;
          const s = svg.getBoundingClientRect(), f = fig.getBoundingClientRect(), m = s.width / 520, b = t.offsetWidth / 2; t.style.left = Math.max(b, Math.min(f.width - b, r.dataset.x * m + s.left - f.left)) + 'px'; t.style.top = r.dataset.y * m + s.top - f.top + 'px'; };
        svg.addEventListener('pointermove', zeige); svg.addEventListener('focusin', zeige); svg.addEventListener('click', zeige); for (const e of ['pointerleave', 'focusout']) svg.addEventListener(e, () => { t.hidden = true; });
      }

      $('vorschlag').innerHTML = `<h3>Was sich geändert hat</h3><p>Der Boden ist ${z(Q.boden_jetzt)} statt ${z(Q.boden_vorher)} mm dick. Der Turm ist dadurch ${z(B.hoehe - A.hoehe)} mm höher und braucht rund ${z(Math.round((B.gramm - A.gramm) / 10) * 10)} g mehr PETG, zusammen etwa ${k1(B.gramm / 1000)} kg. Der Platz für die Geräte ist gleich geblieben. <b>Halbschalen und Seitenführungen aus dem ersten Entwurf passen nicht dazu</b>, alle anderen Teile sind gleich geblieben.</p><p>Eines ändert auch der dicke Boden nicht: Ist nur die oberste Etage belegt, kann der Turm beim Herausziehen kippen. Deshalb immer zuerst unten belegen oder den Turm festhalten.</p>`;
      const e = Q.empfindlichkeit, sp = (k, f) => { const v = Object.entries(e).filter(([n]) => k.includes(n)).map(([, x]) => x[f]); return `${k1(Math.min(...v))} bis ${k1(Math.max(...v))}`; }, kontakt = ['grund', 'ring_weich', 'ring_hart', 'finger_weich', 'reibung_015', 'reibung_040', 'gummi_weich', 'zapfen_weich'];
      $('statikmehr').innerHTML = `<details><summary>Zahlen je Etage</summary><div><table class="stapel"><thead><tr><th>Etage</th><th class="r">Jetzt, frisch</th><th class="r">Jetzt, nach Monaten</th><th class="r">Jetzt, Gerät steif</th><th class="r">Vorher, frisch</th><th class="r">Vorher, nach Monaten</th></tr></thead><tbody>${oben.map(a => { const b = B.etagen.find(x => x.geraet === a.geraet); return `<tr><td>${a.etage} ${h(name(a.geraet))}</td>${[['Frisch', b.frisch], ['Monate', b.dauer], ['Steif, Monate', b.steif_dauer], ['Vorher, frisch', a.frisch], ['Vorher, Monate', a.dauer]].map(([l, v]) => `<td class="r" data-l="${l}">${k1(v)} mm</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></details>`
        + `<details><summary>Was bringt welche Verstärkung?</summary><div><table class="stapel"><thead><tr><th>Variante</th><th class="r">Durchhang nach Monaten</th><th class="r">Seitlich bei 10 N</th><th class="r">PETG</th></tr></thead><tbody>${Q.varianten.map(v => `<tr><td>${h(v.name)}</td><td class="r" data-l="Durchhang">${k1(v.durchhang)} mm</td><td class="r" data-l="Seitlich">${k1(v.seite10)} mm</td><td class="r" data-l="PETG">${v.gramm ? z(v.gramm) + ' g' : 'nicht geschätzt'}</td></tr>`).join('')}</tbody></table></div></details>`
        + `<details><summary>So ist gerechnet, und das ist angenommen</summary><div><ul>
          <li><b>Verfahren:</b> Finite-Elemente-Rechnung (FEM) am echten Druckteil, je Halbschale rund 100.000 Knoten, zusammengesetzt zum ganzen Turm. Steckungen, Mittelstoß und Füße übertragen nur Druck und Reibung und haben ihr Spiel. Das Wegkippen der Last bei schiefem Turm ist berücksichtigt.</li>
          <li><b>Material:</b> Steifigkeit 1.810 N/mm² in der Schicht und 1.540 quer dazu, Zugfestigkeit 34 und 23 N/mm². Das sind Datenblattwerte für Bambu PETG HF, dein PETG kann abweichen. Ist es 20 % weicher, werden aus ${k1(e.grund.oben)} mm Durchhang direkt nach dem Beladen ${k1(e.e_minus20.oben)} mm.</li>
          <li><b>Druck:</b> 3 Wandlinien, 15 % Füllung. Der gefüllte Kern trägt fast nichts und ist mit 4 % der vollen Steifigkeit angesetzt.</li>
          <li><b>„Nach Monaten“:</b> PETG gibt unter Dauerlast langsam nach (Kriechen). Dafür ist die Steifigkeit halbiert. Das ist eine Annahme, einen gemessenen Langzeitwert für gedrucktes PETG habe ich nicht gefunden.</li>
          <li><b>Last:</b> Gewicht der Geräte an ihrem Schwerpunkt, beim E6510 mit großem Akku. Zusätzlich gerechnet: 150 N Aufstützen auf eine obere Ecke, sie gibt ${k1(B.aufstuetzen.senkung)} mm nach, ohne Bruch.</li>
          <li><b>Schwankung der Annahmen:</b> Mit anderer Reibung, weicheren Gummifüßen und weicheren Kontakten bleibt das seitliche Nachgeben bei ${sp(kontakt, 'x10')} mm. Ein feineres Rechennetz ändert die Werte um höchstens 3 %.</li>
          <li><b>Bruch:</b> Am höchsten belastet ist in Etage 1 die scharfe Ecke zwischen Pfosten und Boden, in Ruhe mit ${k1(B.spannung_max.xy)} N/mm². Gezählt wird das Mittel über 1 mm, einzelne Rechenpunkte direkt in der Kerbe liegen höher. Das Ziel ist 3-fach, weil Kunststoff unter Dauerlast weniger aushält als im kurzen Zugversuch.</li>
          <li><b>Gegenprobe:</b> Eine zweite, unabhängig aufgebaute Rechnung als Stabwerk kommt auf 2,6 mm Durchhang der obersten Etage direkt nach dem Beladen (hier ${k1(B.etagen[6].frisch)}) und rund 1,2 mm seitlich bei 10 N (hier ${k1(B.seite10)}). Beim Kippen wurde der erste Entwurf verglichen: 53 N (hier ${k1(A.kipp_voll)}).</li>
          <li><b>Nicht enthalten:</b> Druckfehler, schlechte Schichthaftung, Stürze, Wärme der Geräte (PETG wird ab etwa 60 °C deutlich weicher) und Verkleben oder Verschrauben.</li></ul></div></details>`;
    }

    // Kipptabelle
    $('hoehe').hidden = !S;
    $('untenzuerst').hidden = !(S && S.unten_zuerst);
    if (S) $('kippkriterium').textContent = [S.kriterium, S.annahmen].filter(Boolean).join(' ');
    if (S) $('kipptabelle').innerHTML = S.tabelle.filter(r => r.etagen >= Math.min(heute, 5)).map(r => `<tr data-n="${r.etagen}" class="${r.etagen > S.max ? 'drueber' : ''}"><td>${r.etagen} Etagen${r.etagen === heute ? ', heutiger Plan' : r.etagen > S.max ? ', nur mit Wandbefestigung' : ''}</td><td class="r" data-l="Höhe">${z(r.hoehe)} mm</td><td class="r" data-l="Voll">${z(r.voll)} N</td><td class="r" data-l="Nur oben">${z(r.oben)} N</td><td class="r" data-l="Gibt nach">${z(r.nachgeben, 1)} mm</td></tr>`).join('');

    // 3D
    let turm = null;
    if (!window.THREE || !THREE.OrbitControls) melde('Die 3D-Bibliothek fehlt. Der Ordner <code>lib</code> muss neben index.html liegen. Alles Weitere auf der Seite funktioniert trotzdem.');
    else if (!window.MODELL) melde('Die Datei modell.js fehlt. Sie entsteht mit <code>python3 bauen.py</code>.');
    else {
      try { turm = Turm.start($('szene'), D, MODELL, was => { if (turm) (was === 'handgriff' ? handgriff : auffrischen)(turm.stand()); }); }
      catch (e) { console.error(e); melde('Die 3D-Ansicht startet nicht. Meist ist WebGL im Browser abgeschaltet. Alles Weitere auf der Seite funktioniert trotzdem.'); }
    }
    window.turm = turm;
    if (turm) {
      auffrischen(turm.stand());
      $('liste').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) turm[b.dataset.tun](b.closest('li').dataset.id); });
      $('karte').addEventListener('click', ev => {
        const v = ev.target.closest('button[data-v]'); if (!v) return;
        const id = turm.stand().gewaehlt; turm.variante(id, turm.geraet(id).varianten.find(x => x.id === v.dataset.v));
      });
      $('art').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; art = b.dataset.art; for (const x of $('art').children) x.setAttribute('aria-pressed', x === b); });
      $('drauf').addEventListener('click', () => turm.aufsetzen(art));
      $('ab').addEventListener('click', () => { turm.abnehmen(); if ($('ab').disabled) $('drauf').focus(); });
      const hilfe = $('anleitung').textContent;
      $('schalter').innerHTML = [['geraete', 'Geräte', 1], ['kabel', 'Kabel', 1], ['adapter', 'Adapter', 1], ['explosion', 'Explosion', 0]].map(([n, t, an]) => `<button data-s="${n}" aria-pressed="${!!an}">${t}</button>`).join('');
      $('schalter').addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return;
        const an = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', an); turm.sicht(b.dataset.s, an);
        if (b.dataset.s === 'explosion') $('anleitung').textContent = an ? 'Eine Etage ist zerlegt: zwei gleiche Halbschalen, Riegel, Kabelhalter und Adapter. Klick ein anderes Gerät an, dann öffnet sich dessen Etage.' : hilfe;
      });
      $('kamera').innerHTML = [['schraeg', 'Schräg'], ['vorn', 'Vorn'], ['oben', 'Oben'], ['hinten', 'Hinten']].map(([n, t]) => `<button data-b="${n}">${t}</button>`).join('') + '<button class="rund" data-z="0.8" aria-label="Näher">+</button><button class="rund" data-z="1.25" aria-label="Weiter weg">−</button>';
      $('kamera').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.b) turm.blick(b.dataset.b); else turm.zoom(+b.dataset.z); });
    } else $('liste').hidden = $('anleitung').hidden = $('turmbau').hidden = $('karte').hidden = true;

    // Render
    $('bilder').hidden = !D.render.length;
    $('bilderliste').innerHTML = D.render.map(r => `<figure id="bild-${h(r.id)}"><a class="rahmen" href="${h(r.datei)}"><img src="${h(r.datei)}" alt="${h(r.titel)}"></a><figcaption>${h(r.titel)}</figcaption></figure>`).join('');
    for (const b of document.querySelectorAll('.bilder img')) {
      const weg = () => { b.closest('figure').remove(); $('bilder').hidden = !$('bilderliste').children.length; };
      if (b.complete && !b.naturalWidth) weg(); else b.addEventListener('error', weg);
    }

    // Rechner. Die lange Kante liegt nach hinten, die kurze quer zwischen den Pfosten. Der Richtwert für die Luft oben ist derselbe wie in aufbau.md.
    const felder = { dicke: 17, kurz: 221, laenge: 312 };
    for (const [k, v] of Object.entries(felder)) { if (!$(k).value) $(k).value = v; $(k).addEventListener('input', rechnen); }
    $('fuesse').addEventListener('change', rechnen);
    function passt(a, b, dicke) {
      const [kurz, lang] = [a, b].sort((x, y) => x - y), m = module.find(m => dicke + D.luft_richtwert <= m.licht) || module.find(m => dicke + 1 <= m.licht);        // unter 1 mm Luft gilt es als zu dick
      const e = { kurz, lang, dicke, modul: m || module[module.length - 1], seite: (T.licht_breite - kurz) / 2 };
      e.oben = e.modul.licht - dicke; e.knapp = !!m && e.oben < D.luft_richtwert;
      e.grund = kurz + 1 > T.licht_breite ? 'breit' : !m ? 'dick' : lang / 2 >= T.rahmen_hinten ? 'lang' : null;
      return e;
    }
    window.passt = passt;
    function rechnen() {
      const w = {}; let falsch = null;
      for (const k of Object.keys(felder)) { w[k] = $(k).valueAsNumber; if (!$(k).checkValidity() || !(w[k] > 0)) falsch = falsch || k; }
      if (falsch) { $('urteil').textContent = 'Eingabe prüfen'; $('begruendung').textContent = `${$(falsch).closest('label').firstChild.textContent}: Werte von ${z($(falsch).min, 1)} bis ${z($(falsch).max, 1)} sind möglich.`; return; }
      const fuss = $('fuesse').checked ? 0 : D.fuss_zuschlag, e = passt(w.kurz, w.laenge, w.dicke + fuss), m = e.modul, s = [];
      if (e.grund === 'breit') s.push(`Die kurze Kante ist ${z(e.kurz, 1)} mm lang, zwischen den Pfosten sind ${z(T.licht_breite, 1)} mm Platz.`);
      if (e.grund === 'dick') s.push(`Mit ${z(e.dicke, 1)} mm ist es zu dick, die höchste Etage hat innen ${z(m.licht, 1)} mm.`);
      if (e.grund === 'lang') s.push('Der Schwerpunkt läge hinter dem Rahmen, das Gerät kippt nach hinten heraus.');
      if (!e.grund) {
        s.push(`Oben bleiben ${z(e.oben, 1)} mm Luft, seitlich je ${z(e.seite, 1)} mm.`);
        if (fuss) s.push(`Darin sind ${z(fuss, 1)} mm für Gummifüße schon abgezogen.`);
        if (e.knapp) s.push(`Das ist weniger als der Richtwert von ${z(D.luft_richtwert)} mm, es könnte schleifen und wird wärmer.`);
        if (m !== module[0]) s.push(`In eine ${module[0].id}e Etage passt es nicht, dort sind innen nur ${z(module[0].licht, 1)} mm.`);
        if (e.lang > T.rahmen_hinten) s.push(`Hinten steht es ${z(e.lang - T.rahmen_hinten)} mm über den Rahmen hinaus.`);
        if (e.lang > Math.max(...D.geraete.map(g => g.lang))) s.push('Es ist länger als alle eingeplanten Geräte, dafür ist das Kippen nicht gerechnet.');
      }
      const wort = m.id === 'hoch' ? 'hohe' : 'flache';
      $('urteil').textContent = e.grund ? 'Passt nicht' : `${e.knapp ? 'Knapp' : 'Passt'} in eine ${wort} Etage`;
      $('begruendung').textContent = s.join(' ');
      $('mehr').textContent = e.grund ? '' : `Eine ${wort} Etage mehr macht den Turm ${z(m.hoehe)} mm höher und braucht rund ${z(m.gramm)} g PETG. Dazu kommt ein Adapter für dein Gerät, den es noch nicht gibt.`;
      zeichnen(e);
    }
    // Schnitt von vorn, maßstäblich: Pfosten, Boden, Boden der Etage darüber, Gerät
    function zeichnen(e) {
      const s = $('schnitt'), b = s.clientWidth || 600, m = Math.min((b - 4) / Math.max(T.breite, e.kurz + 8), 2.3), M = e.modul, P = (T.breite - T.licht_breite) / 2, Bo = T.boden_dicke;
      const hoch = M.hoehe + Bo, Y = v => 30 + (hoch - v) * m, X = v => b / 2 + v * m, W = T.breite / 2, k = e.kurz / 2;
      const r = (x0, x1, z0, z1, f, x = '') => `<rect x="${X(x0)}" y="${Y(z1)}" width="${Math.max(0, x1 - x0) * m}" height="${Math.max(0, z1 - z0) * m}" fill="${f}" ${x}/>`;
      const pfeil = (x0, y0, x1, y1) => `<path d="M${x0} ${y0}L${x1} ${y1}" class="pfeil" marker-start="url(#sp)" marker-end="url(#sp)"/>`;
      let o = '<defs><marker id="sp" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" class="spitze"/></marker></defs>';
      o += r(-W, W, 0, Bo, '#8c9593') + r(-W, W, M.hoehe, hoch, '#8c9593', 'opacity=".55"') + r(-W, -W + P, 0, M.hoehe, '#a5adab') + r(W - P, W, 0, M.hoehe, '#a5adab');
      o += r(-k, k, Bo, Bo + e.dicke, e.grund ? '#b3261e' : '#26292d', 'rx="3"');
      if (!e.grund && e.oben * m > 9) o += pfeil(X(0), Y(Bo + e.dicke) - 1, X(0), Y(M.hoehe) + 1);
      if (!e.grund && e.seite * m > 14) o += pfeil(X(-W + P) + 1, Y(Bo + e.dicke / 2), X(-k) - 1, Y(Bo + e.dicke / 2)) + pfeil(X(k) + 1, Y(Bo + e.dicke / 2), X(W - P) - 1, Y(Bo + e.dicke / 2));
      const h1 = Y(0) + 24;
      o += `<text x="${b / 2}" y="18" text-anchor="middle">${e.oben < 0 ? `${z(-e.oben, 1)} mm zu dick` : `Luft oben ${z(e.oben, 1)} mm`}</text><text x="${b / 2}" y="${h1}" text-anchor="middle">${e.seite < 0 ? `${z(-2 * e.seite, 1)} mm zu breit` : `Seitlich je ${z(e.seite, 1)} mm`}, zwischen den Pfosten ${z(T.licht_breite, 1)} mm</text>`;
      s.style.height = h1 + 10 + 'px'; s.innerHTML = o;
    }
    rechnen();
    let breite = 0;
    new ResizeObserver(() => { if ($('schnitt').clientWidth !== breite) { breite = $('schnitt').clientWidth; rechnen(); } }).observe($('schnitt'));

    // Druckteile
    const datei = t => [['stl', 'STL'], ['step', 'STEP']].filter(([k]) => t[k]).map(([k, n]) => `<a href="${h(t[k])}" download>${n}</a>`).join(' ');
    $('teile').innerHTML = D.teile.map(t => `<tr><td>${h(t.name)}${t.masse.some(Boolean) ? `<small>${t.masse.map(v => z(v)).join(' × ')} mm</small>` : ''}</td>
      <td class="r" data-l="Anzahl">${z(t.anzahl)}</td><td class="r" data-l="Je Stück">${z(t.gramm, 1)} g</td><td class="r" data-l="Zusammen">${z(t.gramm * t.anzahl)} g</td><td class="datei">${datei(t)}</td></tr>`).join('');
    $('summe').innerHTML = `<tr><td>Zusammen</td><td class="r" data-l="Anzahl">${z(stueck)}</td><td></td><td class="r" data-l="Gewicht">${z(gesamt)} g</td><td></td></tr>`;
    $('downloads').innerHTML = (D.dreimf ? `<a class="knopf" href="${h(D.dreimf)}" download>Alle Teile als 3MF</a>` : '') + `<p class="klein">${D.dreimf ? 'In der 3MF-Datei liegt jedes Teil einmal, die Stückzahl steht in der Liste. ' : ''}Gewichte sind aus dem Volumen geschätzt, ohne Brim. Gedruckt ist noch kein Teil, also zuerst den Probedruck machen. Modellstand ${new Date(D.modell_stand).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}.</p>`;
    $('druck').innerHTML = D.druck.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');          // kommt fertig maskiert aus bauen.py
    $('warnung').innerHTML = D.warnung.map(w => `<p>${w}</p>`).join('');
    $('anleitungliste').innerHTML = D.anleitung.map((a, i) => `<details${i === 0 ? ' open' : ''}><summary>${h(a.titel)}</summary><div>${a.html}</div></details>`).join('');

    // Kabel und Strom
    const K = D.kabel, W = K.weitere_etagen, liste = a => a.map(name).join(', '), cm = mm => z(mm / 10) + ' cm';
    $('kabeltext').textContent = `Jedes Ladekabel liegt hinter dem Turm als loser Ring auf dem Tisch und läuft dann außen an der Wand nach vorn. In der unteren Öse des Kabelhalters bleibt der Stecker hängen. Das Dock steht rechts, sein Kabel geht vorn rechts außen hoch und in die obere Öse. Umstecken heißt: Dock-Kabel an der einen Etage ausclippen, an der anderen einclippen und von Hand anstecken. Mit dem Ring soll ein Gerät auch mit vergessenem Ladekabel ganz herauskommen. Für ${K.reserve.gilt_nicht_fuer.map(name).join(' und ')} gilt das nicht: Dort steckt der Stecker seitlich.`;
    $('netzteile').innerHTML = K.netzteile.liste.map(n => `<div><h3>${n.id === 'C' ? '' : `Netzteil ${h(n.id)}: `}${h(n.name)}</h3><p class="zahl">${z(n.summe_w)} W</p><p>${h(liste(n.geraete))}</p><p>${h(n.klasse)}</p></div>`).join('');
    $('netzteilhinweis').textContent = `${K.netzteile.warum_getrennt} Standort: ${K.netzteile.platz}`;
    const kaufen = v => typeof v === 'number' ? z(v, 1) + ' m' : h(v);
    $('kabelplan').innerHTML = K.ladekabel.map(k => `<tr><td>${h(k.name)}<small>Etage ${k.etage}, ${k.wand}</small></td><td data-l="Anschluss" class="breit">${h(k.anschluss)}</td><td class="r" data-l="Weg">${cm(k.summe_mm)}</td><td class="r" data-l="Reserve">${cm(k.reserve_mm)}</td><td class="r" data-l="Zusammen">${cm(k.mit_auszugreserve_mm)}</td><td class="r" data-l="Kaufen">${kaufen(k.kaufen_m)}</td></tr>`).join('')
      + `<tr><td>Dock-Kabel<small>wandert</small></td><td data-l="Anschluss" class="breit">${h(K.dock.annahme)}</td><td class="r" data-l="Weg">${cm(K.dock.summe_mm)}</td><td class="r" data-l="Reserve">${cm(K.dock.mit_auszugreserve_mm - K.dock.summe_mm)}</td><td class="r" data-l="Zusammen">${cm(K.dock.mit_auszugreserve_mm)}</td><td class="r" data-l="Kaufen">${kaufen(K.dock.kaufen_m)}</td></tr>`;
    const ziele = [...K.dock.ziele].sort((a, b) => a.mm - b.mm), nah = ziele[0], fern = ziele[ziele.length - 1], mehr = W.liste.length > 1 ? `${W.liste[0].etage} bis ${W.liste[W.liste.length - 1].etage}` : W.liste[0].etage;
    $('kabelmehr').innerHTML = `<div><h3>Weg des Dock-Kabels</h3><p>${h(`${cm(nah.mm)} bis ${name(nah.id)}, ${cm(fern.mm)} bis ${name(fern.id)}. Die Länge oben reicht rechnerisch bis Etage ${W.liste[W.liste.length - 1].etage}.`)}</p></div>
      <div><h3>Kabel für Etage ${mehr}</h3><p>${h(`Ein Ladekabel mit ${z(Math.max(...W.liste.map(e => e.ladekabel_m)), 1)} m reicht rechnerisch. ${W.leistung}`)}</p></div>`;
    $('kabelstand').textContent = `Alle Längen sind gerechnet, nicht gemessen. ${K.grundlage.geometrie} ${K.grundlage.netzteil}`;
    $('einkauf').innerHTML = D.einkauf.map(e => `<li><b>${h(e.was)}</b><em>${h(e.anzahl)}</em><br>${h(e.wofuer)}${e.worauf.length ? `<small>${e.worauf.map(w => h(gross(w))).join('. ')}.</small>` : ''}</li>`).join('');
    $('hinweise').innerHTML = K.alte_geraete.map(a => `<div><h3>${h(name(a.id))}: ${h(a.empfehlung)}</h3><p>${h(a.adapterkabel ? a.dafuer[0] + ' ' + a.adapterkabel.replace('UNBESTÄTIGT: ', '') : a.dafuer[0] + ' ' + a.dagegen[0])}</p><p>${h(a.probe)}</p></div>`).join('')
      + `<div><h3>Magnetische USB-C-Aufsätze: ${h(K.magnetstecker.empfehlung.replace(/\.$/, ''))}</h3><p>${K.magnetstecker.gruende.slice(0, 2).map(h).join(' ')}</p><p>Stattdessen: ${h(K.magnetstecker.stattdessen)}</p></div>`
      + `<div><h3>Was das Dock können muss</h3><p>${h(K.dock.kabel)}</p><p>${h(K.dock.laden)}</p></div>`;
    $('quellen').innerHTML = K.quellen.map(q => `<li><a href="${h(q.url)}">${h(q.wozu)}</a> (${h(q.art)})</li>`).join('');

    // Nachmessen und offene Punkte
    const guete = { h: 'Hersteller', t: 'Testberichte', s: 'geschätzt' };
    $('messliste').innerHTML = [...D.geraete].reverse().map(g => `<tr><td>${h(g.name)}<small>Etage ${g.etage}, ${g.modul}</small></td><td data-l="Angenommen">${z(g.lang, 1)} × ${z(g.kurz, 1)} × ${z(g.dicke, 1)} mm</td><td data-l="Quelle" class="${geschaetzt(g) ? 'warn' : ''}">${h(guete[g.guete] || g.guete)}</td><td data-l="Nachmessen" class="breit">${h(g.messen)}</td></tr>`).join('');
    $('offenliste').innerHTML = D.offen.map(o => `<div><h3>${h(o.titel)}</h3><p>${h(o.text)}</p></div>`).join('') + `<div><h3>Für die Kabel klären</h3><ul>${K.offen.map(o => `<li>${h(o)}</li>`).join('')}</ul></div>`;
  }
}
