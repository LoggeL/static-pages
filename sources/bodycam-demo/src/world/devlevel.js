// Kleiner Testraum (?devlevel), um die Engine unabhängig vom Level zu prüfen.
import * as THREE from "three";

export function devLevel() {
  const scene = new THREE.Group();
  const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const add = (name, w, h, d, x, y, z, m, surface = "plaster") => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = `vis_${name}`;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    const col = new THREE.Mesh(geo, m);
    col.name = `col_${surface}_${name}`;
    col.position.copy(mesh.position);
    scene.add(col);
  };
  const wall = mat(0x9a917f), floor = mat(0x5b4a36), crate = mat(0x6e5334);
  add("floor", 30, 0.2, 30, 0, -0.1, 0, floor, "wood");
  add("n", 12, 3, 0.2, 0, 1.5, -8, wall);
  add("w", 0.2, 3, 14, -6, 1.5, -1, wall);
  add("e", 0.2, 3, 14, 6, 1.5, -1, wall);
  add("s1", 5.4, 3, 0.2, -3.3, 1.5, 2, wall);
  add("s2", 5.4, 3, 0.2, 3.3, 1.5, 2, wall);
  add("s3", 1.2, 0.8, 0.2, 0, 2.6, 2, wall);
  add("ceil", 12, 0.2, 10, 0, 3.1, -3, wall);
  add("crate1", 1.2, 0.9, 0.8, -2.5, 0.45, -3, crate, "wood");
  add("crate2", 1, 1.3, 1, 2.8, 0.65, -4.5, crate, "wood");
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.15, 0.05).translate(0.59, 1.075, 0), mat(0x7a6a52));
  door.name = "door_front";
  door.position.set(-0.6, 0, 2);
  door.userData = { width: 1.18, height: 2.15, thickness: 0.05, swing: 1, startAngle: 0, surface: "wood" };
  scene.add(door);
  scene.add(new THREE.DirectionalLight(0xffffff, 1.2));

  const level = {
    lightmaps: { day: [], night: [] },
    spawnPlayer: { pos: [0, 0, 5], yaw: 0 },
    spawnEnemies: [{ pos: [-3, 0, -6], yaw: Math.PI }, { pos: [3, 0, -6], yaw: Math.PI }, { pos: [0, 0, -7], yaw: Math.PI }],
    cover: [{ pos: [-2.5, 0, -3.7], normal: [0, 0, -1], low: true }, { pos: [2.8, 0, -5.4], normal: [0, 0, -1], low: false }],
    patrols: [[[-4, 0, -6], [4, 0, -6]]],
    probes: [{ pos: [0, 1.5, -3], room: "hall" }, { pos: [0, 1.5, 6], room: "out" }],
    lamps: [],
    rooms: [{ name: "hall", min: [-6, 0, -8], max: [6, 3, 2], indoor: true, reverb: "room" }],
    bounds: { min: [-15, 0, -15], max: [15, 4, 15] },
  };
  return { level, gltf: { scene, animations: [] } };
}
