// S03 · prozedurale Texturen (Canvas) für Gemälde, Textwand-Schild, Fingerabdrücke,
// Schuhspuren und das liegengelassene Arbeitsblatt. Alles deterministisch, keine Dateien.

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

const SERIF = '"Instrument Serif", Georgia, serif';
const SANS = '"Inter Tight Variable", "Inter Tight", system-ui, sans-serif';

/** Gemälde: Stadtansicht in der Dämmerung, gedämpft (Elfenbein, Nachtblau). */
export function paintingCanvas() {
  const [c, g] = canvas(1024, 720);
  const r = rng(7);
  const sky = g.createLinearGradient(0, 0, 0, 470);
  sky.addColorStop(0, '#1a2540');
  sky.addColorStop(0.55, '#5a6680');
  sky.addColorStop(1, '#d9cfb8');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 720);
  // Wolkenbänder
  for (let i = 0; i < 34; i++) {
    g.fillStyle = `rgba(232,224,208,${0.04 + r() * 0.08})`;
    g.beginPath();
    g.ellipse(r() * 1024, 80 + r() * 280, 80 + r() * 220, 8 + r() * 18, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Mond
  g.fillStyle = 'rgba(244,239,230,0.85)';
  g.beginPath();
  g.arc(780, 150, 26, 0, Math.PI * 2);
  g.fill();
  // Hügel
  g.fillStyle = '#2c3550';
  g.beginPath();
  g.moveTo(0, 470);
  for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 430 + Math.sin(x * 0.006) * 30 + r() * 8);
  g.lineTo(1024, 720);
  g.lineTo(0, 720);
  g.fill();
  // Stadtsilhouette mit Türmen
  g.fillStyle = '#141b2e';
  let x = 30;
  while (x < 1000) {
    const w = 26 + r() * 46;
    const h = 40 + r() * 80;
    g.fillRect(x, 480 - h, w, h + 60);
    if (r() > 0.6) {
      g.beginPath();
      g.moveTo(x, 480 - h);
      g.lineTo(x + w / 2, 480 - h - 20 - r() * 30);
      g.lineTo(x + w, 480 - h);
      g.fill();
    }
    x += w + r() * 6;
  }
  // Kirchturm
  g.fillRect(470, 300, 36, 200);
  g.beginPath();
  g.moveTo(464, 300);
  g.lineTo(488, 210);
  g.lineTo(512, 300);
  g.fill();
  // Fensterlichter
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,225,90,${0.25 + r() * 0.5})`;
    g.fillRect(40 + r() * 950, 420 + r() * 70, 3, 4);
  }
  // Fluss
  const river = g.createLinearGradient(0, 540, 0, 720);
  river.addColorStop(0, '#3e4a66');
  river.addColorStop(1, '#0d1222');
  g.fillStyle = river;
  g.fillRect(0, 540, 1024, 180);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(232,224,208,${0.05 + r() * 0.12})`;
    g.fillRect(r() * 1024, 550 + r() * 160, 20 + r() * 60, 2);
  }
  // Firnis + Craquelé
  g.globalCompositeOperation = 'multiply';
  const v = g.createRadialGradient(512, 360, 200, 512, 360, 640);
  v.addColorStop(0, 'rgba(255,250,235,1)');
  v.addColorStop(1, 'rgba(150,140,120,1)');
  g.fillStyle = v;
  g.fillRect(0, 0, 1024, 720);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(10,12,20,0.12)';
  g.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    let px = r() * 1024;
    let py = r() * 720;
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      px += (r() - 0.5) * 40;
      py += (r() - 0.5) * 40;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  return c;
}

/** Museumsschild als Textwand: Titel + sehr viel kleine Schrift. */
export function labelCanvas() {
  const [c, g] = canvas(600, 820);
  const r = rng(11);
  g.fillStyle = '#ece4d3';
  g.fillRect(0, 0, 600, 820);
  g.fillStyle = '#1a1d26';
  g.font = `italic 44px ${SERIF}`;
  g.fillText('Stadtansicht bei Abend', 36, 74);
  g.font = `500 19px ${SANS}`;
  g.fillStyle = '#4a4e5a';
  g.fillText('Öl auf Leinwand · Inv.-Nr. 1907/112', 36, 108);
  g.fillStyle = '#1a1d26';
  g.fillRect(36, 128, 528, 2);
  // „Text“: Wortbalken in Zeilen, sehr eng
  let y = 156;
  while (y < 790) {
    let x = 36;
    const end = y > 760 ? 300 : 564;
    while (x < end) {
      const w = 8 + r() * 46;
      if (x + w > end) break;
      g.fillStyle = `rgba(26,29,38,${0.55 + r() * 0.3})`;
      g.fillRect(x, y, w, 7);
      x += w + 5;
    }
    y += r() > 0.93 ? 24 : 13;
  }
  return c;
}

