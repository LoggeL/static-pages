import * as THREE from 'three';
import type { PartHandle } from '../core/types';
import { attachInput } from '../game/input';
import { ContactShadow } from '../render/contact';
import { createEnvironment } from '../render/environment';
import { clamp, h, icon } from '../ui/dom';
import { platter, specimen } from './inspectorModel';
import './inspector.css';

interface InspectorOptions {
  root: HTMLElement;
  handle: PartHandle;
  label: string;
  detail?: string;
  env: THREE.Texture | null;
  close: () => void;
}

const paths = {
  badge: 'M12 2 21 7v10l-9 5-9-5V7z M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8',
  close: 'M5 5l14 14M19 5 5 19',
  rotate: 'M6 17c-2.5-1-4-2.8-4-5 0-3.5 4-6 10-6s10 2.5 10 6-4 6-10 6h-2m3-3-3 3 3 3 M12 9v3',
  pause: 'M7 5v14h3V5zM14 5v14h3V5z',
  reset: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  more: 'M5 12h14M12 5v14',
  less: 'M5 12h14',
  expand: 'm2 7 10-5 10 5-10 5zm0 5 10 5 10-5M2 17l10 5 10-5',
  cut: 'M10 3a9 9 0 0 0 0 18ZM14 2v20M17 5l3 3m-3 2 5 5m-5 0 3 3',
  ruler: 'M2 7h20v10H2zM6 7v5m4-5v3m4-3v5m4-5v3',
};

function button(name: keyof typeof paths, text: string, run: () => void, show = false): HTMLButtonElement {
  return h('button', { 'aria-label': text, title: text, 'data-inspect': name, onclick: run },
    icon(paths[name], 'gi-icon'), show ? h('span', {}, text) : null);
}

