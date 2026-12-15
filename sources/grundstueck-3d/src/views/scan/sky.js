// Hintergründe und Umgebungslicht der Scan-Ansicht.
import * as THREE from 'three';

// Senkrechter Farbverlauf als Bildschirmhintergrund
function gradient(stops) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkies(background) {
  const site = Array.isArray(background)
    ? gradient(background.map((c, i) => [i / Math.max(1, background.length - 1), c]))
    : background ? new THREE.Color(background)
      : gradient([[0, '#a8bfd0'], [0.42, '#dbe3e2'], [0.62, '#e4e2d8'], [1, '#cfcabc']]);
  // ohne Umgebung: ruhiges Papierweiß der Oberfläche
  const studio = gradient([[0, '#d9dcd6'], [0.5, '#f1eee6'], [1, '#e2ddd1']]);
  return { site, studio, dispose() { site.dispose?.(); studio.dispose(); } };
}

// Kleiner Himmel mit Boden und Sonnenschein für das Umgebungslicht und die Spiegelungen in
// Glas, Zink und Putz. Farben wie im Modell (views/model/render-rig.js), damit das Haus gleich aussieht.
export function createEnvironment(renderer, sunDirection) {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(40, 48, 24);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color().setRGB(0.5, 0.66, 0.92), horizon = new THREE.Color().setRGB(0.98, 0.93, 0.85);
  const soil = new THREE.Color().setRGB(0.3, 0.27, 0.21), soilDeep = new THREE.Color().setRGB(0.42, 0.36, 0.28);
  const trees = new THREE.Color().setRGB(0.12, 0.13, 0.1);
  const c = new THREE.Color(), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const smooth = THREE.MathUtils.smoothstep;
    if (d.y >= 0.1) c.copy(horizon).lerp(zenith, smooth(d.y, 0.02, 0.55));
    else if (d.y >= -0.02) c.copy(trees); // Silhouette von Bäumen und Dächern am Horizont
    else c.copy(soil).lerp(soilDeep, smooth(-d.y, 0, 0.8));
    const glow = Math.max(d.dot(sunDirection), 0) ** 24;
    colors.set([c.r + 1.5 * glow, c.g + 1.1 * glow, c.b + 0.7 * glow], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false });
  scene.add(new THREE.Mesh(geo, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0, 0.1, 100);
  pmrem.dispose();
  geo.dispose();
  material.dispose();
  return target;
}
