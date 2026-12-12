import * as THREE from 'three';
import { createBoxer, type BoxerPose } from './boxers';
import { YARD } from './boxingLocation';
import { BoxingMatch, ROUND_SECONDS, WIN_SCORE } from './boxingMatch';
import { createBoxingYard } from './boxingYard';
import { createBoxingMat } from './boxingMat';
import type { VisitOptions } from './boxingEntry';
import markup from './boxing.html?raw';
import './boxing.css';

const byId = (id: string) => document.getElementById('box-' + id)!;
function label(id: string, value: string): void {
  const element = byId(id);
  if (element.textContent !== value) element.textContent = value;
}

// Soft contact shadows also ground the feet when dynamic shadows are disabled.
function contactShadow(): THREE.Mesh {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const ctx = image.getContext('2d')!;
  const fade = ctx.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0, 'rgba(15,9,5,0.65)');
  fade.addColorStop(1, 'rgba(15,9,5,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,64,64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.17, 0.79).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(image), transparent: true, depthWrite: false }));
  shadow.position.y = 0.007;
  return shadow;
}

export class BoxingRing {
  readonly root = new THREE.Group();
  active = false;
  private readonly player = createBoxer('player');
  private readonly jonny = createBoxer('jonny');
  private readonly shadowLeft = contactShadow();
  private readonly shadowRight = this.shadowLeft.clone();
  private readonly greeting: BoxerPose = { jab: 0, cross: 0, guard: 0, ready: 0, hit: 0, win: 0, loss: 0, wave: 0 };
  private readonly target = new THREE.Vector3();
  private readonly lamp = new THREE.Vector4();
  private readonly overlay: HTMLElement;
  private savedCamera?: { position: THREE.Vector3; rotation: THREE.Quaternion; fov: number };
  private match?: BoxingMatch;
  private age = 0;
  private intro = 1;
  private counter = false;
  private feedback = '';
  private feedbackTime = 0;
  private guardPointer?: number;
  private space = false;
  private lastFocus?: HTMLElement;

