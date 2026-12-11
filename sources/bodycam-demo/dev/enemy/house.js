// Load the shipped house colliders, doors and navigation grid without a renderer.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as T from 'three';
import { World } from '../../src/world/world.js';
import { Door } from '../../src/world/doors.js';
import { Collision } from '../../src/world/collision.js';
import { NavGrid } from '../../src/enemy/nav.js';
const read = (p) => readFileSync(new URL('../../../../public/bodycam-demo/' + p, import.meta.url));
// The bundled decoder is a UMD build. Load its factory without a browser worker.
const draco = new Function(
  'require',
  '__dirname',
  read('vendor/draco/draco_wasm_wrapper.js').toString() + '; return DracoDecoderModule;',
)(createRequire(import.meta.url), import.meta.dirname);
const decoder = await draco({ wasmBinary: read('vendor/draco/draco_decoder.wasm') });
const dec = new decoder.Decoder();
const data = read('assets/level/level.glb');
const end = 20 + data.readUInt32LE(12);
const json = JSON.parse(data.subarray(20, end));
const bin = data.subarray(end + 8);
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const world = new World(new T.Scene(), { emit() {} });
world.level = JSON.parse(read('assets/level/level.json'));
world.mode = 'day';
const pieces = [];
for (const n of json.nodes) {
  const o = new T.Object3D();
  o.name = n.name;
  o.userData = { ...n.extras };
  if (n.translation) o.position.fromArray(n.translation);
  if (n.rotation) o.quaternion.fromArray(n.rotation);
  if (n.scale) o.scale.fromArray(n.scale);
  o.updateMatrixWorld(true);
  if (n.name.startsWith('door_')) {
    const door = new Door(o, world.doors.length, { emit() {} });
    door.name = n.name;
    world.doors.push(door);
    continue;
  }
  if (!n.name.startsWith('col_')) continue;
  const prim = json.meshes[n.mesh].primitives[0];
  const d = prim.extensions.KHR_draco_mesh_compression;
  const view = json.bufferViews[d.bufferView],
    a = view.byteOffset ?? 0;
  const bytes = new Int8Array(bin.buffer, bin.byteOffset + a, view.byteLength);
  const mesh = new decoder.Mesh();
  const status = dec.DecodeArrayToMesh(bytes, view.byteLength, mesh);
  if (!status.ok()) throw Error(status.error_msg());
  const attr = dec.GetAttributeByUniqueId(mesh, d.attributes.POSITION);
  const m = mesh.num_points() * 3,
    l = mesh.num_faces() * 3;
  const pos = decoder._malloc(m * 4),
    ix = decoder._malloc(l * 4);
  dec.GetAttributeDataArrayForAllPoints(mesh, attr, decoder.DT_FLOAT32, m * 4, pos);
  dec.GetTrianglesUInt32Array(mesh, l * 4, ix);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(decoder.HEAPF32.buffer, pos, m).slice(), 3));
  geo.setIndex(new T.BufferAttribute(new Uint32Array(decoder.HEAPU32.buffer, ix, l).slice(), 1));
  geo.applyMatrix4(o.matrixWorld);
  decoder._free(pos);
  decoder._free(ix);
  decoder.destroy(mesh);
  pieces.push({ geometry: geo, surface: n.name.split('_')[1] });
}
world.collision = world.sight = new Collision(pieces);
decoder.destroy(dec);
const indoor = (p) => world.roomAt(p)?.indoor ?? false;
const seeds = world.level.spawnEnemies.map((s) => v(...s.pos));
seeds.push(v(...world.level.spawnPlayer.pos));
const nav = new NavGrid(world).build(seeds, world.level.bounds);
nav.markZones(indoor);
console.log('Loaded', pieces.length, 'colliders', world.doors.length, 'doors', nav.count, 'walk cells');
export { world, nav, indoor, v };

export const scenarios = {
  bedroom: [
    [0, -3.5],
    [2.3, -3.45],
  ],
  bath: [
    [0, -5.95],
    [2.3, -5.95],
  ],
  dark: [
    [0, -10.6],
    [2.2, -10.6],
  ],
  bedshop: [
    [4.6, -3.8],
    [7, -4.6],
  ],
  darkshop: [
    [4.2, -10.55],
    [7.3, -10.6],
  ],
  living: [
    [0, -1.2],
    [-2.3, -1.2],
  ],
  frontHall: [
    [0, -1.2],
    [0, -3.5],
  ],
  hall: [
    [0.6, -3.5],
    [0.6, -5.95],
  ],
  gallery: [
    [0, -9.6],
    [0, -11.65],
  ],
};
