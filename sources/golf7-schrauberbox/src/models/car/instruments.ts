import * as THREE from 'three';
import { canvasTexture } from './util';

const TAU = Math.PI * 2;
const start = 0.37 * TAU;
const sweep = 0.76 * TAU;

/** The driver sees the same crank speed as the engine and sound simulation. */
export function instruments(root: THREE.Group) {
  function display(w: number, h: number, width: number, height: number) {
    const map = canvasTexture(w, h, () => {});
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    panel.rotation.y = Math.PI;
    const c = (map.image as HTMLCanvasElement).getContext('2d')!;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    return { panel, map, c };
  }

  const dash = display(768, 224, 0.235, 0.069);
  dash.panel.name = 'car.instruments';
  dash.panel.position.set(0.37, 0.899, 0.462);
  root.add(dash.panel);
  const radio = display(384, 256, 0.178, 0.12);
  radio.panel.position.set(0, 0, -0.024);
  radio.panel.rotation.x = -0.08;
  root.getObjectByName('car.radio')?.add(radio.panel);

  // The face is printed once. Only redraw the needles and the readout when the speed changes.
  const face = document.createElement('canvas');
  face.width = 768;
  face.height = 224;
  const f = face.getContext('2d')!;
  f.fillStyle = '#090c11';
  f.fillRect(0, 0, 768, 224);
  f.textAlign = 'center';
  f.textBaseline = 'middle';
  for (const [x, step, unit] of [[152, 1, '1/min × 1000'], [616, 40, 'km/h']] as const) {
    const bezel = f.createLinearGradient(0, 0, 0, 224);
    bezel.addColorStop(0, '#d7e5ef');
    bezel.addColorStop(0.45, '#434c59');
    bezel.addColorStop(1, '#aeb8bf');
    f.beginPath();
    f.arc(x, 112, 106, 0, TAU);
    f.strokeStyle = bezel;
    f.lineWidth = 6;
    f.stroke();
    for (let i = 0; i <= 30; i++) {
      const a = start + i / 30 * sweep;
      const dx = Math.cos(a), dy = Math.sin(a);
      const major = i % 5 === 0;
      const radius = major ? 78 : 89;
      f.strokeStyle = step === 1 && i >= 23 ? '#ff4a42' : '#f5f9ff';
      f.lineWidth = major ? 4 : 2;
      f.beginPath();
      f.moveTo(x + radius * dx, 112 + radius * dy);
      f.lineTo(x + 97 * dx, 112 + 97 * dy);
      f.stroke();
      if (major) {
        f.font = 'bold ' + (step === 1 ? '21' : '17') + 'px Arial';
        f.fillStyle = f.strokeStyle;
        f.fillText(String(i / 5 * step), x + 61 * dx, 112 + 61 * dy);
      }
    }
    f.fillStyle = '#b7c8d5';
    f.font = 'bold 13px Arial';
    f.fillText(unit, x, 178);
  }

  let powered = false;
  let last = -1;
  let elapsed = 0;
  function paint(rpm: number): void {
    last = rpm;
    const d = dash.c;
    d.drawImage(face, 0, 0);
    for (const x of [152, 616]) {
      const a = start + (x === 152 ? rpm / 6000 : 0) * sweep;
      d.save();
      d.translate(x, 112);
      d.rotate(a);
      d.fillStyle = '#ff342a';
      d.beginPath();
      d.moveTo(-14, -5);
      d.lineTo(96, 0);
      d.lineTo(-14, 5);
      d.fill();
      d.beginPath();
      d.arc(0, 0, 11, 0, TAU);
      d.fillStyle = '#808b95';
      d.fill();
      d.restore();
    }
    dash.panel.material.color.setScalar(powered ? 1 : 0.18);
    const r = radio.c;
    r.fillStyle = '#080e17';
    r.fillRect(0, 0, 384, 256);
    if (powered) {
      d.fillStyle = '#f6f9ff';
      d.font = 'bold 30px Arial';
      d.fillText('N', 384, 46);
      d.font = 'bold 48px Arial';
      d.fillText('0', 384, 113);
      d.font = '22px Arial';
      d.fillText('km/h', 384, 164);
      d.fillStyle = '#52b9ff';
      d.fillRect(286, 72, 196, 3);

      const shade = r.createLinearGradient(0, 0, 0, 256);
      shade.addColorStop(0, '#25384b');
      shade.addColorStop(1, '#060a10');
      r.fillStyle = shade;
      r.fillRect(0, 0, 384, 256);
      r.fillStyle = '#f5f9ff';
      r.font = 'bold 25px Arial';
      r.fillText('Motor', 62, 33);
      r.fillText('1.6 TDI', 312, 33);
      r.fillStyle = '#60c3ff';
      r.fillRect(20, 59, 344, 3);
      r.fillStyle = '#f6f9ff';
      r.font = 'bold 77px Arial';
      r.fillText(String(rpm), 192, 120);
      r.font = '25px Arial';
      r.fillText('U/min', 192, 176);
      for (let i = 0; i < 32; i++) {
        r.fillStyle = i < rpm / 5000 * 32 ? '#44c0ff' : '#344658';
        r.fillRect(17 + 11 * i, 210, 8, 24);
      }
    }
    dash.map.needsUpdate = radio.map.needsUpdate = true;
  }
  paint(0);
  return {
    power(on: boolean) {
      if (powered === on) return;
      powered = on;
      paint(0);
    },
    update(dt: number, rpm: number) {
      if (!powered) return;
      elapsed += dt;
      const speed = Math.round(rpm);
      if (speed === last || elapsed < 0.05) return;
      elapsed = 0;
      paint(speed);
    },
  };
}
