// Kleine Spuren der letzten Bewohner, in beiden Spielarten sichtbar.
// Die Fotos entstehen aus zwei Ansichten desselben Hauses, vor dem ersten Einsatz.
import * as THREE from "three";

function paper(w, h, color) {
  const page = document.createElement("canvas");
  page.width = w; page.height = h;
  const g = page.getContext("2d");
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  const edge = g.createRadialGradient(w / 2, h / 3, 0, w / 2, h / 3, h * 0.79);
  edge.addColorStop(0.52, "#b8874500");
  edge.addColorStop(1, "#7840234d");
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9800; i++) {
    g.fillStyle = i % 2 ? "#72340518" : "#ffffee1e";
    g.fillRect((i * 47.89) % w, (i * 79.14) % h, 2.4, 1.8);
  }
  g.strokeStyle = "#5e412080"; g.lineWidth = 3;
  g.strokeRect(1, 1, w - 2, h - 2);
  return g;
}

function ink(g, text, x, y, size, angle = 0, color = "#272426") {
  g.save();
  g.translate(x, y); g.rotate(angle);
  g.font = 'bold ' + size + 'px "Bradley Hand", "Segoe Print", cursive';
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

// Ein kleiner Farbabzug im linearen Raum. Für Nachtaufnahmen wird das
// Negativ über die mittlere Helligkeit aufgehellt. Keine externen Bilder.
function print(renderer, scene, pos, point, fov, caption) {
  const w = 352, h = 260;
  const rt = new THREE.WebGLRenderTarget(w, h);
  const prev = renderer.getRenderTarget();
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.04, 90);
  camera.position.set(...pos); camera.lookAt(...point);
  const pixels = new Uint8Array(w * h * 4);
  try {
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
  } finally { renderer.setRenderTarget(prev); rt.dispose(); }
  const g = paper(384, 352, "#e4d9bd");
  const frame = g.createImageData(w, h);
  let sum = 0;
  for (let i = 1; i < pixels.length; i += 4) sum += pixels[i];
  const gain = Math.min(20, 44 / (sum / (w * h) + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4;
    const value = (pixels[s] + 2 * pixels[s + 1] + pixels[s + 2]) * 0.25 * gain;
    const v = 205 * Math.sqrt(value / (value + 84)) + 6 * Math.sin(s * 5.2);
    frame.data.set([v * 1.06 + 25, v + 18, v * 0.82 + 16, 255], d);
  }
  g.putImageData(frame, 16, 16);
  ink(g, caption, 33, 330, 39, -0.035);
  return g;
}

function note() {
  const g = paper(456, 520, "#f7e5ab");
  g.fillStyle = "#44587652";
  for (let y = 74; y < 520; y += 65) g.fillRect(0, y, 456, 2);
  g.fillStyle = "#cc473855"; g.fillRect(42, 0, 3, 520);
  ink(g, "Sam,", 48, 132, 62, -0.07);
  ink(g, "Keys on the hook.", 51, 194, 44, -0.035);
  ink(g, "I left you a ticket.", 52, 258, 44, -0.017);
  ink(g, "Last train", 56, 347, 65, -0.06, "#871d16");
  ink(g, "22:40", 89, 428, 89, -0.075, "#871d16");
  ink(g, "M.", 313, 474, 52, 0.08);
  g.fillStyle = "#c29f6a"; g.beginPath(); g.moveTo(0, 461); g.lineTo(59, 520); g.lineTo(0, 520); g.fill();
  return g;
}

function ticket() {
  const g = paper(680, 284, "#f3dbb1");
  g.fillStyle = "#a53525"; g.fillRect(0, 0, 680, 67);
  g.fillStyle = "#f8ecd5"; g.font = 'bold 42px monospace'; g.fillText("NORTH LINE", 23, 50);
  g.fillStyle = "#282225"; g.font = 'bold 48px monospace'; g.fillText("OAKFIELD", 23, 127);
  g.font = 'bold 79px monospace'; g.fillText("22:40", 23, 211);
  g.font = 'bold 32px monospace'; g.fillText("PL. 4", 312, 209);
  g.font = 'bold 25px monospace'; g.fillText("SINGLE   /   ADULT     07 11854", 23, 264);
  for (let i = 0; i < 280; i += 16) g.fillRect(512, i, 3, 8);
  for (let i = 0; i < 40; i++) g.fillRect(546 + (i % 3) * 5, 91 + i * 4, 104 - (i % 3) * 5, i % 3 + 1);
  return g;
}

function texture(g) {
  const t = new THREE.CanvasTexture(g.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function keepsakes(world, group) {
  const envMap = world.probeFor(group.position);
  return (geometry, color, x, y, z, tilt = 0, map = null, metalness = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, map, envMap, envMapIntensity: world.mode === "day" ? 2.45 : 1.15, roughness: metalness ? 0.43 : 0.86, metalness });
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(x, y, z); mesh.rotation.z = tilt;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
}

function wetPrints(root) {
  const c = document.createElement("canvas");
  c.width = 100; c.height = 192;
  const g = c.getContext("2d");
  g.fillStyle = "#1c1917";
  for (let i = 0; i < 12; i++) {
    if (i === 7 || i === 8) continue;
    const half = i > 8 ? 29 - (i - 10) ** 2 * 4 : 40 - (i - 3) ** 2 * 2;
    for (const sign of [-1, 1]) {
      g.beginPath(); g.moveTo(50 + sign * 2, 14 + i * 14);
      g.lineTo(50 + sign * half, 22 + i * 14); g.lineTo(50 + sign * half, 32 + i * 14);
      g.lineTo(50 + sign * 2, 24 + i * 14); g.fill();
    }
  }
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 500; i++) g.fillRect(50 + 49 * Math.sin(i * 42), i * 29.73 % 192, 4, 3);
  const map = texture(g), geo = new THREE.PlaneGeometry(0.17, 0.308);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.MeshBasicMaterial({ map, color: 0x170f08, transparent: true, opacity: 0.57 - i * 0.082, depthWrite: false });
    const foot = new THREE.Mesh(geo, m);
    foot.rotation.set(-Math.PI / 2, 0, i < 3 ? 0.21 : 0.77);
    foot.position.set(0.37 - i * 0.145 + (i % 2 ? -0.12 : 0.08), 0.007, -0.27 - i * 0.37);
    foot.renderOrder = 2; root.add(foot);
  }
}

