/**
 * Development viewer for model authors:
 *   viewer.html?module=timing            (comma separated: timing,car,bottom,workshop)
 *     &focus=<partId>                    camera exactly as the game will frame that part
 *     &cam=x,y,z,tx,ty,tz                free camera (world coordinates)
 *     &lift=1.25                         lift height in metres
 *     &removed=idA,idB  &mounted=idC     force part states
 *     &new=idA                           show the "new" condition
 *     &pose=idA:0.5                      half-way removal pose
 *     &fx=crankAngle:90,sealantBead:1    effects
 *     &stage=1                           use the real renderer from src/render/stage.ts
 * window.__viewer.ids() lists the part ids that were built.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PARTS } from './core/manifest';
import { createMaterials } from './core/materials';
import type { BuildModule, EffectId, ModelModule, PartHandle, Stage } from './core/types';

const params = new URLSearchParams(location.search);
const loaders = import.meta.glob('./models/*/index.ts');
const stageLoader = import.meta.glob('./render/stage.ts');

const list = (key: string): string[] => (params.get(key) ?? '').split(',').filter(Boolean);

async function main(): Promise<void> {
  let stage: Pick<Stage, 'renderer' | 'scene' | 'camera' | 'render'>;
  if (params.get('stage')) {
    const mod = (await stageLoader['./render/stage.ts']()) as { createStage: (el: HTMLElement) => Stage };
    const real = mod.createStage(document.body);
    real.resize(innerWidth, innerHeight);
    stage = real;
  } else {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    document.body.append(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x232a38);
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-3, 5, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 50);
    stage = { renderer, scene, camera, render: () => renderer.render(scene, camera) };
  }

  const materials = createMaterials();
  const lift = Number(params.get('lift') ?? 0);
  const carGroup = new THREE.Group();
  carGroup.position.y = lift;
  stage.scene.add(carGroup);
  const grid = new THREE.GridHelper(6, 60, 0x44506a, 0x313a4d);
  if (!params.get('stage')) stage.scene.add(grid);

  const modules: ModelModule[] = [];
  const handles = new Map<string, PartHandle>();
  for (const name of list('module')) {
    const loader = loaders[`./models/${name}/index.ts`];
    if (!loader) throw new Error(`no module ${name}`);
    const { build } = (await loader()) as { build: BuildModule };
    const module = await build({ materials });
    modules.push(module);
    if (module.car) carGroup.add(module.car);
    if (module.world) stage.scene.add(module.world);
    for (const h of module.parts) handles.set(h.id, h);
  }

  const setPose = (id: string, t: number): void => {
    const h = handles.get(id);
    if (!h) return console.warn('unknown part', id);
    if (h.pose) h.pose(t);
    else if (h.removeOffset) h.object.position.addScaledVector(h.removeOffset, t);
    h.object.visible = !(t >= 1 && (h.hideWhenRemoved ?? true));
  };
  // like the game: tools, pans etc. are not there until installed (a focused part is shown mounted)
  for (const def of PARTS) {
    if (def.initial === 'removed' && handles.has(def.id) && def.id !== params.get('focus')) setPose(def.id, 1);
  }
  for (const id of list('removed')) setPose(id, 1);
  for (const id of list('mounted')) {
    const h = handles.get(id);
    if (h) {
      h.pose?.(0);
      h.object.visible = true;
    }
  }
  for (const pair of list('pose')) {
    const [id, t] = pair.split(':');
    setPose(id, Number(t));
  }
  for (const id of list('new')) handles.get(id)?.setCondition?.('new');
  for (const module of modules) module.effects?.liftHeight?.(lift);
  for (const pair of list('fx')) {
    const [id, value] = pair.split(':');
    for (const module of modules) module.effects?.[id as EffectId]?.(Number(value));
  }

  const controls = new OrbitControls(stage.camera, stage.renderer.domElement);
  const target = new THREE.Vector3(-0.3, 0.55 + lift, 1.35);
  stage.camera.position.set(-2.1, 1.2 + lift, 2.3);
  const focus = params.get('focus');
  const h = focus ? handles.get(focus) : undefined;
  if (h) {
    stage.scene.updateMatrixWorld(true);
    h.object.localToWorld(target.copy(h.anchor));
    stage.camera.position.copy(target).addScaledVector(h.view.dir.clone().normalize(), h.view.distance);
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.006),
      new THREE.MeshBasicMaterial({ color: 0x00ffff, depthTest: false }),
    );
    dot.position.copy(target);
    dot.renderOrder = 999;
    stage.scene.add(dot);
  }
  const cam = list('cam').map(Number);
  if (cam.length === 6) {
    stage.camera.position.set(cam[0], cam[1], cam[2]);
    target.set(cam[3], cam[4], cam[5]);
  }
  controls.target.copy(target);
  controls.update();

  Object.assign(window, { __viewer: { ids: () => [...handles.keys()], handles, modules, stage } });

  const clock = new THREE.Clock();
  let frames = 0;
  stage.renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    for (const module of modules) module.update?.(dt, clock.elapsedTime);
    controls.update();
    stage.render(dt);
    if (++frames === 3) window.__ready = true;
  });
}

main().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<pre style="color:#f88;padding:16px">${String(error?.stack ?? error)}</pre>`;
  window.__ready = true;
});
