// Notfall-Waffen aus Quadern, falls viewmodel.glb nicht geladen werden kann.
import * as THREE from "three";

export function placeholderViewmodel() {
  const scene = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.6 });
  const box = (name, parent, size, pos) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    m.name = name; m.position.set(...pos); parent.add(m); return m;
  };
  const point = (name, parent, pos, rot = [0, 0, 0]) => {
    const o = new THREE.Object3D();
    o.name = name; o.position.set(...pos); o.rotation.set(...rot); parent.add(o); return o;
  };
  for (const [name, len] of [["rifle", 0.6], ["pistol", 0.19]]) {
    const root = new THREE.Group();
    root.name = `${name}_root`;
    scene.add(root);
    box(`${name}_body`, root, [0.045, 0.07, len], [0, 0.04, -len / 2 + 0.08]);
    box(`${name}_grip`, root, [0.032, 0.1, 0.045], [0, -0.04, 0.02]);
    box(`${name}_mag`, root, [0.026, 0.15, 0.06], [0, -0.07, name === "rifle" ? -0.1 : 0.02]);
    if (name === "rifle") box("rifle_optic", root, [0.036, 0.04, 0.06], [0, 0.1, -0.03]);
    point(`${name}_muzzle`, root, [0, 0.055, -len + 0.06]);
    point(`${name}_sight`, root, [0, 0.11, 0.11]);
    point(`${name}_ejection`, root, [0.03, 0.06, -0.06]);
    point(`${name}_light`, root, [0.035, 0.035, -len * 0.7]);
    point(`${name}_hand_R`, root, [0.01, -0.02, 0.04]);
    point(`${name}_hand_L`, root, [-0.03, 0.01, name === "rifle" ? -0.3 : 0.02]);
    point(`${name}_mag_grab`, root, [-0.02, -0.14, name === "rifle" ? -0.1 : 0.02]);
  }
  return { scene, animations: [] };
}
