import * as THREE from 'three';
import type { TractorAudio } from './audio';
import { isFormControlTarget } from './camera';
import { YARD } from './boxingLocation';
import type { BoxingRing } from './boxing';

export interface VisitOptions {
  camera: THREE.PerspectiveCamera;
  audio: TractorAudio;
  groundY: number;
  nightFactor: () => number;
  addYard: (group: THREE.Group) => void;
  setVisiting: (visiting: boolean) => void;
  available: () => boolean;
  onError: () => void;
}

/** Load the fighters, courtyard, rules and UI only on approach or explicit visit. */
export class BoxingEntry {
  private ring?: BoxingRing;
  private loading?: Promise<BoxingRing>;
  private visiting = false;
  private near = false;
  private failed = false;
  private readonly sign = document.getElementById('jonny-tag')!;
  private readonly button = document.getElementById('btn-jonny')!;
  private readonly label = this.button.querySelector('span')!;
  private readonly projection = new THREE.Vector3();

  constructor(private readonly options: VisitOptions) {
    this.sign.addEventListener('click', () => this.open());
    this.button.addEventListener('click', () => this.open());
    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isFormControlTarget(event.target)) return;
      if (this.ring?.active) {
        this.ring.keyDown(event);
      } else if (event.code === 'KeyJ' && !event.repeat && this.options.available()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.open();
      }
    }, true);
    window.addEventListener('hashchange', () => {
      if (location.hash === '#jonny') this.open();
      else if (this.ring?.active) this.ring.close();
    });
    if (location.hash === '#jonny') this.open();
  }

  private prepare(): Promise<BoxingRing> {
    this.loading ??= import('./boxing').then(({ BoxingRing }) => {
      this.ring = new BoxingRing(this.options);
      return this.ring;
    }).catch((error) => {
      console.warn('[Hofboxen]', error);
      this.loading = undefined;
      this.failed = true;
      throw error;
    });
    return this.loading;
  }

  private async open(): Promise<void> {
    if (this.visiting || this.active || !this.options.available()) return;
    this.visiting = true;
    this.button.setAttribute('aria-busy', 'true');
    this.label.textContent = 'Lade den Hof …';
    try {
      const ring = await this.prepare();
      if (!this.options.available()) return;
      this.sign.classList.add('hidden');
      ring.enter();
    } catch {
      this.options.onError();
    } finally {
      this.visiting = false;
      this.button.removeAttribute('aria-busy');
      this.label.textContent = this.near ? 'Jonny herausfordern' : 'Hofboxen mit Jonny';
    }
  }

  get active(): boolean { return this.ring?.active ?? false; }
  get visible(): boolean { return this.ring?.root.visible ?? false; }

  setHidden(hidden: boolean): void {
    if (hidden) {
      this.ring?.close();
      this.ring?.standby(0, false);
      this.sign.classList.add('hidden');
    }
  }

  update(dt: number): void {
    this.ring?.update(Math.min(0.1, dt));
  }

  approach(dt: number, x: number, z: number, clean: boolean): void {
    const { camera } = this.options;
    const distance = Math.hypot(YARD.x - x, YARD.z - z);
    const near = distance < 20;
    if (near !== this.near && !this.visiting) {
      this.near = near;
      this.button.classList.toggle('near', near);
      this.label.textContent = near ? 'Jonny herausfordern' : 'Hofboxen mit Jonny';
    }
    const inView = !clean && (distance < 70 ||
      Math.hypot(camera.position.x - YARD.x, camera.position.z - YARD.z, camera.position.y - this.options.groundY) < 70);
    if (inView && !this.loading && !this.failed) void this.prepare().catch(() => undefined);
    this.ring?.standby(Math.min(0.1, dt), inView);
    if (distance < 32 && this.ring && this.options.available()) {
      camera.updateMatrixWorld();
      const p = this.projection.set(YARD.x, this.options.groundY + 2.98, YARD.z).project(camera);
      if (Math.abs(p.x) < 0.87 && Math.abs(p.y) < 0.77 && p.z > 0 && p.z < 1) {
        this.sign.style.transform = `translate(-50%, -100%) translate(${(1 + p.x) * innerWidth / 2}px,${(1 - p.y) * innerHeight / 2}px)`;
        this.sign.classList.remove('hidden');
        return;
      }
    }
    this.sign.classList.add('hidden');
  }
}