/** A local turntable. Closing it must leave the car, the tool and the current camera untouched. */
export function openInspector(options: InspectorOptions): () => void {
  const part = specimen(options.handle);
  let frame = 0;
  let closed = false;
  let spin = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cut = false;
  let expanded = false;
  let amount = 0;
  let zoom = 1;
  let yaw = -0.47;
  let pitch = part.tilt;
  let last = 0;
  let transition: { yaw: number; pitch: number } | null = null;
  const pan = new THREE.Vector2();

  const viewport = h('div', { class: 'gi-view' });
  const canvas = h('canvas', { tabindex: 0, 'aria-label': '3D-Ansicht mit den Pfeiltasten drehen, mit Plus und Minus zoomen' });
  const close = button('close', 'Werkbank schließen', dismiss);
  const rotate = button('rotate', 'Drehteller', () => setSpin(!spin), true);
  const expand = button('expand', 'Einzelteile', () => {
    expanded = !expanded;
    expand.setAttribute('aria-pressed', String(expanded));
    if (expanded) {
      setSpin(false);
      aim(part.spreadYaw, 0.26);
      pan.set(0, 0);
      zoom = 1;
    }
    request();
  }, true);
  expand.setAttribute('aria-pressed', 'false');
  const section = button('cut', 'Schnitt', () => setCut(!cut), true);
  section.setAttribute('aria-pressed', 'false');
  const slider = h('input', { type: 'range', min: -90, max: 90, value: 0, 'aria-label': 'Schnittebene verschieben' });
  const track = h('label', { class: 'gi-track', hidden: true }, 'Schnittebene', slider);
  slider.addEventListener('input', () => {
    part.cut(Number(slider.value) / 100);
    request();
  });
  const indicator = h('output', { 'aria-label': 'Vergrößerung' }, '100 %');
  const minus = button('less', 'Verkleinern', () => changeZoom(1 / 1.25));
  const plus = button('more', 'Vergrößern', () => changeZoom(1.25));
  const sizes = part.size.toArray().map(x => Math.round(x * 1000)).join(' × ');
  const dialog = h('dialog', { class: 'g7-inspector', lang: 'de', 'aria-labelledby': 'gi-title' },
    h('header', {},
      h('div', { class: 'gi-copy' },
        h('div', { class: 'gi-kicker' }, icon(paths.badge, 'gi-icon'), 'Werkbank'),
        h('h2', { id: 'gi-title' }, options.label),
        options.detail ? h('p', {}, options.detail) : null,
      ),
      close,
    ),
    viewport,
    h('div', { class: 'gi-readout' },
      h('span', {}, icon(paths.ruler, 'gi-icon'), 'Modellmaße'),
      h('strong', {}, sizes + ' mm'),
    ),
    h('footer', {},
      h('div', { class: 'gi-actions' }, rotate, part.canSpread ? expand : null, section),
      h('div', { class: 'gi-zoom' }, minus, indicator, plus, button('reset', 'Ansicht zurücksetzen', reset)),
    ),
  );
  viewport.append(canvas, track);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.05, 18);
  // A prefiltered render target belongs to its original GL context. Rebuild the
  // reflection studio locally for this canvas instead of sampling a blank map.
  const environment = options.env && !options.env.isRenderTargetTexture ? null : createEnvironment(renderer);
  scene.environment = environment?.texture ?? options.env;
  scene.environmentIntensity = 0.98;
  const key = new THREE.DirectionalLight(0xfff7ea, 2.2);
  key.position.set(-2, 4, 2.8);
  const rim = new THREE.DirectionalLight(0xcbe0ff, 2.1);
  rim.position.set(1, 1, -3);
  const fill = new THREE.DirectionalLight(0xf1f6ff, 0.78);
  const table = platter();
  const shadow = new ContactShadow();
  part.root.position.y = part.height / 2 + 0.008;
  scene.add(part.root, key, rim, fill, new THREE.HemisphereLight(0xdde8ff, 0x9e9d9a, 0.5));
  function captureShadow(): void {
    table.group.visible = shadow.plane.visible = false;
    shadow.update(renderer, scene);
    renderer.setRenderTarget(null);
  }
  captureShadow();
  scene.add(table.group, shadow.plane);

  function request(): void {
    if (!closed && !frame) frame = requestAnimationFrame(draw);
  }

  function draw(now: number): void {
    frame = 0;
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    if (transition) {
      const t = 1 - Math.exp(-10 * dt);
      yaw += (transition.yaw - yaw) * t;
      pitch += (transition.pitch - pitch) * t;
      if (Math.abs(transition.yaw - yaw) + Math.abs(transition.pitch - pitch) < 0.002) transition = null;
    } else if (spin) yaw += dt * 0.24;
    if (amount !== Number(expanded)) {
      amount = clamp(amount + (expanded ? 1 : -1) * dt * 2.4, 0, 1);
      part.spread(amount * amount * (3 - 2 * amount));
      captureShadow();
    }
    camera.zoom = zoom * Math.min(0.92, camera.aspect * (cut ? 1.15 : 0.87)) / (1 + 0.27 * amount);
    if (cut) camera.zoom *= 1.08;
    camera.updateProjectionMatrix();
    camera.position.setFromSphericalCoords(8, Math.PI / 2 - pitch, yaw);
    camera.lookAt(0, 0, 0);
    fill.position.copy(camera.position);
    // Tilt the camera around the part, keeping a little space below for the
    // plinth. At high zoom, center the part itself rather than the plinth.
    const inset = (0.12 + part.height * 0.065) / zoom;
    const floor = cut ? 0 : THREE.MathUtils.smoothstep(pitch, -0.07, 0.17);
    camera.position.y += part.root.position.y - floor * inset;
    camera.translateX(pan.x);
    camera.translateY(pan.y);
    // Drop the plinth for views from below or when cutting through the part.
    table.group.visible = shadow.plane.visible = floor > 0 && camera.position.y > 0.02;
    table.opacity(floor);
    (shadow.plane.material as THREE.ShaderMaterial).uniforms.strength.value = floor * 0.93;
    renderer.render(scene, camera);
    if (spin || transition || amount !== Number(expanded)) request();
  }

  function resize(): void {
    const w = Math.max(1, viewport.clientWidth);
    const h = Math.max(1, viewport.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2.4e6 / (w * h))));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    request();
  }

  function aim(nextYaw: number, nextPitch: number): void {
    // Shortest arc, including after several full revolutions.
    const delta = nextYaw - yaw;
    transition = { yaw: yaw + Math.atan2(Math.sin(delta), Math.cos(delta)), pitch: nextPitch };
    request();
  }

  function setSpin(next: boolean): void {
    if (rotate.getAttribute('aria-pressed') === String(next)) return;
    spin = next;
    rotate.firstElementChild!.replaceWith(icon(spin ? paths.pause : paths.rotate, 'gi-icon'));
    rotate.setAttribute('aria-pressed', String(next));
    rotate.title = spin ? 'Drehung anhalten' : 'Drehung starten';
    request();
  }

  function setCut(next: boolean): void {
    cut = next;
    part.cut(cut ? Number(slider.value) / 100 : null);
    track.hidden = !cut;
    section.setAttribute('aria-pressed', String(cut));
    if (cut) {
      setSpin(false);
      aim(0.83, 0.3);
    }
    request();
  }

  function changeZoom(factor: number): void {
    zoom = clamp(zoom * factor, 0.65, 4);
    indicator.value = Math.round(100 * zoom) + ' %';
    plus.disabled = zoom >= 4;
    minus.disabled = zoom <= 0.65;
    request();
  }

  function reset(): void {
    expanded = false;
    expand.setAttribute('aria-pressed', 'false');
    slider.value = '0';
    setCut(false);
    pan.set(0, 0);
    aim(-0.47, part.tilt);
    zoom = 1;
    changeZoom(1);
  }

  function orbit(dx: number, dy: number): void {
    setSpin(false);
    transition = null;
    yaw -= dx * 0.009;
    pitch = clamp(pitch + dy * 0.009, -1.54, 1.54);
    request();
  }

  const detach = attachInput(canvas, {
    orbit,
    pan(dx, dy) {
      const px = 2.8 / (camera.zoom * Math.max(1, viewport.clientHeight));
      pan.x = clamp(pan.x - dx * px, -1, 1);
      pan.y = clamp(pan.y + dy * px, -1, 1);
      request();
    },
    zoom(factor) { changeZoom(1 / factor); },
    tap() { canvas.focus({ preventScroll: true }); },
    dragging(active) { if (active) setSpin(false); },
    hover() {}, longPress() {}, key() { return false; },
  });
  canvas.addEventListener('dblclick', reset);
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey || event.target === slider) return;
    switch (event.key) {
      case 'ArrowLeft': orbit(-14, 0); break;
      case 'ArrowRight': orbit(14, 0); break;
      case 'ArrowUp': orbit(0, 14); break;
      case 'ArrowDown': orbit(0, -14); break;
      case '+': case '=': changeZoom(1.25); break;
      case '-': changeZoom(1 / 1.25); break;
      case 'Home': case '0': reset(); break;
      case ' ': if (event.target !== canvas) return; setSpin(!spin); break;
      default: return;
    }
    event.preventDefault();
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); dismiss(); });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss();
    }
  });
  const observer = new ResizeObserver(resize);
  options.root.append(dialog);
  dialog.showModal();
  observer.observe(viewport);
  setSpin(spin);
  resize();

  function dispose(): void {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    detach();
    dialog.close();
    dialog.remove();
    table.dispose();
    shadow.dispose();
    part.dispose();
    environment?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  function dismiss(): void {
    if (closed) return;
    dispose();
    options.close();
  }
  return dispose;
}
