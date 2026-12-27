/** The acoustic insulation lifts vertically past the filler, then forward out of the bay. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PartHandle } from '../../core/types';
import { OIL_NECK } from '../timing/sensors';
import { roundPoly } from '../timing/util';
import { badge } from './details';
import type { CarMaterials } from './materials';
import { group, span, view } from './part-util';
import { add, Batch, canvasTexture, vec } from './util';

const slope = Math.atan(0.103);
const yTop = (z: number): number => 0.9625 - (z - 1.18) * 0.103;
const [oilX, , oilZ] = OIL_NECK;

// Relief for the dipstick at the front edge and clearance for the pressure pipes on the left.
const outline: [number, number][] = [
  [-0.454, 1.245], [-0.408, 1.157], [-0.122, 1.157], [-0.105, 1.182],
  [0.016, 1.182], [0.064, 1.222], [0.083, 1.405], [0.109, 1.424],
  [0.109, 1.555], [0.07, 1.62], [-0.295, 1.62], [-0.311, 1.585],
  [-0.311, 1.485], [-0.408, 1.485], [-0.408, 1.545], [-0.466, 1.545],
  [-0.466, 1.427], [-0.454, 1.405],
];

function acousticPanel(): THREE.BufferGeometry {
  const shape = roundPoly(outline.map(([x, z]) => [x, -z]), 0.032);
  const hole = new THREE.Path();
  hole.absarc(oilX, -oilZ, 0.053, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.003, bevelThickness: 0.004, bevelSize: 0.006, bevelOffset: -0.006,
    bevelSegments: 3, curveSegments: 8,
  }).rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.007 + yTop(p.getZ(i)));
  geo.computeVertexNormals();
  return geo;
}

/** Shallow recessed stippling, moulded into the insert, with a raised perimeter lip. */
function insertMaterial(): THREE.MeshStandardMaterial {
  const grain = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#777b80';
    c.fillRect(0, 0, w, h);
    for (let i = -1; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        const x = 4 + i * 8 + (j % 2) * 4;
        const y = 4 + j * 8;
        c.fillStyle = '#484947';
        c.beginPath();
        c.arc(x, y, 2.85, 0, 2 * Math.PI);
        c.fill();
        c.fillStyle = '#98999a';
        c.fillRect(x - 1, y + 2, 2, 1);
      }
    }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(6, 6);
  return new THREE.MeshStandardMaterial({ color: 0x7d7e82, map: grain, roughness: 0.68, metalness: 0.06 });
}

export function engineCoverPart(m: CarMaterials, root: THREE.Group): PartHandle {
  const home = vec(-0.2, 0.925, 1.34);
  const cover = group('car.engineCover', home.x, home.y, home.z);
  const content = group('engineCover.mesh');
  content.position.copy(home).negate();
  cover.add(content);
  root.add(cover);

  const shell = new THREE.MeshStandardMaterial({ color: 0x282b30, roughness: 0.55, metalness: 0.08 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x36393f, roughness: 0.45, metalness: 0.13 });
  const panel = insertMaterial();
  const batch = new Batch();
  const raised = (w: number, h: number, d: number, x: number, z: number, lift: number): THREE.BufferGeometry =>
    new RoundedBoxGeometry(w, h, d, 2, Math.min(h, w, d) * 0.46)
      .rotateX(slope)
      .translate(x, yTop(z) + lift, z);
  batch.add(shell, acousticPanel());
  // Downturned front apron, split around the dipstick tunnel.
  batch.add(shell, raised(0.363, 0.065, 0.044, -0.106, 1.594, -0.039));
  batch.add(shell, raised(0.049, 0.037, 0.039, -0.439, 1.521, -0.022));
  for (const x of [-0.431, -0.297]) batch.add(shell, raised(0.025, 0.037, 0.056, x, 1.52, -0.022));
  batch.add(m.blackTrim, raised(0.374, 0.009, 0.303, -0.29, 1.357, -0.003));
  // Leave the UVs on this piece: Batch strips them when it merges the untextured details.
  const insert = new THREE.PlaneGeometry(0.351, 0.261).rotateX(-Math.PI / 2 + slope);
  insert.translate(-0.287, yTop(1.34) + 0.002, 1.34);
  add(content, insert, panel, 'coverInset');
  batch.add(shell, raised(0.336, 0.009, 0.028, -0.28, 1.198, 0.0007));
  for (let i = 0; i < 4; i++) {
    const x = -0.417 + i * 0.086;
    batch.add(m.blackTrim, raised(0.079, 0.011, 0.135, x, 1.395, 0.0005));
    batch.add(graphite, raised(0.069, 0.02, 0.124, x, 1.395, 0.004));
    batch.add(shell, raised(0.043, 0.005, 0.073, x, 1.394, 0.012));
    batch.add(graphite, raised(0.014, 0.014, 0.024, x, 1.198, 0.001));
  }
  batch.add(shell, raised(0.367, 0.005, 0.005, -0.288, 1.307, 0.002));
  batch.add(graphite, raised(0.221, 0.008, 0.061, -0.231, 1.26, 0.001));
  for (const z of [1.223, 1.297]) batch.add(shell, raised(0.214, 0.007, 0.006, -0.231, z, 0.003));
  // Recess and lead-in around the oil cap, centred on the actual oil neck.
  const rim = new THREE.LatheGeometry(
    [[0.039, -0.021], [0.044, -0.006], [0.05, 0.0018], [0.053, 0.0025], [0.056, 0]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 48,
  );
  batch.add(graphite, rim.rotateX(slope).translate(oilX, yTop(oilZ), oilZ));
  batch.into(content, 'engineCover');

  const lettering = canvasTexture(512, 160, (c, w, h) => {
    c.font = '900 145px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.scale(1.45, 1);
    c.fillStyle = '#151619';
    c.fillText('TDI', w / 2.9 + 3, h / 2 + 11);
    c.fillStyle = '#d1d2d3';
    c.fillText('TDI', w / 2.9, h / 2 + 5);
  });
  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(0.155, 0.048),
    new THREE.MeshStandardMaterial({ map: lettering, alphaTest: 0.45, roughness: 0.4, metalness: 0.45 }),
  );
  text.rotation.x = -Math.PI / 2 + slope;
  text.position.set(-0.23, yTop(1.26) + 0.0055, 1.26);
  content.add(text);
  const logo = badge(m, 0.0345);
  logo.rotation.x = -Math.PI / 2 + slope;
  logo.position.set(-0.394, yTop(1.26) + 0.003, 1.26);
  content.add(logo);

  return {
    id: 'car.engineCover',
    object: cover,
    pose(t) {
      // Clear all four grommets, oil neck and dipstick before translating or tilting.
      const k = span(t, 0.42, 1);
      cover.position.copy(home);
      cover.position.y += 0.146 * span(t, 0, 0.45) + 0.085 * k;
      cover.position.x += 0.245 * k;
      cover.position.z += 0.4 * k;
      cover.rotation.x = -0.22 * k;
      cover.rotation.z = -0.13 * k;
    },
    anchor: vec(-0.032, yTop(1.26) - home.y + 0.005, -0.08),
    view: view(-0.29, 0.88, 0.45, 1.25),
  };
}
