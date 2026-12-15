// Das neue Haus in der Scan-Ansicht: Modell am Platz, eigenes Sonnen- und Himmelslicht,
// Schlagschatten am Baukörper, Antippen und Höhenschnitt.
import * as THREE from 'three';
import { createHouseModel } from '../model/house/index.js';
import { createMaterials } from '../model/materials.js';
import { designServices } from '../../house/services.js';

// Richtung zur Sonne (Nachmittag, siehe ARCHITECTURE.md)
const H = THREE.MathUtils.degToRad(38);
export const SUN = new THREE.Vector3(0.45 * Math.cos(H), Math.sin(H), -0.89 * Math.cos(H)).normalize();

function serviceDesignFor(cfg, spec, placement) {
  const parcel = cfg.boundaries.find((b) => b.name === 'Flurstück 214');
  if (!parcel) return null;
  return designServices(spec, parcel.points.map(([x, , z]) => {
    const [u, v] = placement.transform.toLocalXZ(x, z);
    return [u + spec.footprint.length / 2, v + spec.footprint.width / 2];
  }));
}

// Weicher Kontaktschatten rund um den Sockel. Die Splats decken den Boden darunter zu und bringen ihr
// eigenes, anderes Licht mit – ohne die Abdunkelung am Fuß wirkt das Haus wie aufgeklebt. Er liegt als
// Band im Gelände und wird nach den Splats gezeichnet; das Haus davor verdeckt ihn wie gewohnt.
const CONTACT = { width: 1.4, alpha: 0.5, rings: [0, 0.12, 0.3, 0.55, 0.9, 1.4] };

