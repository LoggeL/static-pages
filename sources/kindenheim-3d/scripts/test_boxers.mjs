// Run with Node 24. Check the procedural models without a WebGL context.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createBoxer } from '../src/boxers.ts';

const idle = { ready: 0, wave: 0, jab: 0, cross: 0, guard: 0, win: 0, loss: 0, hit: 0 };
const moves = ['ready', 'jab', 'cross', 'guard', 'hit', 'wave', 'win', 'loss'];
for (const name of ['jonny', 'player']) {
  const { root, pose } = createBoxer(name);
  assert.equal(root.children.length, 1);
  const boxer = root.children[0];
  assert(boxer.isSkinnedMesh && !Array.isArray(boxer.material));
  const { geometry, skeleton } = boxer;
  const { position, normal, color, skinIndex } = geometry.attributes;
  for (const attr of [position, normal, color, skinIndex]) {
    assert.equal(attr.count, position.count);
    assert(attr.array.every(Number.isFinite));
  }
  assert(geometry.index.array.every(i => i < position.count));
  assert(skinIndex.array.every(i => i < skeleton.bones.length));
  const point = new Vector3();
  for (const move of moves) {
    for (const blend of [0, .5, 1]) {
      const ready = ['wave', 'win', 'loss'].includes(move) ? 0 : 1;
      pose(2.82 + blend, { ...idle, ready, [move]: blend });
      root.updateMatrixWorld(true);
      skeleton.update();
      assert(skeleton.boneMatrices.every(Number.isFinite));
      for (let i = 0; i < position.count; i++) {
        boxer.getVertexPosition(i, point);
        assert(boxer.boundingSphere.containsPoint(point), name + ' culled during ' + move);
      }
    }
  }
  console.log(name, geometry.index.count / 3, 'triangles, 24 poses verified');
}
