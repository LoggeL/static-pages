/* The night behind the editor: stars and fireflies that take the server colour. */
import { S, THREE } from '../js/core.js';

function dot(inner = .12) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(inner, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function initScene(canvas) {
  const target = new THREE.Color('#5865f2');
  let pulse = 0, dirty = 3;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  S.stage(canvas, {
    fov: 50, z: 12, maxDpr: 1.5,
    init(api) {
      const make = (n, spread, size, color, opacity) => {
        const pos = new Float32Array(n * 3), base = [];
        for (let i = 0; i < n; i++) {
          const p = [(rnd() - .5) * spread[0], (rnd() - .5) * spread[1], (rnd() - .5) * spread[2]];
          pos.set(p, i * 3); base.push([...p, rnd() * 6.3, .4 + rnd()]);
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ map: dot(), size, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const pts = new THREE.Points(geo, mat); api.scene.add(pts);
        return { pts, base, pos, geo, mat };
      };
      api.stars = make(S.mobile ? 180 : 420, [44, 26, 8], .09, 0xf6f1ea, .55);
      api.flies = make(S.mobile ? 22 : 46, [26, 15, 5], .42, 0xffa45c, .85);
      api.tint = make(S.mobile ? 14 : 26, [28, 16, 4], .75, 0x5865f2, .55);
      api.stars.pts.position.z = -6;
      /* reduced motion: a still sky, redrawn only after a change */
      if (S.reduce) api.render = () => { if (dirty > 0) { dirty--; api.renderer.render(api.scene, api.camera); } };
    },
    resize() { dirty = 3; },
    frame(api, t, dt) {
      if (S.reduce) { api.tint.mat.color.copy(target); return; }
      pulse = S.damp(pulse, 0, 2.2, dt);
      api.tint.mat.color.lerp(target, 1 - Math.exp(-3 * dt));
      for (const [layer, amp, speed] of [[api.flies, .7, .34], [api.tint, 1.1, .2]]) {
        layer.base.forEach(([x, y, z, ph, sp], i) => {
          layer.pos[i * 3] = x + Math.sin(t * speed * sp + ph) * amp;
          layer.pos[i * 3 + 1] = y + Math.cos(t * speed * sp * 1.3 + ph * 2) * amp * .8 + pulse * Math.sin(ph) * 1.2;
          layer.pos[i * 3 + 2] = z + Math.sin(t * .2 + ph) * .5;
        });
        layer.geo.attributes.position.needsUpdate = true;
      }
      api.flies.mat.opacity = .6 + Math.sin(t * 1.3) * .18 + pulse * .4;
      api.flies.mat.size = .42 + pulse * .5;
      api.tint.mat.size = .75 + pulse * .9;
      api.stars.pts.rotation.z = t * .004;
      api.camera.position.x = S.damp(api.camera.position.x, S.pointer.nx * 1.4, 3, dt);
      api.camera.position.y = S.damp(api.camera.position.y, -S.pointer.ny * .9, 3, dt);
      api.camera.lookAt(0, 0, 0);
    },
  });
  return {
    color(hex) { target.set(hex); dirty = 3; },
    pulse() { if (!S.reduce) pulse = 1; },
  };
}