function createContactShadow({ spec, ground }) {
  const hl = spec.footprint.length / 2, hw = spec.footprint.width / 2;
  // Umlauf um den Grundriss mit runden Ecken im Abstand d; jede Kette hat gleich viele Punkte
  const outline = (d) => {
    const out = [];
    const corner = (cx, cz, from) => {
      for (let i = 0; i <= 6; i++) {
        const a = from + (i / 6) * (Math.PI / 2);
        out.push([cx + d * Math.cos(a), cz + d * Math.sin(a)]);
      }
    };
    const edge = (x0, z0, x1, z1) => {
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
      for (let i = 1; i < n; i++) out.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
    };
    corner(hl, hw, 0); edge(hl, hw + d, -hl, hw + d);
    corner(-hl, hw, Math.PI / 2); edge(-hl - d, hw, -hl - d, -hw);
    corner(-hl, -hw, Math.PI); edge(-hl, -hw - d, hl, -hw - d);
    corner(hl, -hw, Math.PI * 1.5); edge(hl + d, -hw, hl + d, hw);
    return out;
  };
  const rings = CONTACT.rings.map(outline);
  const n = rings[0].length;
  const position = new Float32Array(rings.length * n * 3);
  const color = new Float32Array(rings.length * n * 4);
  const index = [];
  rings.forEach((ring, r) => {
    const fade = 1 - CONTACT.rings[r] / CONTACT.width;
    for (let i = 0; i < n; i++) color.set([1, 1, 1, CONTACT.alpha * fade * fade], (r * n + i) * 4);
    if (r === 0) return;
    for (let i = 0; i < n; i++) {
      const a = (r - 1) * n + i, b = (r - 1) * n + ((i + 1) % n), c = a + n, d = b + n;
      index.push(a, c, b, b, c, d);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 4));
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({
    color: '#181d2b', vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'scan-kontaktschatten';
  mesh.renderOrder = 1; // nach den Splats (SparkRenderer: 0)

  return {
    mesh,
    place(pl) {
      const cos = Math.cos(pl.rotationY), sin = Math.sin(pl.rotationY);
      rings.forEach((ring, r) => ring.forEach(([lx, lz], i) => {
        const x = pl.center[0] + lx * cos + lz * sin, z = pl.center[2] - lx * sin + lz * cos;
        // wie der Boden geglättet (ground-layer.js), knapp darüber
        let y = 0;
        for (const [ox, oz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
          const hit = ground.sample(x + ox, z + oz);
          y += (hit.error ? pl.terrain.minY : hit.y) / 5;
        }
        position.set([x, y + 0.02, z], (r * n + i) * 3);
      }));
      geometry.attributes.position.needsUpdate = true;
      geometry.computeBoundingSphere();
    },
    dispose() { geometry.dispose(); material.dispose(); mesh.removeFromParent(); },
  };
}

export function createHouseLayer({ scene, renderer, cfg, spec, placement, ground, quality }) {
  const materials = createMaterials({ anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), quality });
  let serviceDesign = null;
  try {
    serviceDesign = serviceDesignFor(cfg, spec, placement);
  } catch (err) {
    console.error('Leitungsentwurf nicht verfügbar:', err);
  }
  const model = createHouseModel({ spec, materials, quality, serviceDesign });
  const root = new THREE.Group();
  root.name = 'scan-haus';
  root.add(model.group);
  scene.add(root);
  const contact = createContactShadow({ spec, ground });
  scene.add(contact.mesh); // nicht unter root: weder antippbar noch Teil der Hausmaße

  // Sonne und Gegenlicht wie im Modell (render-rig.js); das Umgebungslicht kommt aus sky.js
  const sun = new THREE.DirectionalLight('#ffdfb4', 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality === 'low' ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0002;
  sun.shadow.radius = 3;
  sun.shadow.intensity = 0.92;
  // schwaches Gegenlicht ohne Schatten: die Schattenseiten behalten Form
  const fill = new THREE.DirectionalLight('#dde4f0', 0.55);
  fill.position.set(-0.75, 0.35, 0.6);
  scene.add(sun, sun.target, fill);

  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const viewDir = new THREE.Vector3();
  let targets = null;
  let current = placement;

  function changed() {
    targets = null;
    renderer.shadowMap.needsUpdate = true;
  }
  function markShadows() {
    root.traverse((o) => {
      if (!o.isMesh) return;
      const glass = Array.isArray(o.material) ? false : o.material.transparent;
      o.castShadow = !glass;
      o.receiveShadow = !glass;
    });
  }
  function setPlacement(pl) {
    current = pl;
    root.position.fromArray(pl.center);
    root.rotation.y = pl.rotationY;
    root.updateMatrixWorld(true);
    contact.place(pl);
    sun.target.position.set(pl.center[0], pl.center[1] + 2.5, pl.center[2]);
    sun.position.copy(sun.target.position).addScaledVector(SUN, 35);
    sun.target.updateMatrixWorld();
    const p = new THREE.Vector3();
    model.setGround((lx, lz) => {
      p.set(lx, 0, lz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, pl.rotationY);
      const r = ground.sample(pl.center[0] + p.x, pl.center[2] + p.z);
      return (r.error ? pl.terrain.minY : r.y) - pl.center[1];
    });
    markShadows();
    changed();
  }
  setPlacement(placement);

  const layer = {
    root,
    model,
    get visible() { return root.visible; },
    set visible(v) { if (root.visible !== v) { root.visible = contact.mesh.visible = v; changed(); } },
    setPlacement,
    apply({ level, furniture, services }) {
      model.setLevel(level);
      model.setFurniture(furniture);
      model.setServices(services);
      markShadows();
      changed();
    },
    // camera → Haus-lokale Richtung; true, wenn sich sichtbare Wände geändert haben (Puppenhaus)
    setViewDirection(camera) {
      viewDir.set(camera.position.x - current.center[0], 0, camera.position.z - current.center[2])
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, -current.rotationY);
      const did = model.setViewDirection(viewDir.x, viewDir.z);
      if (did) { markShadows(); changed(); }
      return did;
    },
    // nur sichtbare Netze antippen
    hit(ray) {
      if (!root.visible) return null;
      if (!targets) {
        root.updateMatrixWorld(true);
        targets = [];
        root.traverseVisible((o) => { if (o.isMesh) targets.push(o); });
      }
      raycaster.ray.copy(ray);
      raycaster.near = 0.05;
      return raycaster.intersectObjects(targets, false)[0] ?? null;
    },
    topAt(x, z, top) {
      return layer.hit(new THREE.Ray(new THREE.Vector3(x, top, z), down))?.point.y ?? null;
    },
    // Welt-Kasten des Hauses je Geschossansicht
    bounds(level) {
      root.updateMatrixWorld(true);
      return model.getBounds(level).applyMatrix4(root.matrixWorld);
    },
    dispose() {
      model.dispose();
      materials.dispose();
      contact.dispose();
      sun.shadow.dispose();
      scene.remove(root, sun, sun.target, fill);
    },
  };
  return layer;
}