/** Fingerabdrücke + Nasen-/Handyabdruck auf Glas (Alpha). */
export function fingerCanvas() {
  const [c, g] = canvas(512, 512);
  const r = rng(23);
  g.clearRect(0, 0, 512, 512);
  const print = (cx, cy, rx, ry, rot, a) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = 1.6;
    for (let k = 1; k < 9; k++) {
      g.beginPath();
      const j = 0.85 + r() * 0.3;
      g.ellipse(0, 0, (rx * k) / 9, ((ry * k) / 9) * j, 0, r() * 0.6, Math.PI * 2 - r() * 0.8);
      g.stroke();
    }
    g.restore();
  };
  // Cluster in Greifhöhe um die Kurbel (rechts unten) – viele Hände
  for (let i = 0; i < 26; i++) {
    print(250 + r() * 220, 250 + r() * 200, 12 + r() * 7, 17 + r() * 8, (r() - 0.5) * 1.2, 0.22 + r() * 0.35);
  }
  // ganze Handfläche
  g.fillStyle = 'rgba(255,255,255,0.10)';
  g.beginPath();
  g.ellipse(170, 330, 46, 52, 0.2, 0, Math.PI * 2);
  g.fill();
  for (let f = 0; f < 4; f++) {
    g.beginPath();
    g.ellipse(132 + f * 26, 262 - (f === 1 || f === 2 ? 14 : 0), 11, 30, -0.1 + f * 0.07, 0, Math.PI * 2);
    g.fill();
  }
  // Nasen-/Stirnabdruck weiter oben
  g.fillStyle = 'rgba(255,255,255,0.13)';
  g.beginPath();
  g.ellipse(330, 110, 28, 18, 0, 0, Math.PI * 2);
  g.fill();
  // Handy ans Glas gedrückt: abgerundetes Rechteck
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(84, 92, 74, 136, 14);
  g.stroke();
  return c;
}

/** Schuhspuren ringsum (Bodendecal, Alpha in Weiß, Farbe kommt vom Material). */
export function scuffCanvas() {
  const [c, g] = canvas(1024, 1024);
  const r = rng(31);
  g.clearRect(0, 0, 1024, 1024);
  for (let i = 0; i < 150; i++) {
    const ang = r() * Math.PI * 2;
    const rad = 170 + r() * 300;
    const x = 512 + Math.cos(ang) * rad * 1.45;
    const y = 512 + Math.sin(ang) * rad * 0.8;
    g.save();
    g.translate(Math.min(1000, Math.max(24, x)), y);
    g.rotate(ang + Math.PI / 2 + (r() - 0.5) * 1.4);
    g.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.25})`;
    // Sohle: Ballen + Absatz
    g.beginPath();
    g.ellipse(0, -14, 13, 20, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(0, 18, 10, 11, 0, 0, Math.PI * 2);
    g.fill();
    // Rillen
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 2;
    for (let k = -24; k < 0; k += 6) {
      g.beginPath();
      g.moveTo(-11, k);
      g.lineTo(11, k);
      g.stroke();
    }
    g.restore();
  }
  // Schleifspuren
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 40; i++) {
    g.lineWidth = 2 + r() * 5;
    g.beginPath();
    const a = r() * Math.PI * 2;
    const rr = 180 + r() * 220;
    g.arc(512, 512, rr, a, a + 0.15 + r() * 0.3);
    g.stroke();
  }
  return c;
}

/** Arbeitsblatt: nur Jahreszahl-Fragen, halb ausgefüllt, Kritzelei am Rand. */
export function sheetCanvas() {
  const [c, g] = canvas(600, 850);
  const r = rng(41);
  g.fillStyle = '#f1ebde';
  g.fillRect(0, 0, 600, 850);
  // Knickfalten
  g.fillStyle = 'rgba(0,0,0,0.05)';
  g.fillRect(0, 420, 600, 3);
  g.fillRect(296, 0, 2, 850);
  g.fillStyle = '#20232c';
  g.font = `700 34px ${SANS}`;
  g.fillText('Arbeitsblatt', 44, 74);
  g.font = `500 20px ${SANS}`;
  g.fillStyle = '#5a5e6a';
  g.fillText('Name: ______________   Klasse: ____', 44, 112);
  const qs = [
    'In welchem Jahr wurde das Museum eröffnet?',
    'Wann entstand die Stadtansicht?',
    'Aus welchem Jahr stammt das Grammophon?',
    'Wann wurde die Brücke gebaut?',
    'In welchem Jahr brannte das Rathaus?',
    'Wann kam die erste Straßenbahn?',
    'Aus welchem Jahr ist die Amphore?',
    'Wann lebte der Stifter?',
  ];
  let y = 172;
  g.font = `500 21px ${SANS}`;
  qs.forEach((q, i) => {
    g.fillStyle = '#20232c';
    g.fillText(`${i + 1}. ${q}`, 44, y);
    g.strokeStyle = '#8a8e99';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(70, y + 38);
    g.lineTo(250, y + 38);
    g.stroke();
    if (i < 3) {
      // Handschrift-Antwort
      g.strokeStyle = '#2a3c8a';
      g.lineWidth = 2.4;
      g.beginPath();
      let hx = 78;
      g.moveTo(hx, y + 30);
      for (let k = 0; k < 14; k++) {
        hx += 6 + r() * 4;
        g.lineTo(hx, y + 18 + r() * 14);
      }
      g.stroke();
    }
    y += 80;
  });
  // Kritzelei am Rand: kleines Grammophon (Trichter + Kurbel)
  g.strokeStyle = '#2a3c8a';
  g.lineWidth = 2.2;
  g.beginPath();
  g.rect(452, 690, 70, 40);
  g.moveTo(487, 690);
  g.lineTo(500, 650);
  g.quadraticCurveTo(520, 600, 560, 590);
  g.moveTo(500, 650);
  g.quadraticCurveTo(490, 610, 520, 584);
  g.moveTo(522, 710);
  g.lineTo(546, 710);
  g.lineTo(546, 724);
  g.stroke();
  g.beginPath();
  g.arc(540, 640, 4, 0, Math.PI * 2);
  g.stroke();
  // Pfeil + Fragezeichen
  g.font = `italic 30px ${SERIF}`;
  g.fillStyle = '#2a3c8a';
  g.fillText('wie klingt das?', 380, 790);
  return c;
}