  constructor(private readonly options: VisitOptions) {
    this.root.name = 'Hofboxen';
    this.root.position.set(YARD.x, options.groundY + 0.08, YARD.z);
    this.root.rotation.y = YARD.heading;
    this.root.visible = false;
    this.root.add(createBoxingYard(), createBoxingMat(), this.shadowLeft, this.shadowRight, this.player.root, this.jonny.root);
    // A warm pool of light on the ring at dusk. Keep it local so the village's
    // other materials do not need to recompile each time the courtyard appears.
    const overhead = this.root.localToWorld(new THREE.Vector3(0, 2.64, 0.81));
    this.lamp.set(overhead.x, overhead.y, overhead.z, options.nightFactor());
    this.root.traverse(object => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial) || object instanceof THREE.InstancedMesh) return;
      object.material.onBeforeCompile = shader => {
        shader.uniforms.uRingLamp = { value: this.lamp };
        shader.fragmentShader = 'uniform vec4 uRingLamp;\n' + shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
           vec3 toLamp = (viewMatrix * vec4(uRingLamp.xyz, 1.)).xyz + vViewPosition;
           float lightFalloff = 1.6 / (1. + 0.55 * dot(toLamp, toLamp));
           float lit = max(dot(normal, normalize(toLamp)), 0.);
           reflectedLight.directDiffuse += uRingLamp.w * diffuseColor.rgb * vec3(1., .73, .5)
              * lightFalloff * (.14 + .86 * lit);`
        );
      };
    });
    this.player.root.rotation.y = Math.PI / 2;
    this.idle();
    options.addYard(this.root);

    document.getElementById('app')!.insertAdjacentHTML('beforeend', markup);
    this.overlay = document.getElementById('boxing')!;
    for (const id of ['start', 'again']) byId(id).onclick = () => this.start();
    for (const id of ['exit', 'back']) byId(id).onclick = () => this.close();
    byId('mute').onclick = () => this.mute();
    for (const move of ['jab', 'cross'] as const) {
      const button = byId(move);
      button.onpointerdown = e => { if (!e.button) this.match?.attack(move); };
      button.onclick = e => { if (!e.detail) this.match?.attack(move); };
    }
    const guard = byId('guard');
    guard.onpointerdown = e => {
      if (e.button || this.guardPointer !== undefined) return;
      guard.setPointerCapture(e.pointerId);
      this.guardPointer = e.pointerId;
      this.updateGuard();
    };
    guard.onpointerup = guard.onpointercancel = guard.onlostpointercapture = e => {
      if (this.guardPointer === e.pointerId) {
        this.guardPointer = undefined;
        this.updateGuard();
      }
    };
    window.addEventListener('keyup', e => {
      if (e.code === 'Space' && this.space) {
        this.space = false;
        this.updateGuard();
      }
    });
    window.addEventListener('blur', () => this.resetGuard());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.resetGuard(); });
  }

  private updateGuard(): void {
    const on = this.space || this.guardPointer !== undefined;
    byId('guard').setAttribute('aria-pressed', String(on));
    this.match?.block(on);
  }

  private resetGuard(): void {
    this.guardPointer = undefined;
    this.space = false;
    this.updateGuard();
  }

  private mute(): void {
    const audio = this.options.audio;
    audio.setMuted(!audio.muted);
    byId('mute').setAttribute('aria-pressed', String(!audio.muted));
  }

  keyDown(e: KeyboardEvent): void {
    e.stopImmediatePropagation();
    if (e.code === 'Tab') {
      // Keep navigation inside the dialog even when the driving HUD is hidden.
      const buttons = [...this.overlay.querySelectorAll('button')].filter(el => el.offsetWidth > 0);
      const index = buttons.findIndex(el => el === document.activeElement);
      buttons[(index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      e.preventDefault();
      return;
    }
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    if (enter && e.target instanceof HTMLButtonElement && this.overlay.contains(e.target)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape') this.close();
    else if (enter) this.start();
    else if (e.code === 'KeyM') this.mute();
    else if (e.code === 'KeyA') this.match?.attack('jab');
    else if (e.code === 'KeyD') this.match?.attack('cross');
    else if (e.code === 'Space') {
      this.space = true;
      this.updateGuard();
    }
  }

  enter(): void {
    if (this.active) return;
    const { camera, audio } = this.options;
    this.savedCamera = { position: camera.position.clone(), rotation: camera.quaternion.clone(), fov: camera.fov };
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.active = this.root.visible = true;
    this.intro = 1;
    this.age = 0;
    this.options.setVisiting(true);
    audio.setSparring(true);
    byId('mute').setAttribute('aria-pressed', String(!audio.muted));
    this.overlay.dataset.phase = 'intro';
    this.overlay.dataset.player = this.overlay.dataset.jonny = '0';
    this.overlay.classList.remove('hidden');
    this.update(0);
    byId('start').focus({ preventScroll: true });
  }

  close(): void {
    if (!this.active) return;
    this.active = false;
    this.resetGuard();
    this.match = undefined;
    this.overlay.classList.add('hidden');
    this.options.audio.setSparring(false);
    this.options.setVisiting(false);
    this.standby(0, false);
    const { camera } = this.options;
    if (this.savedCamera) {
      camera.position.copy(this.savedCamera.position);
      camera.quaternion.copy(this.savedCamera.rotation);
      camera.fov = this.savedCamera.fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    this.lastFocus?.focus({ preventScroll: true });
    if (location.hash === '#jonny') history.replaceState(history.state, '', location.pathname + location.search);
  }

  private start(): void {
    if (!this.active || (this.match && this.match.phase !== 'result')) return;
    this.resetGuard();
    this.feedbackTime = 0;
    this.options.audio.setSparring(true, true);
    this.match = new BoxingMatch((kind, actor) => {
      this.options.audio.playSparring(kind, actor);
      const own = actor === 'player';
      if (kind === 'block' || kind === 'point') {
        this.counter = kind === 'block' && own;
        this.feedbackTime = this.counter ? 0.94 : 0.69;
        this.feedback = kind === 'block' ? (own ? 'Jetzt kontern!' : 'Jonny blockt') : (own ? 'Treffer!' : 'Jonny trifft!');
      }
    });
    this.update(0);
  }

  private get turn(): number {
    return THREE.MathUtils.smoothstep(this.intro, 0, 1);
  }

  private greetingX(): number {
    return this.active && this.options.camera.aspect <= 1 ? 0.06 : 0.46;
  }

  private idle(): void {
    this.player.root.visible = this.shadowLeft.visible = false;
    this.jonny.root.position.x = this.shadowRight.position.x = this.greetingX();
    this.jonny.root.rotation.y = this.active ? -0.51 : -0.24;
    this.greeting.wave = THREE.MathUtils.smoothstep(Math.sin((this.age + 0.3) * 1.1), 0.05, 0.7);
    this.jonny.pose(this.age, this.greeting);
  }

  standby(dt: number, inView: boolean): void {
    this.root.visible = inView;
    if (inView) {
      this.lamp.w = this.options.nightFactor();
      this.age += dt;
      this.idle();
    }
  }

  private frame(): void {
    const { camera } = this.options;
    const portrait = camera.aspect <= 1;
    // Frame the greeting closer, reserving the left or bottom for the invitation.
    // Pull back to fit both fighters before the timer starts.
    const t = this.turn;
    const x = t * (portrait ? 0 : .46 - THREE.MathUtils.clamp(.72 * camera.aspect - .59, .33, .79));
    const y = THREE.MathUtils.lerp(1.13, portrait ? .915 : 1.4, t);
    const distance = THREE.MathUtils.lerp(4.12, portrait ? 3.05 : 2.52, t);
    const ringHeight = Math.max(1.61, 1.29 / camera.aspect);
    const greetingHeight = portrait ? Math.max(1.57, .715 / camera.aspect) : Math.max(.872, 1.12 / camera.aspect);
    const halfHeight = THREE.MathUtils.lerp(ringHeight, greetingHeight, t);
    camera.position.set(x, 1.58 - 0.2 * t, distance);
    this.target.set(x, y, 0);
    this.root.localToWorld(camera.position);
    this.root.localToWorld(this.target);
    camera.lookAt(this.target);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight / distance));
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  update(dt: number): void {
    const m = this.match;
    this.lamp.w = this.options.nightFactor();
    this.age += dt;
    if (!m) this.idle();
    else {
      this.feedbackTime -= dt;
      m.step(dt);
      this.intro = Math.max(0, this.intro - dt * 1.38);
      const turn = this.turn;
      this.player.root.visible = this.shadowLeft.visible = true;
      this.jonny.root.rotation.y = THREE.MathUtils.lerp(-Math.PI / 2, -.51, turn);
      const offset = (p: BoxerPose) => 0.68 - p.jab * 0.12 - p.cross * 0.15 + p.hit * 0.06;
      this.player.root.position.x = this.shadowLeft.position.x = -offset(m.player.pose);
      this.jonny.root.position.x = this.shadowRight.position.x = THREE.MathUtils.lerp(offset(m.jonny.pose), this.greetingX(), turn);
      this.player.pose(this.age, m.player.pose);
      m.jonny.pose.wave = this.greeting.wave * turn;
      this.jonny.pose(this.age, m.jonny.pose);
      this.hud(m);
    }
    this.frame();
  }

  private hud(m: BoxingMatch): void {
    const data = this.overlay.dataset;
    const left = String(m.player.score), right = String(m.jonny.score);
    if (data.player !== left || data.jonny !== right || data.phase !== m.phase) {
      data.player = left;
      data.jonny = right;
      data.phase = m.phase;
      label('left', left);
      label('right', right);
      if (m.phase === 'result') {
        label('verdict', m.winner === 'draw' ? 'Unentschieden' : m.winner === 'player' ? 'Du gewinnst!' : 'Jonny gewinnt!');
        label('result', 'Endstand ' + left + ' : ' + right);
        byId('again').focus({ preventScroll: true });
      }
    }
    const countdown = m.phase === 'countdown';
    const seconds = countdown ? ROUND_SECONDS : Math.ceil(m.remaining);
    label('time', '0:' + String(seconds).padStart(2, '0'));
    label('count', countdown ? String(Math.ceil(m.remaining)) : '');
    byId('energy-left').style.transform = 'scaleX(' + m.player.stamina.toFixed(2) + ')';
    byId('energy-right').style.transform = 'scaleX(' + m.jonny.stamina.toFixed(2) + ')';
    const cue = m.cue ? 'block' : this.feedbackTime > 0 ? (this.counter ? 'counter' : 'score') : '';
    if (data.cue !== cue) data.cue = cue;
    label('hint', m.cue ? 'Jetzt decken!' : this.feedbackTime > 0 ? this.feedback :
      m.player.stamina < 0.2 ? 'Kurz durchatmen' : countdown ? 'Wer zuerst ' + WIN_SCORE + ' Punkte hat, gewinnt' : '');
  }
}
