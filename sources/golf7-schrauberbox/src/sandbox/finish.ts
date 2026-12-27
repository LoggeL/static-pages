import * as THREE from 'three';
import { DEFAULT_FINISH, normalizeFinish, type Finish } from './finishOptions';

const STRIPE_PANELS = /^(hoodTop|hoodLip|frontBumper|tailgate|rearBumper|roof|spoiler)\./;
const ROOF_PANELS = /^(roof|spoiler)\./;

/** A single scanline of livery, sampled across the width of the car. Mapping
 * it onto the original panels keeps the stripes attached to the bonnet and
 * the hatch as they move, with no floating decals, seams or depth fighting. */
class Vinyl {
  readonly material: THREE.MeshPhysicalMaterial;
  private readonly backing = new THREE.Color(DEFAULT_FINISH.paint);
  private readonly pixels = new Uint8Array(1024 * 4);
  private readonly map = new THREE.DataTexture(this.pixels, 1024, 1);

  constructor(paint: THREE.MeshPhysicalMaterial) {
    this.material = paint.clone();
    // Double-sided panels can be seen from below when opened. Vinyl only
    // covers their outer surface, the underside keeps its painted finish.
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.panelPaint = { value: this.backing };
      shader.fragmentShader = 'uniform vec3 panelPaint;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = panelPaint;',
      );
    };
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.generateMipmaps = true;
    this.map.magFilter = THREE.LinearFilter;
    this.map.minFilter = THREE.LinearMipmapLinearFilter;
  }

  attach(panel: THREE.Mesh, toCar: THREE.Matrix4): void {
    const positions = panel.geometry.getAttribute('position');
    const uv = new THREE.BufferAttribute(new Float32Array(2 * positions.count), 2);
    const point = new THREE.Vector3();
    const local = new THREE.Matrix4().multiplyMatrices(toCar, panel.matrixWorld);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(local);
      uv.setXY(i, 0.5 + point.x / 2, 0.5);
    }
    panel.geometry.setAttribute('uv', uv);
    panel.material = this.material;
  }

  set(paint: string, stripes: string): void {
    this.backing.set(paint);
    const withStripes = stripes !== 'none';
    const mat = this.material;
    mat.color.set(withStripes ? '#ffffff' : paint);
    if (withStripes !== !!mat.map) {
      mat.map = withStripes ? this.map : null;
      mat.needsUpdate = true;
    }
    if (!withStripes) return;
    const base = parseInt(paint.slice(1), 16);
    const vinyl = stripes === 'white' ? 0xf6f5f1 : 0x121419;
    for (let x = 0; x < 1024; ++x) {
      const offset = Math.abs((x + 0.5) / 512 - 1);
      const ink = (offset > 0.018 && offset < 0.156) || (offset > 0.169 && offset < 0.179);
      const rgb = ink ? vinyl : base;
      const i = x * 4;
      this.pixels[i] = rgb >> 16;
      this.pixels[i + 1] = (rgb >> 8) & 255;
      this.pixels[i + 2] = rgb & 255;
      this.pixels[i + 3] = 255;
    }
    this.map.needsUpdate = true;
  }
}

/** The existing front and rear displays share a single texture. Keep the
 * unchanged stock texture to restore its original pixels on reset. */
class Plate {
  private readonly original: THREE.Texture;
  private readonly graphic: THREE.CanvasTexture;
  private readonly pen: CanvasRenderingContext2D;

  constructor(private readonly material: THREE.MeshStandardMaterial) {
    this.original = material.map!;
    const image = this.original.image as HTMLCanvasElement;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0);
    this.pen = pen;
    this.graphic = new THREE.CanvasTexture(canvas);
    this.graphic.colorSpace = this.original.colorSpace;
    this.graphic.anisotropy = this.original.anisotropy;
  }

  set(caption: string): void {
    if (caption === DEFAULT_FINISH.plate) {
      this.material.map = this.original;
      return;
    }
    const pen = this.pen;
    const { width, height } = pen.canvas;
    pen.fillStyle = '#1b1e23';
    pen.fillRect(18, 18, width - 36, height - 36);
    pen.fillStyle = '#dfe3e8';
    pen.font = '700 128px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(caption, width / 2, height / 2 + 6, width - 94);
    this.graphic.needsUpdate = true;
    this.material.map = this.graphic;
  }
}

function coat(mat: THREE.MeshPhysicalMaterial, surface: string): void {
  const matte = surface === 'matte';
  mat.metalness = surface === 'gloss' ? 0.14 : matte ? 0.3 : 0.55;
  mat.roughness = matte ? 0.68 : 0.305;
  mat.clearcoat = matte ? 0.14 : 1;
  mat.clearcoatRoughness = matte ? 0.55 : surface === 'gloss' ? 0.055 : 0.095;
}

/** Keep original material references. During x-ray the renderer temporarily
 * swaps the mesh material and reinstates this exact object afterwards. */
export class Finishes {
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private plate?: Plate;
  private body?: Vinyl;
  private roof?: Vinyl;
  private readonly beams: { light: THREE.SpotLight; lamp: THREE.Object3D; mounted: THREE.Vector3 }[] = [];
  private finish: Finish = DEFAULT_FINISH;
  private phase = 0;
  private flashing = false;

