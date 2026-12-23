// 3D-Ansicht des Racks. Koordinaten wie in konzept.md: x = Breite, y = Tiefe (vorn 0), z = oben, in mm.
window.Rack = (() => {
  const FARBEN = { traeger: '#d3d6d4', fuss: '#8f9694', schiene: '#6d7472', wanne: '#8f9694', halter: '#58bcc6', wange: '#58bcc6' };
  // Wohin jede Gruppe in der Explosionsansicht wandert
  const EXPLOSION = { traeger: [0, 0, 80], fuss: [0, 0, 36], schiene: [0, 0, 0], wanne: [0, 130, 0], halter: [0, -80, 80], wange: [0, 0, 215], geraet: [0, 0, 330] };
  const HUB = 200;           // so weit gleitet ein Gerät nach vorn
  const weich = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const teil = (t, a, b) => weich((t - a) / (b - a));

  // Wohin Deckel oder Display zeigt, folgt aus Portseite und Lage des Scharniers
  const deckelseite = g => (g.portseite === 'links') === (g.scharnier === 'unten') ? 'links' : 'rechts';

  function auspacken(n) {
    const roh = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
    const q = new Uint16Array(roh(n.v)), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = n.lo[i % 3] + q[i] * n.schritt[i % 3];
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(n.breit ? new Uint32Array(roh(n.i)) : new Uint16Array(roh(n.i)), 1));
    const kanten = n.dreiecke < 60000 ? new THREE.EdgesGeometry(geo, 28) : null;
    geo = geo.toNonIndexed();
    geo.computeVertexNormals();
    return { geo, kanten };
  }

  function holz() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const x = c.getContext('2d');
    let s = 7; const zufall = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r < 6; r++) {
      const h = 512 / 6;
      x.fillStyle = `hsl(${30 + zufall() * 4} ${46 + zufall() * 8}% ${50 + zufall() * 7}%)`;
      x.fillRect(0, r * h, 1024, h);
      for (let i = 0; i < 26; i++) {
        const y = r * h + zufall() * h, b = zufall() * 5;
        x.strokeStyle = `rgba(110,62,24,${0.05 + zufall() * 0.12})`; x.lineWidth = 0.6 + zufall() * 1.4;
        x.beginPath(); x.moveTo(0, y);
        x.bezierCurveTo(340, y + b, 680, y - b, 1024, y + b / 2); x.stroke();
      }
      x.fillStyle = 'rgba(70,38,12,.35)'; x.fillRect(0, r * h, 1024, 1.2);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
  }

  function rechteck(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function platte(w, h, d, r, farbe, rau = 0.55, metall = 0.15) {
    const b = Math.min(0.9, d / 4);
    const g = new THREE.ExtrudeGeometry(rechteck(w - 2 * b, h - 2 * b, r), { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, b);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall }));
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  const klotz = (w, h, d, farbe, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.6 }));
    m.position.set(x, y, z); m.castShadow = true; return m;
  };

  // Gerät in eigenen Achsen: x nach rechts, y zum Scharnier, z zum Deckel. Mitte im Ursprung.
  function geraet(g) {
    const o = new THREE.Group(), akku = g.akku || 0, kurz = g.kurz - akku, d = g.dicke, my = -akku / 2;
    const port = g.portseite === 'links' ? -1 : 1;
    const loch = (abstand, breite) => o.add(klotz(1.2, breite, Math.min(3.2, d * 0.4), '#07080a', port * (g.lang / 2 - 0.3), my + kurz / 2 - abstand, g.tablet ? 0 : -d * 0.18));
    if (g.tablet) {
      const k = platte(g.lang, kurz, d, 9, g.farbe, 0.4, 0.45); k.position.set(0, my, -d / 2); o.add(k);
      const s = platte(g.lang - 9, kurz - 9, 0.8, 6, '#0b0d10', 0.12, 0.2); s.position.set(0, my, d / 2 - 0.5); o.add(s);
    } else {
      const u = platte(g.lang, kurz, d * 0.6, 7, g.farbe); u.position.set(0, my, -d / 2); o.add(u);
      const l = platte(g.lang, kurz - 3, d * 0.37, 7, g.deckel || g.farbe, 0.42, 0.25); l.position.set(0, my - 1.5, d / 2 - d * 0.37); o.add(l);
      for (const x of [-0.3, 0.3]) o.add(klotz(46, 5, d * 0.5, '#17181b', x * g.lang, my + kurz / 2 - 1.5, 0));
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.add(klotz(26, 6, 1.4, '#0d0e10', x * (g.lang / 2 - 34), my + y * (kurz / 2 - 16), -d / 2 - 0.3));
      if (akku) { const a = platte(g.lang - 100, akku + 8, d * 0.62, 6, '#1c1d20'); a.position.set(-port * 30, kurz / 2 + my + akku / 2 - 4, -d / 2); o.add(a); }
      for (const a of [78, 96]) if (a < kurz - 30) loch(a, 13);
    }
    if (g.lade.kante) o.add(klotz(9, 1.4, 9, '#07080a', port * (g.lang / 2 - g.lade.ab_vorn), my + kurz / 2 - 0.2, -d * 0.18));
    else loch(g.lade.abstand, 9);
    if (g.dock && g.dock.abstand !== g.lade.abstand) loch(g.dock.abstand, 9);
    const xd = new THREE.Vector3(0, port === -1 ? 1 : -1, 0), yd = new THREE.Vector3(0, 0, g.scharnier === 'unten' ? -1 : 1);
    const zd = new THREE.Vector3().crossVectors(xd, yd);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xd, yd, zd));
    o.traverse(m => { m.userData.id = g.id; });
    return { o, zd };
  }

  function stecker(rund, farbe) {
    const o = new THREE.Group();
    const koerper = rund ? new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.6, 24, 18), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.6 })) : klotz(6.4, 24, 11.6, farbe);
    koerper.position.y = -14; koerper.castShadow = true;
    const spitze = rund ? new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 9, 18), new THREE.MeshStandardMaterial({ color: '#c9b05a', metalness: 0.8, roughness: 0.3 })) : klotz(2.6, 7, 8.4, '#c8ccd0');
    spitze.position.y = 1.5;
    o.add(koerper, spitze);
    return o;
  }

  function start(huelle, D, M, melden) {
    const A = D.aufbau, B = A.faecher * A.raster, T = A.tiefe;
    THREE.ColorManagement.legacyMode = false;   // Farbangaben als sRGB lesen, sonst wirkt alles ausgewaschen
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    huelle.prepend(renderer.domElement);
    const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(30, 1, 20, 6000);
    const pmrem = new THREE.PMREMGenerator(renderer);
    szene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    const sonne = new THREE.DirectionalLight('#fff3e2', 2.3);
    sonne.position.set(-330, 620, 420); sonne.castShadow = true;
    sonne.shadow.mapSize.set(2048, 2048); sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.6;
    Object.assign(sonne.shadow.camera, { left: -560, right: 560, top: 560, bottom: -560, near: 50, far: 1700 });
    szene.add(sonne);

    const welt = new THREE.Group();
    welt.rotation.x = -Math.PI / 2; welt.position.set(-B / 2, 0, T / 2);
    szene.add(welt);

    // Tisch mit Fachnummern
    const tisch = new THREE.Mesh(new THREE.BoxGeometry(B + 480, T + 460, 20), new THREE.MeshStandardMaterial({ map: holz(), roughness: 0.62 }));
    tisch.position.set(B / 2 + 25, T / 2 - 70, -10.2); tisch.receiveShadow = true; welt.add(tisch);
    for (let f = 1; f <= A.faecher; f++) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const x = c.getContext('2d'); x.fillStyle = '#4a2c10'; x.font = '700 74px "Avenir Next Condensed",Bahnschrift,"Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(f, 48, 52);
      const n = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      n.position.set((f - 0.5) * A.raster, -84, 0.3); welt.add(n);
    }

    // Druckteile
    const gruppen = {};
    const gruppe = n => gruppen[n] || (gruppen[n] = welt.add(new THREE.Group()).children[welt.children.length - 1]);
    const netze = {}, stoffe = {};
    const linie = new THREE.LineBasicMaterial({ color: '#1d2b2c', transparent: true, opacity: 0.34 });
    for (const k of M.szene) {
      const n = netze[k.netz] || (netze[k.netz] = auspacken(M.netze[k.netz]));
      const s = stoffe[k.gruppe] || (stoffe[k.gruppe] = new THREE.MeshStandardMaterial({ color: FARBEN[k.gruppe] || '#c9cccb', roughness: 0.58 }));
      const m = new THREE.Mesh(n.geo, s); m.castShadow = m.receiveShadow = true;
      if (n.kanten) m.add(new THREE.LineSegments(n.kanten, linie));
      m.position.fromArray(k.position); m.rotation.set(...k.rotation.map(v => v * Math.PI / 180), 'XYZ');
      gruppe(k.gruppe).add(m);
    }
    welt.updateMatrixWorld(true);
    // Netzteil und Dock als einfache Körper rechts
    const hinten = Math.max(...Object.values(D.kabelwege).map(w => w[0][1]));
    const technik = new THREE.Group(); welt.add(technik);
    technik.add(klotz(96, 52, 30, '#e8e9e7', B + 92, hinten - 14, 15), klotz(110, 74, 22, '#3b3f44', B + 124, 60, 11));

    // Geräte
    const geraete = {}, geraeteGruppe = gruppe('geraet');
    function einsetzen(e, g) {
      const { o, zd } = geraet(g);
      const x = g.x, unten = g.z, kurz = g.kurz - (g.akku || 0);
      const xp = x - (g.tablet ? 0 : zd.x * g.dicke * 0.18);
      e.halt.clear(); e.halt.add(o); e.halt.position.set(x, A.geraet_vorn_y + g.lang / 2, unten + g.kurz / 2);
      Object.assign(e, { g, x, yRuhe: e.halt.position.y, oben: unten + kurz,
        port: p => p.kante ? new THREE.Vector3(xp, A.geraet_vorn_y + p.ab_vorn, unten + (g.scharnier === 'oben' ? kurz : 0))
          : new THREE.Vector3(xp, A.geraet_vorn_y, unten + (g.scharnier === 'unten' ? p.abstand : kurz - p.abstand)) });
    }
    for (const g of D.geraete) {
      const e = geraete[g.id] = { halt: new THREE.Group(), raus: 0, ziel: 0, ein: 1 };
      einsetzen(e, g); geraeteGruppe.add(e.halt);
    }

    // Kabel
    const kabel = gruppe('kabel');
    const schwarz = new THREE.MeshStandardMaterial({ color: '#202327', roughness: 0.7 }), orange = new THREE.MeshStandardMaterial({ color: '#ff6a2b', roughness: 0.55 });
    const schlauch = (netz, punkte, r, n) => {
      netz.geometry.dispose();
      netz.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte, false, 'centripetal'), n, r, 8);
    };
    const neuesKabel = stoff => { const m = new THREE.Mesh(new THREE.BufferGeometry(), stoff); m.castShadow = true; kabel.add(m); return m; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    let nr = 0;
    for (const e of Object.values(geraete)) {
      if (!e.g.lade) continue;
      const weg = D.kabelwege[e.g.id].map(p => V(...p)), start = weg[0]; e.nr = nr++;
      e.oese = weg[weg.length - 1];
      e.weg = [V(B + 46, hinten - 4 - e.nr * 3, 12 + (e.nr % 2) * 6), V(Math.min(start.x + 34, B + 30), hinten + 2 + e.nr * 3, 16 + (e.nr % 3) * 5), ...weg];
      e.kabel = neuesKabel(schwarz);
      e.stecker = stecker(e.g.lade.typ !== 'USB-C', '#202327'); kabel.add(e.stecker);
    }
    const dockOese = e => V(e.oese.x, D.dock_oese_y, e.oese.z);
    const dockStart = dockOese(Object.values(geraete).filter(e => e.g.dock).reduce((a, e) => e.oese.x > a.oese.x ? e : a));
    const dock = { id: null, ziel: null, ort: dockStart.clone(), von: dockStart.clone(), nach: dockStart.clone(), p: 0, phase: 1, kabel: neuesKabel(orange), stecker: stecker(false, '#ff6a2b') };
    kabel.add(dock.stecker);

    // Ein Gerät mit nur einem USB-C-Port kann nicht zugleich am Ladekabel und am Dock hängen
    const einPort = g => !!g.dock && g.lade.typ === 'USB-C' && g.usbc !== 2;

    // Vom oberen Rand der Öse bis zum Stecker. q = 0: Der Stecker hängt aufrecht über der Öse, q = 1: Er steckt.
    function stecken(st, oese, po, vonOben, q) {
      const w = Math.PI / 2 - teil(q, 0, 0.5) * (vonOben ? Math.PI : Math.PI / 2), richtung = V(0, Math.cos(w), Math.sin(w));
      const vor = vonOben ? V(po.x, po.y, po.z + 34) : V(po.x, po.y - 34, po.z);
      const s = q >= 0.5 ? vor.lerp(po, teil(q, 0.5, 1)) : V(oese.x, oese.y, oese.z + 30).lerp(vor, teil(q, 0, 0.5));
      st.position.copy(s); st.rotation.x = w;
      const ende = s.clone().addScaledVector(richtung, -26), k = 0.6 * ende.distanceTo(oese) + 1;
      const b = new THREE.CubicBezierCurve3(oese, V(oese.x, oese.y, oese.z + k), ende.clone().addScaledVector(richtung, -k), ende);
      return [0.2, 0.4, 0.6, 0.8, 1].map(t => b.getPoint(t));
    }
    function kabelLegen() {
      for (const e of Object.values(geraete)) if (e.kabel)
        schlauch(e.kabel, [...e.weg, ...stecken(e.stecker, e.oese, e.port(e.g.lade), !!e.g.lade.kante, e.ein)], 2.1, 200);
      const o = dock.ort, e = geraete[dock.id], y = o.y;
      const spitze = stecken(dock.stecker, o, e && e.g.dock ? e.port(e.g.dock) : V(o.x, 0, o.z + 30), false, dock.p);
      schlauch(dock.kabel, [V(B + 72, 60, 11), V(B + 48, 40, 5), V(B + 34, -30, 3), V(Math.max(o.x + 60, B - 10), y - 14, 3), V(o.x + 20, y - 3, 5), V(o.x + 1, y, Math.min(24, o.z * 0.4)), V(o.x, y, o.z - 8), o, ...spitze], 2.7, 160);
    }

    // Ansicht
    const steuer = new THREE.OrbitControls(kamera, renderer.domElement);
    steuer.enablePan = false; steuer.maxPolarAngle = Math.PI * 0.495; steuer.rotateSpeed = 0.7; steuer.enableDamping = false;
    if (matchMedia('(pointer: coarse)').matches) renderer.domElement.style.touchAction = 'pan-y';
    // Das Mausrad soll die Seite scrollen, nicht das Bild zoomen. Zwei-Finger-Zoom (ctrl) bleibt.
    huelle.addEventListener('wheel', ev => { if (!ev.ctrlKey) ev.stopImmediatePropagation(); }, { capture: true, passive: true });
    const BLICKE = { schraeg: [-0.4, 0.5, 1], vorn: [0, 0.2, 1], oben: [0, 1, 0.12], hinten: [0.6, 0.55, -1] };
    let blick = 'schraeg', fahrt = null;
    const zielPunkt = () => V(26, 96 + 200 * zustand.eZiel, 30);
    const abstand = () => (276 + 215 * zustand.eZiel) / Math.sin(kamera.fov * Math.PI / 360) / Math.min(1.12, Math.max(0.52, kamera.aspect * 1.04));
    function fahren(sofort) {
      const nach = V(...BLICKE[blick]).normalize().multiplyScalar(abstand());
      steuer.minDistance = abstand() * 0.3; steuer.maxDistance = abstand() * 1.6;
      if (sofort || ruhig) { fahrt = null; steuer.target.copy(zielPunkt()); kamera.position.copy(steuer.target).add(nach); steuer.update(); }
      else fahrt = { t: 0, von: kamera.position.clone().sub(steuer.target), nach, zielVon: steuer.target.clone(), zielNach: zielPunkt() };
      anstossen();
    }

    // Zustand und Bewegung
    const zustand = { e: 0, eZiel: 0, geraete: true, kabel: true, wangen: true };
    let laeuft = false, letzte = 0, schmutzig = true;
    const zu = (v, ziel, schritt) => ruhig ? ziel : v < ziel ? Math.min(ziel, v + schritt) : Math.max(ziel, v - schritt);

    function schritt(dt) {
      let aktiv = false;
      for (const e of Object.values(geraete)) {
        const angedockt = dock.id === e.g.id && dock.p > 0;
        // Erst Stecker parken, dann gleiten; zurück in umgekehrter Reihenfolge
        const einZiel = e.ziel || e.raus > 0 || (einPort(e.g) && (dock.ziel === e.g.id || angedockt)) ? 0 : 1;
        const ein = zu(e.ein, einZiel, dt / 0.7);
        const frei = ein === 0 && !angedockt;
        const raus = e.ziel ? (frei ? zu(e.raus, 1, dt / 0.9) : e.raus) : zu(e.raus, 0, dt / 0.8);
        if (ein !== e.ein || raus !== e.raus) aktiv = true;
        e.ein = ein; e.raus = raus;
        e.halt.position.y = e.yRuhe - HUB * weich(raus);
      }
      if (dock.id !== dock.ziel) {                       // abziehen, dann in die Öse am neuen Fach
        aktiv = true;
        if (dock.p > 0) dock.p = zu(dock.p, 0, dt / 0.7);
        else { dock.id = dock.ziel; dock.phase = 0; dock.von.copy(dock.ort); }
      } else if (dock.phase < 1) {
        aktiv = true; dock.phase = zu(dock.phase, 1, dt / 0.8);
        dock.ort.lerpVectors(dock.von, dock.nach, weich(dock.phase));
        dock.ort.y -= 48 * Math.sin(Math.PI * dock.phase);          // nach vorn ausclippen, an den anderen Masten vorbei, einclippen
      } else if (dock.id) {
        const e = geraete[dock.id], bereit = e.raus === 0 && (!einPort(e.g) || e.ein === 0);
        const p = bereit ? zu(dock.p, 1, dt / 0.8) : dock.p;
        if (p !== dock.p || !bereit) aktiv = true;
        dock.p = p;
      }
      const ex = zu(zustand.e, zustand.eZiel, dt / 0.9);
      if (ex !== zustand.e) { aktiv = true; zustand.e = ex; }
      for (const [n, v] of Object.entries(EXPLOSION)) if (gruppen[n]) {
        const f = weich(zustand.e);
        gruppen[n].position.set(v[0] * f, v[1] * f, v[2] * f);
      }
      geraeteGruppe.visible = zustand.geraete;
      kabel.visible = technik.visible = zustand.kabel && zustand.e < 0.02;
      if (gruppen.wange) gruppen.wange.visible = zustand.wangen;
      if (fahrt) {
        aktiv = true; fahrt.t = Math.min(1, fahrt.t + dt / 0.9);
        const w = weich(fahrt.t), l = fahrt.von.length() + (fahrt.nach.length() - fahrt.von.length()) * w;
        steuer.target.lerpVectors(fahrt.zielVon, fahrt.zielNach, w);
        kamera.position.copy(fahrt.von).normalize().lerp(fahrt.nach.clone().normalize(), w).normalize().multiplyScalar(l).add(steuer.target);
        steuer.update();
        if (fahrt.t === 1) fahrt = null;
      }
      return aktiv;
    }
    function bild(jetzt) {
      const dt = Math.min(0.12, Math.max(0.001, (jetzt - letzte) / 1000 || 0.016)); letzte = jetzt;
      const aktiv = schritt(dt);
      if (aktiv || schmutzig) { kabelLegen(); schmutzig = false; }
      renderer.render(szene, kamera); schildSetzen();
      if (aktiv) requestAnimationFrame(bild); else { laeuft = false; melden('ruhe'); }
    }
    function anstossen() { schmutzig = true; if (!laeuft) { laeuft = true; letzte = performance.now(); requestAnimationFrame(bild); } }
    steuer.addEventListener('change', () => { if (!laeuft) { laeuft = true; letzte = performance.now(); requestAnimationFrame(bild); } });
    steuer.addEventListener('start', () => { fahrt = null; });

    // Namensschild und Auswahl
    const schild = huelle.querySelector('.schild');
    let gewaehlt = null, zeigt = null;
    function schildSetzen() {
      const e = geraete[zeigt || gewaehlt];
      if (!e || !zustand.geraete) { schild.hidden = true; return; }
      const p = V(0, -e.g.lang / 2 + 30, e.g.kurz / 2 + 14); e.halt.localToWorld(p).project(kamera);
      const b = huelle.clientWidth, h = huelle.clientHeight;
      schild.hidden = false; schild.textContent = e.g.name;
      schild.style.left = Math.max(70, Math.min(b - 70, (p.x + 1) / 2 * b)) + 'px';
      schild.style.top = Math.max(34, (1 - p.y) / 2 * h) + 'px';
    }
    const strahl = new THREE.Raycaster(), maus = new THREE.Vector2();
    function treffer(ev) {
      const r = renderer.domElement.getBoundingClientRect();
      maus.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2);
      strahl.setFromCamera(maus, kamera);
      const sicht = zustand.geraete ? strahl.intersectObject(geraeteGruppe, true) : [];
      return sicht.length ? sicht[0].object.userData.id : null;
    }
    let ab = null;
    renderer.domElement.addEventListener('pointerdown', ev => { ab = [ev.clientX, ev.clientY]; });
    renderer.domElement.addEventListener('pointerup', ev => {
      if (!ab || Math.hypot(ev.clientX - ab[0], ev.clientY - ab[1]) > 6) return;
      const id = treffer(ev); ab = null;
      if (id) api.ziehen(id);
    });
    renderer.domElement.addEventListener('pointermove', ev => {
      if (ev.buttons || ev.pointerType === 'touch') return;
      const id = treffer(ev); renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      if (id !== zeigt) { zeigt = id; schildSetzen(); }
    });
    renderer.domElement.addEventListener('pointerleave', () => { zeigt = null; schildSetzen(); });

    const beobachter = new ResizeObserver(() => {
      const b = huelle.clientWidth, h = huelle.clientHeight; if (!b || !h) return;
      renderer.setSize(b, h, false); kamera.aspect = b / h; kamera.updateProjectionMatrix(); fahren(true);
      kabelLegen(); renderer.render(szene, kamera); schildSetzen();   // sofort, sonst bleibt das Bild bis zum nächsten Takt leer
    });
    beobachter.observe(huelle);

    const api = {
      ziehen(id, raus) {
        const e = geraete[id]; e.ziel = (raus ?? !e.ziel) ? 1 : 0; gewaehlt = id;
        if (e.ziel && dock.ziel === id) { dock.ziel = null; dock.nach.copy(dock.ort); }   // das Dock-Kabel bleibt in der Öse
        melden('geraet'); anstossen();
      },
      andocken(id) {
        const e = geraete[id]; if (!e.g.dock) return;
        e.ziel = 0; gewaehlt = id;
        dock.ziel = dock.ziel === id ? null : id;
        dock.nach.copy(dock.ziel ? dockOese(e) : dock.ort);
        melden('dock'); anstossen();
      },
      // Andere Bauform desselben Geräts, etwa eine ProBook-Generation mit anderer Portseite
      variante(id, v) {
        const e = geraete[id]; if (dock.ziel === id) { dock.ziel = null; dock.nach.copy(dock.ort); }
        e.variante = v.id; e.ziel = 0; gewaehlt = id;
        const { id: _, name: __, ...neu } = v; einsetzen(e, { ...e.g, ...neu });
        melden('geraet'); anstossen();
      },
      geraet: id => geraete[id].g, varianteVon: id => geraete[id].variante,
      waehlen(id) { gewaehlt = id; melden('geraet'); anstossen(); },
      sicht(name, an) { if (name === 'explosion') { zustand.eZiel = an ? 1 : 0; fahren(); } else zustand[name] = an; anstossen(); },
      blick(n) { blick = n; fahren(); },
      zoom(f) { fahrt = null; const v = kamera.position.clone().sub(steuer.target); v.setLength(Math.max(steuer.minDistance, Math.min(steuer.maxDistance, v.length() * f))); kamera.position.copy(steuer.target).add(v); steuer.update(); anstossen(); },
      einPort: id => einPort(geraete[id].g), stand: () => ({ gewaehlt, dock: dock.ziel, dockSteckt: dock.p === 1, dockX: dock.ort.x, ziel: steuer.target.y, explosion: zustand.e, laeuft,
        geraete: Object.fromEntries(Object.entries(geraete).map(([k, e]) => [k, { raus: !!e.ziel, y: e.halt.position.y - e.yRuhe, laedt: e.ein === 1 }])) }),
      bildpunkt(id) { const e = geraete[id], p = V(0, -e.g.lang / 2 + 20, e.g.kurz / 2 - 12); e.halt.localToWorld(p).project(kamera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }
    };
    return api;
  }
  return { start, deckelseite };
})();