export function decorateHouse(world, renderer) {
  if (!world.level.rooms?.some(r => r.name === "living") || !world.level.rooms.some(r => r.name === "kitchen")) return [];
  const porch = print(renderer, world.scene, [2.4, 1.46, 10.1], [0, 1.5, 0], 41, "Our first day");
  const room = print(renderer, world.scene, [-2.4, 1.5, -7.3], [-5.4, 1.25, -10.6], 58, "Check the fridge");
  function group(x, y, z, turn, name) {
    const root = new THREE.Group();
    root.name = name;
    root.position.set(x, y, z); root.rotation.y = turn;
    world.scene.add(root);
    return root;
  }
  const mantle = group(-2.29, 1.63, -5.616, 0, "mantel_photos");
  const photo = keepsakes(world, mantle);
  const pin = new THREE.SphereGeometry(0.014, 10, 8);
  for (const [g, x, y, z, angle] of [[porch, -0.174, 0.028, 0.004, 0.115], [room, 0.162, -0.02, 0.009, -0.092]]) {
    photo(new THREE.PlaneGeometry(0.365, 0.335), 0xffffff, x, y, z, angle, texture(g));
    photo(pin, 0xb42b12, x, y + 0.143, z + 0.005);
  }
  const cooler = group(-6.377, 1.46, -11.394, Math.PI / 2, "last_train");
  const fridge = keepsakes(world, cooler);
  fridge(new THREE.PlaneGeometry(0.323, 0.368), 0xffffff, 0, 0.01, 0, 0.074, texture(note()));
  fridge(new THREE.PlaneGeometry(0.329, 0.137), 0xffffff, -0.003, -0.347, 0.003, -0.091, texture(ticket()));
  const magnet = new THREE.CylinderGeometry(0.026, 0.026, 0.014, 14);
  for (const [x, y] of [[0.055, 0.166], [0.111, -0.302]]) fridge(magnet, 0xaa271b, x, y, 0.012).rotateX(Math.PI / 2);
  const keyring = group(0.858, 1.665, -1.04, -Math.PI / 2, "house_keys");
  const key = keepsakes(world, keyring);
  key(new THREE.TorusGeometry(0.038, 0.0035, 6, 24), 0x9c7d43, 0, -0.014, 0.002, 0, null, 0.8);
  key(new THREE.BoxGeometry(0.046, 0.104, 0.009), 0x8e291b, -0.025, -0.088, 0.007, -0.28);
  for (const dx of [0.002, 0.019]) {
    key(new THREE.TorusGeometry(0.014, 0.004, 6, 15), 0xbc9454, dx, -0.059, 0.016, 0, null, 0.75);
    key(new THREE.BoxGeometry(0.008, 0.069, 0.005), 0xbe9553, dx + 0.008, -0.106, 0.016, 0.22, null, 0.75);
    key(new THREE.BoxGeometry(0.016, 0.013, 0.006), 0xaa8951, dx + 0.019, -0.13, 0.016, 0.22, null, 0.75);
  }
  wetPrints(world.scene);
  return [
    { id: "prints", title: "Fireplace photos", room: "living", point: mantle.position, normal: new THREE.Vector3(0, 0, 1) },
    { id: "train", title: "Last train ticket", room: "kitchen", point: cooler.position.clone().setY(1.295), normal: new THREE.Vector3(1, 0, 0) },
  ];
}