  constructor(carRoot: THREE.Group) {
    carRoot.updateWorldMatrix(true, true);
    const toCar = carRoot.matrixWorld.clone().invert();
    carRoot.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mat = node.material;
      if (!(mat instanceof THREE.MeshStandardMaterial) || !mat.name.startsWith('car.')) return;
      this.materials.set(mat.name.slice(4), mat);
      if (mat.name === 'car.paint' && mat instanceof THREE.MeshPhysicalMaterial && STRIPE_PANELS.test(node.name)) {
        const area = ROOF_PANELS.test(node.name) ? 'roof' : 'body';
        (this[area] ??= new Vinyl(mat)).attach(node, toCar);
      }
    });
    carRoot.getObjectByName('car.frontPlate')?.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && node.material.map) {
        this.plate = new Plate(node.material);
      }
    });
    // The pair of low beams illuminates the actual workshop, following the lift.
    // Keep the number of scene lights fixed to avoid recompiling every shader at the switch.
    for (const side of [-1, 1]) {
      const lamp = carRoot.getObjectByName(side > 0 ? 'car.headlightL' : 'car.headlightR');
      if (!lamp) continue;
      const light = new THREE.SpotLight(0xfff5e2, 0, 7.5, 0.42, 0.86);
      light.name = 'car.lowBeam';
      light.position.set(side * 0.65, 0.75, 2.17);
      light.target.position.set(side * 0.83, 0.35, 4.9);
      carRoot.add(light, light.target);
      this.beams.push({ light, lamp, mounted: lamp.position.clone() });
    }
  }

  apply(raw: Finish): void {
    const f = normalizeFinish(raw);
    const before = this.finish;
    if (Object.keys(DEFAULT_FINISH).every(key => f[key] === before[key])) return;
    this.finish = f;
    if (f.plate !== before.plate) this.plate?.set(f.plate);
    const mat = this.materials;
    const paint = mat.get('paint');
    if (paint instanceof THREE.MeshPhysicalMaterial) {
      paint.color.set(f.paint);
      coat(paint, f.surface);
    }
    if (f.paint !== before.paint || f.stripes !== before.stripes || f.roof !== before.roof) {
      this.body?.set(f.paint, f.stripes);
      this.roof?.set(f.roof === 'black' ? '#181b21' : f.paint, f.stripes);
    }
    if (this.body) coat(this.body.material, f.surface);
    if (this.roof) coat(this.roof.material, f.surface);
    const inner = mat.get('innerPaint');
    if (inner) {
      if (f.paint === DEFAULT_FINISH.paint) inner.color.set(0x264d78);
      else inner.color.set(f.paint).multiplyScalar(0.65);
    }
    mat.get('wheelFace')?.color.set(f.rim);
    const flank = mat.get('wheelBlack');
    if (flank) {
      if (f.rim === DEFAULT_FINISH.rim) flank.color.set(0x2b2e35);
      else flank.color.set(f.rim).multiplyScalar(0.18);
    }
    const caliper = mat.get('caliper');
    if (caliper) {
      const stock = f.caliper === DEFAULT_FINISH.caliper;
      caliper.color.set(f.caliper);
      caliper.roughness = stock ? 0.5 : 0.29;
      caliper.metalness = stock ? 0.75 : 0.24;
    }
    mat.get('seat')?.color.set(f.seat);
    const glass = mat.get('glass');
    const rear = mat.get('glassTinted');
    if (glass) glass.opacity = f.tint === 'clear' ? 0.24 : 0.635;
    if (rear) rear.opacity = f.tint === 'clear' ? 0.32 : 0.82;
    const low = f.lights === 'low';
    this.emit('lightGuide', f.lights !== 'off' ? 0xd5edff : 0, low ? 1.6 : 3.3);
    this.emit('projector', low ? 0xfff5e2 : 0, 7);
    this.emit('tailPrism', low ? 0xff1406 : 0, 2.3);
    this.emit('lens', low ? 0x5e7181 : 0, 1.3);
    if (f.hazard !== before.hazard) this.phase = 0;
    this.update(0);
  }

  private emit(key: string, hex: number, strength: number): void {
    const lamp = this.materials.get(key);
    if (!lamp) return;
    lamp.emissive.set(hex);
    lamp.emissiveIntensity = hex ? strength : 1;
  }

  update(dt: number): void {
    for (const { light, lamp, mounted } of this.beams) {
      const connected = lamp.visible && lamp.position.distanceToSquared(mounted) < 0.0004;
      light.intensity = this.finish.lights === 'low' && connected ? 26 : 0;
    }
    this.phase = (this.phase + dt) % 0.8;
    const on = this.finish.hazard === 'on' && this.phase < 0.4;
    if (on === this.flashing) return;
    this.flashing = on;
    this.emit('amber', on ? 0xff8700 : 0, 5);
    this.emit('tailClear', on ? 0xff7900 : 0, 3.4);
  }
}
