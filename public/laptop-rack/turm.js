// 3D-Ansicht des Turms. Koordinaten wie in konzept.md: x = Breite, y = Tiefe (vorn 0), z = oben, in mm.
window.Turm = (() => {
  const FARBEN = { schale: '#d3d6d4', riegel: '#58bcc6', kabelhalter: '#f58a4b', adapter: '#58bcc6', fuss: '#7d8583', kappe: '#f58a4b' };
  const HUB = 215;           // so weit gleitet ein Gerät nach vorn
  const SPALT = 34, OFFEN = 215;   // Explosion: Abstand zwischen den Etagen, Platz für die zerlegte Etage
  const FALL = 84, LUPF = 122;    // Aufsetzen: So hoch über dem Turm erscheint die neue Etage, so weit heben die Kappen ab
  const weich = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const teil = (t, a, b) => weich((t - a) / (b - a));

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

  // Gerät in eigenen Achsen: x nach rechts, y zum Scharnier, z zum Deckel. Mitte im Ursprung. Danach flach gedreht, Portseite nach vorn.
  function geraet(g) {
    const o = new THREE.Group(), akku = g.akku || 0, kurz = g.kurz - akku, d = g.dicke, my = -akku / 2;
    const port = g.portseite === 'links' ? -1 : 1, hoehe = g.port[2] - g.position[2] - g.fuss - d / 2;   // Ports sitzen so hoch wie im Modell
    const loch = (abstand, breite) => o.add(klotz(1.2, breite, Math.min(3.2, d * 0.4), '#07080a', port * (g.lang / 2 - 0.3), g.kurz / 2 - abstand, hoehe));
    if (g.tablet) {
      const k = platte(g.lang, kurz, d, 9, g.farbe, 0.4, 0.45); k.position.set(0, my, -d / 2); o.add(k);
      const s = platte(g.lang - 9, kurz - 9, 0.8, 6, '#0b0d10', 0.12, 0.2); s.position.set(0, my, d / 2 - 0.5); o.add(s);
    } else {
      const u = platte(g.lang, kurz, d * 0.6, 7, g.farbe); u.position.set(0, my, -d / 2); o.add(u);
      const l = platte(g.lang, kurz - 3, d * 0.37, 7, g.deckel || g.farbe, 0.42, 0.25); l.position.set(0, my - 1.5, d / 2 - d * 0.37); o.add(l);
      for (const x of [-0.3, 0.3]) o.add(klotz(46, 5, d * 0.5, '#17181b', x * g.lang, my + kurz / 2 - 1.5, 0));
      if (akku) { const a = platte(g.lang - 100, akku + 8, d * 0.62, 6, '#1c1d20'); a.position.set(-port * 30, kurz / 2 + my + akku / 2 - 4, -d / 2); o.add(a); }
      for (const a of [108, 128]) if (a < kurz - 30) loch(a, 13);
    }
    if (g.lade.kante) o.add(klotz(9, 1.4, 9, '#07080a', port * (g.lang / 2 - g.lade.ab_vorn), my + kurz / 2 - 0.2, -d * 0.1));
    else loch(g.lade.abstand, 9);
    if (g.dock && g.dock.abstand !== g.lade.abstand) loch(g.dock.abstand, 9);
    if (g.fuss) for (const x of [-1, 1]) for (const y of [-1, 1]) o.add(klotz(26, 8, g.fuss, '#111214', x * (g.lang / 2 - 40), my + y * (kurz / 2 - 24), -d / 2 - g.fuss / 2));
    o.rotation.z = port === -1 ? Math.PI / 2 : -Math.PI / 2;
    o.traverse(m => { m.userData.id = g.id; });
    return o;
  }

  function stecker(rund, farbe) {
    const o = new THREE.Group();
    const koerper = rund ? new THREE.Mesh(new THREE.CylinderGeometry(5.4, 4.6, 24, 18), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.6 })) : klotz(11.6, 24, 6.4, farbe);
    koerper.position.y = -14; koerper.castShadow = true;
    const spitze = rund ? new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 9, 18), new THREE.MeshStandardMaterial({ color: '#c9b05a', metalness: 0.8, roughness: 0.3 })) : klotz(8.4, 7, 2.6, '#c8ccd0');
    spitze.position.y = 1.5;
    o.add(koerper, spitze);
    return o;
  }

  function start(huelle, D, M, melden) {
    const T = D.turm, B = T.breite, YM = (T.rahmen_vorn + T.rahmen_hinten) / 2;
    THREE.ColorManagement.legacyMode = false;   // Farbangaben als sRGB lesen, sonst wirkt alles ausgewaschen
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    huelle.prepend(renderer.domElement);
    const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(26, 1, 20, 9000);
    const pmrem = new THREE.PMREMGenerator(renderer);
    szene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    const sonne = new THREE.DirectionalLight('#fff3e2', 2.2);
    sonne.castShadow = true; sonne.shadow.mapSize.set(2048, 2048); sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.6;
    szene.add(sonne, sonne.target);
    function licht(h) {                          // Schattenbereich wächst mit dem Turm
      const r = 330 + h * 0.6;
      sonne.target.position.set(0, h / 2, 0); sonne.position.set(420, h / 2 + 760, 620);
      Object.assign(sonne.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 50, far: 1500 + h * 1.6 }); sonne.shadow.camera.updateProjectionMatrix();
    }

    const welt = new THREE.Group();
    welt.rotation.x = -Math.PI / 2; welt.position.set(-B / 2, 0, YM);
    szene.add(welt);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const nachWelt = (x, y, z) => V(x - B / 2, z, YM - y);

    const tisch = new THREE.Mesh(new THREE.BoxGeometry(1000, 1060, 20), new THREE.MeshStandardMaterial({ map: holz(), roughness: 0.62 }));
    tisch.position.set(B / 2 + 20, YM - 50, -10.2); tisch.receiveShadow = true; welt.add(tisch);

    // Druckteile. Je Rolle ein Stoff, für eine einschwebende Etage eigene durchsichtige Kopien
    const netze = {}, stoffe = {}, linie = new THREE.LineBasicMaterial({ color: '#1d2b2c', transparent: true, opacity: 0.34 });
    const stoff = r => stoffe[r] || (stoffe[r] = new THREE.MeshStandardMaterial({ color: FARBEN[r] || '#c9cccb', roughness: 0.58 }));
    function stueck(k) {
      const n = netze[k.netz] || (netze[k.netz] = auspacken(M.netze[k.netz]));
      const m = new THREE.Mesh(n.geo, stoff(k.rolle)); m.castShadow = m.receiveShadow = true;
      if (n.kanten) m.add(new THREE.LineSegments(n.kanten, linie));
      m.position.fromArray(k.position); m.rotation.set(...k.rotation.map(v => v * Math.PI / 180), 'XYZ');
      n.geo.boundingBox || n.geo.computeBoundingBox(); m.updateMatrix();
      const c = n.geo.boundingBox.getCenter(V(0, 0, 0)).applyMatrix4(m.matrix), sx = Math.sign(c.x - B / 2) || 1, sy = Math.sign(c.y - YM) || 1;
      // Wohin das Teil wandert, wenn seine Etage zerlegt wird
      const weg = { schale: [sx * 62, 0, 0], riegel: [sx * 118, 0, 14], kabelhalter: [sx * 132, sy * 26, 30], adapter: [0, 0, 62] }[k.rolle] || [0, 0, 0];
      m.userData = { rolle: k.rolle, k, vornRechts: c.x > B / 2 && c.y < YM, vornLinks: c.x < B / 2 && c.y < YM, seite: sx, heim: m.position.clone(), dreh: m.rotation.clone(), weg: V(...weg) };
      return m;
    }

    // Etagen: jede ist eine eigene Gruppe, Ursprung auf ihrer Unterkante. p läuft beim Aufsetzen von 0 bis 1 durch dieselben
    // Handgriffe wie am echten Turm: Kappen ab, Modul drauf, Riegel rein, Kappen wieder drauf.
    const AB = 0.26, SITZT = 0.6, FEST = 0.82;
    const etagen = [], turm = new THREE.Group(), fuesse = new THREE.Group(), kappen = new THREE.Group();
    welt.add(turm, fuesse, kappen);
    M.fuesse.forEach(k => fuesse.add(stueck(k))); M.kappen.forEach(k => kappen.add(stueck(k)));
    const grund = T.etagen[0].z;
    function etage(modul, stuecke, extra) {
      const unter = etagen[etagen.length - 1];
      const e = { nr: etagen.length + 1, modul, extra, hoehe: D.module[modul].hoehe, z: unter ? unter.z + unter.hoehe : grund, p: extra ? 0 : 1, ziel: 1, zerlegt: 0, gruppe: new THREE.Group(), geraet: null };
      e.teile = stuecke.map(stueck); e.teile.forEach(m => e.gruppe.add(m));
      if (extra) {                               // eigene Stoffe zum Einblenden
        const eigen = {}; e.stoffe = [];
        e.gruppe.traverse(m => { if (!m.material) return; const s = eigen[m.material.uuid] || (eigen[m.material.uuid] = m.material.clone()); m.userData.fest = m.material; m.material = s; if (!e.stoffe.includes(s)) { s.userData.voll = s.opacity; s.transparent = true; e.stoffe.push(s); } });
        e.gruppe.visible = false;
      }
      nummer(e); etagen.push(e); turm.add(e.gruppe);
      return e;
    }
    // Etagennummer vorn auf dem linken und rechten Pfosten
    function nummer(e) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const x = c.getContext('2d'); x.fillStyle = '#17383f'; x.font = '700 82px "Avenir Next Condensed",Bahnschrift,"Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e.nr, 48, 52);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 10.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      m.rotation.x = Math.PI / 2; m.position.set(B - 5.5, T.rahmen_vorn - 0.3, e.hoehe - 9);
      const l = m.clone(); l.position.x = 5.5; e.schilder = [l, m]; e.gruppe.add(l, m);
    }
    for (const s of T.etagen) etage(s.modul, M.stuecke[s.nr], false);
    const zielEtagen = () => etagen.filter(e => e.ziel), oberkante = l => l.length ? l[l.length - 1].z + l[l.length - 1].hoehe : grund;

    // Netzteile hinter dem Turm, wo die Ladekabel beginnen, Dock rechts daneben, als einfache Körper
    const NETZ = [B / 2, Math.max(...Object.values(D.kabelwege).map(w => w[0][1])) + 62], DOCK = D.dock_platz;
    const technik = new THREE.Group(); welt.add(technik);
    technik.add(klotz(190, 60, 30, '#e8e9e7', NETZ[0], NETZ[1], 15), klotz(84, 116, 22, '#3b3f44', DOCK[0], DOCK[1], 11));

    // Geräte
    const geraete = {}, spiegel = g => g.portseite !== g.portseite_modell;
    const drehx = (p, g) => spiegel(g) ? [B - p[0], p[1], p[2]] : p;
    function einsetzen(e, g) {
      const o = geraet(g), [x, y, z] = g.position, [gx, gy] = g.groesse, et = etagen[g.etage - 1];
      const px = spiegel(g) ? B - x - gx : x;
      e.halt.clear(); e.halt.add(o); o.position.set(gx / 2, gy / 2, g.fuss + g.dicke / 2); e.halt.position.set(px, y, z - et.z);
      // Andere Portseite: Kabelhalter, Riegel und Adapter dieser Etage sitzen gespiegelt. Das Dock-Kabel kommt trotzdem von
      // rechts, vorn rechts steckt dann ein weiterer Kabelhalter statt des Riegels.
      const s = spiegel(g), v = s ? -1 : 1, vorlage = et.teile.find(m => m.userData.rolle === 'kabelhalter' && m.userData.vornRechts);
      if (s && !et.dockhalter && vorlage) { et.dockhalter = stueck(vorlage.userData.k); et.teile.push(et.dockhalter); et.gruppe.add(et.dockhalter); }
      if (et.dockhalter) { et.dockhalter.visible = s; et.teile.forEach(m => { if (m.userData.rolle === 'riegel' && m.userData.vornLinks) m.visible = !s; }); }
      for (const m of et.teile) if (m.userData.rolle !== 'schale' && m !== et.dockhalter) { const d = m.userData.dreh; m.scale.x = v; m.rotation.set(d.x, v * d.y, v * d.z); m.userData.spiegel = s; }
      Object.assign(e, { g, et, heim: e.halt.position.clone(), port: V(...drehx(g.port, g)), dockPort: g.dock ? V(...drehx(g.dockport, g)) : null, links: g.portseite === 'links' });
    }
    for (const g of D.geraete) {
      const e = geraete[g.id] = { halt: new THREE.Group(), raus: 0, ziel: 0, ein: 1 };
      e.halt.userData.geraet = true; etagen[g.etage - 1].gruppe.add(e.halt); etagen[g.etage - 1].geraet = g.id; einsetzen(e, g);
    }

    // Kabel
    const kabel = new THREE.Group(); welt.add(kabel);
    const schwarz = new THREE.MeshStandardMaterial({ color: '#202327', roughness: 0.7 }), orange = new THREE.MeshStandardMaterial({ color: '#ff5a14', roughness: 0.5 });
    const schlauch = (netz, punkte, r, n) => {
      netz.geometry.dispose();
      netz.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte, false, 'centripetal'), n, r, 8);
    };
    const neuesKabel = s => { const m = new THREE.Mesh(new THREE.BufferGeometry(), s); m.castShadow = true; kabel.add(m); return m; };
    // Kabelweg bis zur vorderen Öse, bei gedrehtem Gerät auf der anderen Turmseite
    const ladeweg = (e, i) => {
      const w = D.kabelwege[e.g.id].map(p => V(...drehx(p, e.g)));
      const s = e.links ? -1 : 1; return [V(NETZ[0] + s * 94, NETZ[1] - 18 + i * 5, 12), V(w[0].x - s * 34, w[0].y + 46, 4 + i), ...w];
    };
    Object.values(geraete).forEach((e, i) => {
      e.i = i; e.weg = ladeweg(e, i); e.kabel = neuesKabel(schwarz);
      e.stecker = stecker(e.g.lade.typ !== 'USB-C', '#202327'); kabel.add(e.stecker);
    });
    // Dock-Wege haben alle gleich viele Punkte, damit das Kabel von einem zum anderen wandern kann
    const N = 110;
    const dockweg = e => new THREE.CatmullRomCurve3(D.dockwege[e.g.id].map(p => V(...p)), false, 'centripetal').getSpacedPoints(N);
    const erst = geraete[D.dock_am_start] || Object.values(geraete).find(e => e.g.dock);
    const dock = { id: null, ziel: null, weg: dockweg(erst), p: 0, phase: 1, kabel: neuesKabel(orange), stecker: stecker(false, '#ff5a14') };
    dock.von = dock.nach = dock.weg; kabel.add(dock.stecker);

    // Ein Gerät mit nur einem USB-C-Port kann nicht zugleich am Ladekabel und am Dock hängen
    const einPort = g => !!g.dock && g.lade.typ === 'USB-C' && g.usbc !== 2;

    // Von der Öse bis zum Stecker. q = 0: Der Stecker hängt vor der Öse und zeigt nach vorn, q = 1: Er steckt im Port.
    function stecken(st, oese, po, links, seitlich, q) {
      const w = -Math.PI / 2 + (links ? 1 : -1) * (seitlich ? 0.5 : 1) * Math.PI * teil(q, 0, 0.5), richtung = V(Math.cos(w), Math.sin(w), 0);
      const vor = seitlich ? V(po.x + (links ? -34 : 34), po.y, po.z) : V(po.x, po.y - 34, po.z);
      const t = teil(q, 0, 0.5), s = q >= 0.5 ? vor.lerp(po, teil(q, 0.5, 1)) : V(oese.x, oese.y - 30, oese.z).lerp(vor, t);
      if (seitlich && q < 0.5) s.x += (links ? -1 : 1) * 26 * Math.sin(Math.PI * t);     // außen am Pfosten vorbei
      st.position.copy(s); st.rotation.z = w - Math.PI / 2;
      const ende = s.clone().addScaledVector(richtung, -26), k = Math.min(60, 0.55 * ende.distanceTo(oese) + 1);
      const b = new THREE.CubicBezierCurve3(oese, V(oese.x, oese.y - k, oese.z), ende.clone().addScaledVector(richtung, -k), ende);
      return [0.2, 0.4, 0.6, 0.8, 1].map(t => b.getPoint(t));
    }
    function kabelLegen() {
      for (const e of Object.values(geraete)) {
        const stand = e.ein + '|' + e.variante; if (e.gelegt === stand) continue; e.gelegt = stand;
        schlauch(e.kabel, [...e.weg, ...stecken(e.stecker, e.weg[e.weg.length - 1], e.port, e.links, !!e.g.lade.kante, e.ein)], 2.1, 260);
      }
      const o = dock.weg[N], e = geraete[dock.id];
      const spitze = stecken(dock.stecker, o, e && e.g.dock ? e.dockPort : V(o.x, 0, o.z), false, false, dock.p);          // kommt immer von rechts
      schlauch(dock.kabel, [...dock.weg, ...spitze], 2.7, 170);
    }

    // Ansicht. Der Abstand wird aus dem Quader berechnet, der ins Bild soll, damit auch ein sehr hoher Turm ganz zu sehen ist.
    const steuer = new THREE.OrbitControls(kamera, renderer.domElement);
    steuer.enablePan = false; steuer.maxPolarAngle = Math.PI * 0.495; steuer.rotateSpeed = 0.7; steuer.enableDamping = false;
    if (matchMedia('(pointer: coarse)').matches) renderer.domElement.style.touchAction = 'pan-y';
    // Das Mausrad soll die Seite scrollen, nicht das Bild zoomen. Zwei-Finger-Zoom (ctrl) bleibt.
    huelle.addEventListener('wheel', ev => { if (!ev.ctrlKey) ev.stopImmediatePropagation(); }, { capture: true, passive: true });
    const BLICKE = { schraeg: [0.62, 0.42, 1], vorn: [0, 0.12, 1], oben: [0, 1, 0.1], hinten: [-0.7, 0.45, -1] };
    const zustand = { e: 0, eZiel: 0, geraete: true, kabel: true, adapter: true };
    let fahrt = null, vonHand = false;
    const zerlegteEtage = () => { const g = gewaehlt && geraete[gewaehlt]; return g ? g.et : etagen.filter(e => e.geraet).pop(); };
    function rahmen() {
      const l = etagen, baut = l.some(e => e.p !== e.ziel), h = oberkante(baut ? l : zielEtagen()) + (baut ? LUPF + 16 : 14) + (zustand.eZiel ? SPALT * (l.length + 1) + OFFEN : 0), breit = zustand.eZiel ? 150 : 24;
      return { mitte: nachWelt(B / 2, YM - 10, h / 2), ecken: [-breit, B + breit].flatMap(x => [-46, T.tief_hinten].flatMap(y => [0, h].map(z => nachWelt(x, y, z)))), h };
    }
    function abstand(richtung, r) {
      const vor = richtung.clone().normalize(), rechts = V(0, 1, 0).cross(vor).normalize(), hoch = vor.clone().cross(rechts);
      const tan = Math.tan(kamera.fov * Math.PI / 360), ty = tan * (1 - RAND() / renderer.domElement.clientHeight), tx = tan * kamera.aspect; let d = 0;
      for (const p of r.ecken) { const q = p.clone().sub(r.mitte), t = q.dot(vor); d = Math.max(d, t + Math.abs(q.dot(hoch)) / ty, t + Math.abs(q.dot(rechts)) / tx); }
      return d * 1.05;
    }
    const RAND = () => huelle.clientWidth > 620 ? 56 : 0;      // unten liegt die Knopfleiste über dem Bild
    function fahren(blick, sofort) {
      const r = rahmen(), richtung = blick ? V(...BLICKE[blick]) : kamera.position.clone().sub(steuer.target), d = abstand(richtung, r);
      const nach = richtung.normalize().multiplyScalar(d);
      steuer.minDistance = d * 0.25; steuer.maxDistance = d * 1.6; licht(r.h);
      if (sofort || ruhig) { fahrt = null; steuer.target.copy(r.mitte); kamera.position.copy(r.mitte).add(nach); steuer.update(); }
      else fahrt = { t: 0, von: kamera.position.clone().sub(steuer.target), nach, zielVon: steuer.target.clone(), zielNach: r.mitte };
      anstossen();
    }

    // Bewegung
    let laeuft = false, letzte = 0, schmutzig = true, baute = false, handgriff = 0, kappenZ = oberkante(etagen);
    const zu = (v, ziel, schritt) => ruhig ? ziel : v < ziel ? Math.min(ziel, v + schritt) : Math.max(ziel, v - schritt);

    function etagenBewegen(dt) {
      let aktiv = false;
      // Immer nur eine Etage auf einmal: unten beginnend aufsetzen, von oben abnehmen. Bei mehreren Klicks geht es schneller.
      const offen = etagen.filter(e => e.p !== e.ziel), jetzt = offen.some(e => !e.ziel) ? offen.filter(e => !e.ziel).pop() : offen[0];
      if (jetzt) { aktiv = true; jetzt.p = zu(jetzt.p, jetzt.ziel, dt * (0.05 + 0.3 * offen.length)); }
      const f = weich(zustand.e), welche = zerlegteEtage(); let platz = 0;
      for (const e of etagen) {
        const zr = zu(e.zerlegt, e === welche && zustand.eZiel ? 1 : 0, dt / 0.6); if (zr !== e.zerlegt) { e.zerlegt = zr; aktiv = true; }
        const a = f * weich(e.zerlegt);
        e.gruppe.visible = e.p > 0.02;
        e.gruppe.position.z = e.z + FALL * (1 - teil(e.p, AB, SITZT)) + f * SPALT * e.nr + platz;
        platz += OFFEN * a;
        for (const m of e.teile) { m.position.copy(m.userData.heim); if (m.userData.spiegel) m.position.x = B - m.position.x; const w = m.userData.weg; m.position.x += (m.userData.spiegel ? -1 : 1) * w.x * a; m.position.y += w.y * a; m.position.z += w.z * a; if (e.p < 1 && m.userData.rolle === 'riegel') m.position.x += m.userData.seite * 78 * (1 - teil(e.p, SITZT, FEST)); if (m.userData.rolle === 'adapter') m.visible = zustand.adapter; }
        for (const m of e.schilder) m.visible = a < 0.02;
        e.auf = a;
        if (e.stoffe) {
          const s = teil(e.p, 0.1, 0.32); for (const m of e.stoffe) m.opacity = m.userData.voll * s;
          if (e.p === 1) { e.gruppe.traverse(m => { if (m.userData.fest) m.material = m.userData.fest; }); e.stoffe.forEach(m => m.dispose()); e.stoffe = null; }
        } else if (e.extra && e.p < 1) {         // wird abgenommen: wieder eigene Stoffe
          const eigen = new Map(); e.gruppe.traverse(m => { if (!m.userData.fest) return; if (!eigen.has(m.userData.fest)) { const s = m.userData.fest.clone(); s.userData.voll = s.opacity; s.transparent = true; eigen.set(m.userData.fest, s); } m.material = eigen.get(m.userData.fest); }); e.stoffe = [...eigen.values()];
        }
      }
      // Die Kappen heben ab, warten über der neuen Etage und setzen sich auf sie
      const sitzt = etagen.filter(e => e !== jetzt && e.p === 1), unten = oberkante(sitzt);
      kappenZ = !jetzt ? unten : jetzt.p < AB ? unten + (jetzt.hoehe + LUPF) * teil(jetzt.p, 0, AB) : unten + jetzt.hoehe + LUPF * (1 - teil(jetzt.p, FEST, 1));
      const griff = !jetzt || jetzt.p === jetzt.ziel ? 0 : jetzt.p < AB ? 1 : jetzt.p < SITZT ? 2 : jetzt.p < FEST ? 3 : jetzt.ziel ? 3 : 1;
      if (griff !== handgriff) { handgriff = griff; melden('handgriff'); }
      kappen.position.z = kappenZ + f * SPALT * (etagen.length + 1) + platz;
      for (let i = etagen.length - 1; i >= 0 && !etagen[i].ziel && etagen[i].p === 0; i--) { const e = etagen.pop(); turm.remove(e.gruppe); (e.stoffe || []).forEach(m => m.dispose()); }
      return aktiv;
    }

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
        e.halt.position.copy(e.heim); e.halt.position.y -= HUB * weich(raus); e.halt.visible = zustand.geraete;
      }
      if (dock.id !== dock.ziel) {                       // abziehen, dann zum Halter an der neuen Etage
        aktiv = true;
        if (dock.p > 0) dock.p = zu(dock.p, 0, dt / 0.7);
        else { dock.id = dock.ziel; dock.phase = dock.nach === dock.weg ? 1 : 0; dock.von = dock.weg; }
      } else if (dock.phase < 1) {
        aktiv = true; dock.phase = zu(dock.phase, 1, dt / 0.9);
        const w = weich(dock.phase), bogen = 70 * Math.sin(Math.PI * dock.phase);
        dock.weg = dock.von.map((p, i) => { const q = p.clone().lerp(dock.nach[i], w); q.y -= bogen * (i / N) ** 1.5; return q; });   // vorn ausclippen, vorbei, einclippen
        if (dock.phase === 1) dock.weg = dock.nach;
      } else if (dock.id) {
        const e = geraete[dock.id], bereit = e.raus === 0 && (!einPort(e.g) || e.ein === 0);
        const p = bereit ? zu(dock.p, 1, dt / 0.8) : dock.p;
        if (p !== dock.p || !bereit) aktiv = true;
        dock.p = p;
      }
      const ex = zu(zustand.e, zustand.eZiel, dt / 0.9);
      if (ex !== zustand.e) { aktiv = true; zustand.e = ex; }
      if (etagenBewegen(dt)) aktiv = true;
      const baut = etagen.some(e => e.p !== e.ziel);
      if (baute && !baut && !vonHand) { fahren(); aktiv = true; }                     // fertig gestapelt: wieder näher heran
      baute = baut;
      for (const e of Object.values(geraete)) e.halt.position.z += 122 * e.et.auf;
      kabel.visible = technik.visible = zustand.kabel && zustand.e < 0.02;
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
    steuer.addEventListener('start', () => { fahrt = null; vonHand = true; });

    // Namensschild und Auswahl
    const schild = huelle.querySelector('.schild');
    let gewaehlt = null, zeigt = null;
    const vornMitte = e => V(e.g.groesse[0] / 2, 6, e.g.groesse[2]);
    function schildSetzen() {
      const e = geraete[zeigt || gewaehlt];
      if (!e || !zustand.geraete) { schild.hidden = true; return; }
      const p = e.halt.localToWorld(vornMitte(e)).project(kamera), b = huelle.clientWidth, h = renderer.domElement.clientHeight;
      schild.hidden = false; schild.textContent = e.g.name;
      schild.style.left = Math.max(70, Math.min(b - 70, (p.x + 1) / 2 * b)) + 'px';
      schild.style.top = Math.max(34, (1 - p.y) / 2 * h - 6) + 'px';
    }
    const strahl = new THREE.Raycaster(), maus = new THREE.Vector2();
    function treffer(ev) {
      const r = renderer.domElement.getBoundingClientRect();
      maus.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2);
      strahl.setFromCamera(maus, kamera);
      const sicht = zustand.geraete ? strahl.intersectObjects(Object.values(geraete).map(e => e.halt), true) : [];
      return sicht.length ? sicht[0].object.userData.id : null;
    }
    let ab = null;
    renderer.domElement.addEventListener('pointerdown', ev => { ab = [ev.clientX, ev.clientY]; });
    renderer.domElement.addEventListener('pointerup', ev => {
      if (!ab || Math.hypot(ev.clientX - ab[0], ev.clientY - ab[1]) > 6) return;
      const id = treffer(ev); ab = null;
      if (id) zustand.eZiel ? api.waehlen(id) : api.ziehen(id);      // zerlegt wird umgeschaltet statt gezogen
    });
    renderer.domElement.addEventListener('pointermove', ev => {
      if (ev.buttons || ev.pointerType === 'touch') return;
      const id = treffer(ev); renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      if (id !== zeigt) { zeigt = id; schildSetzen(); }
    });
    renderer.domElement.addEventListener('pointerleave', () => { zeigt = null; schildSetzen(); });

    let schraeg = true;
    const beobachter = new ResizeObserver(() => {
      const b = huelle.clientWidth, h = renderer.domElement.clientHeight; if (!b || !h) return;
      renderer.setSize(b, h, false); kamera.aspect = b / h;
      kamera.setViewOffset(b, h, 0, RAND() / 2, b, h);
      kamera.updateProjectionMatrix(); fahren(schraeg ? 'schraeg' : null, true); schraeg = false;
      schritt(0.001); kabelLegen(); renderer.render(szene, kamera); schildSetzen();   // sofort, sonst bleibt das Bild bis zum nächsten Takt leer
    });
    beobachter.observe(renderer.domElement);

    const api = {
      ziehen(id, raus) {
        const e = geraete[id]; e.ziel = (raus ?? !e.ziel) ? 1 : 0; gewaehlt = id;
        if (e.ziel && dock.ziel === id) { dock.ziel = null; dock.nach = dock.weg; }   // das Dock-Kabel bleibt im Halter
        melden('geraet'); anstossen();
      },
      andocken(id) {
        const e = geraete[id]; if (!e.g.dock) return;
        e.ziel = 0; gewaehlt = id;
        dock.ziel = dock.ziel === id ? null : id;
        dock.nach = dock.ziel ? dockweg(e) : dock.weg;
        melden('dock'); anstossen();
      },
      // Andere Bauform desselben Geräts, etwa eine ProBook-Generation mit anderer Portseite
      variante(id, v) {
        const e = geraete[id]; if (dock.ziel === id) { dock.ziel = null; dock.nach = dock.weg; }
        e.variante = v.id; e.ziel = 0; gewaehlt = id;
        const { id: _, name: __, ...neu } = v; einsetzen(e, { ...e.g, ...neu }); e.weg = ladeweg(e, e.i);
        melden('geraet'); anstossen();
      },
      // Eine leere Etage oben aufsetzen oder die oberste zusätzliche wieder abnehmen
      aufsetzen(modul) {
        for (const e of etagen.filter(e => !e.ziel)) turm.remove(e.gruppe);      // läuft noch ein Abnehmen, ist es damit sofort fertig
        etagen.splice(0, etagen.length, ...zielEtagen());
        if (etagen.length >= D.etagen_max) return;
        vonHand = false; etage(modul, M.module[modul], true); fahren(); melden('etage');
      },
      abnehmen() {
        const e = zielEtagen().filter(e => e.extra).pop(); if (!e) return;
        vonHand = false; e.ziel = 0; fahren(); melden('etage');
      },
      geraet: id => geraete[id].g, varianteVon: id => geraete[id].variante,
      waehlen(id) { gewaehlt = id; melden('geraet'); anstossen(); },
      sicht(name, an) { if (name === 'explosion') { zustand.eZiel = an ? 1 : 0; fahren(); } else zustand[name] = an; anstossen(); },
      blick(n) { fahren(n); },
      zoom(f) { fahrt = null; const v = kamera.position.clone().sub(steuer.target); v.setLength(Math.max(steuer.minDistance, Math.min(steuer.maxDistance, v.length() * f))); kamera.position.copy(steuer.target).add(v); steuer.update(); anstossen(); },
      einPort: id => einPort(geraete[id].g),
      stand: () => ({ gewaehlt, dock: dock.ziel, dockSteckt: dock.p === 1, dockOese: dock.weg[N].toArray().map(Math.round), explosion: zustand.e, laeuft, handgriff,
        etagen: zielEtagen().map(({ nr, modul, extra, geraet, z, hoehe }) => ({ nr, modul, extra, geraet, z, hoehe })), hoehe: oberkante(zielEtagen()), sichtbar: etagen.length, kappen: kappen.position.z,
        zerlegt: etagen.filter(e => e.zerlegt === 1).map(e => e.nr),
        geraete: Object.fromEntries(Object.entries(geraete).map(([k, e]) => [k, { raus: !!e.ziel, y: e.halt.position.y - e.heim.y, laedt: e.ein === 1 }])) }),
      bildpunkt(id) { const e = geraete[id], p = e.halt.localToWorld(V(e.g.groesse[0] / 2, 0, e.g.groesse[2] / 2)).project(kamera), r = renderer.domElement.getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }
    };
    return api;
  }
  return { start };
})();
