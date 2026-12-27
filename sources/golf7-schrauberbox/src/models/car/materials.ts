/** Materials of the car body, derived from the shared palette. Shared objects stay untouched. */
import * as THREE from 'three';
import { tyreCompound } from './tyre';
import type { Materials } from '../../core/materials';

export function createCarMaterials(shared: Materials) {
  const std = (color: number, roughness: number, metalness = 0, side: THREE.Side = THREE.FrontSide) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, side });

  const paint = shared.paintBlue.clone();
  paint.name = 'car.paint';
  paint.color.set(0x255b91);
  paint.metalness = 0.55;
  paint.roughness = 0.305;
  paint.clearcoat = 1;
  paint.clearcoatRoughness = 0.095;
  paint.envMapIntensity = 0.95;
  // inner faces of the fenders are visible from the engine bay and the wheel wells
  paint.side = THREE.DoubleSide;
  paint.shadowSide = THREE.BackSide;

  const innerPaint = std(0x264d78, 0.55, 0.5, THREE.DoubleSide);
  innerPaint.name = 'car.innerPaint';

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x142129,
    metalness: 0.1,
    roughness: 0.02,
    transparent: true,
    opacity: 0.635,
    depthWrite: false,
    envMapIntensity: 1.15,
  });
  glass.name = 'car.glass';
  glass.side = THREE.DoubleSide;
  glass.forceSinglePass = true;
  /** privacy glass behind the B pillar */
  const glassTinted = glass.clone();
  glassTinted.name = 'car.glassTinted';
  glassTinted.color.set(0x05070a);
  glassTinted.opacity = 0.82;

  const lens = new THREE.MeshPhysicalMaterial({
    color: 0x8faabe,
    metalness: 0,
    roughness: 0.02,
    transparent: true,
    opacity: 0.105,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0,
    envMapIntensity: 1.2,
  });
  lens.name = 'car.lens';

  const tailRed = new THREE.MeshPhysicalMaterial({
    color: 0xa80d10,
    metalness: 0.25,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    emissive: 0x4a0000,
    side: THREE.DoubleSide,
  });
  tailRed.name = 'car.tailRed';

  const tailClear = new THREE.MeshPhysicalMaterial({
    color: 0xc9ccd0,
    metalness: 0.6,
    roughness: 0.18,
    clearcoat: 1,
  });

  const reflector = std(0xd9dde2, 0.16, 1, THREE.DoubleSide);
  reflector.envMapIntensity = 1.3;

  /** gloss black trim around the side windows */
  const windowTrim = new THREE.MeshPhysicalMaterial({
    color: 0x040506,
    roughness: 0.34,
    metalness: 0,
    specularIntensity: 0.16,
    side: THREE.DoubleSide,
  });
  /** headlamp interior: satin silver, and its shaded parts */
  const lampSilver = std(0xaab3bd, 0.38, 0.85, THREE.DoubleSide);
  const lampShade = std(0x343c46, 0.32, 0.78, THREE.DoubleSide);

  const m = {
    paint,
    windowTrim,
    lampSilver,
    lightGuide: new THREE.MeshStandardMaterial({
      color: 0xc3ccd5, roughness: 0.27, metalness: 0.18, side: THREE.DoubleSide,
    }),
    lampShade,
    innerPaint,
    glass,
    glassTinted,
    lens,
    tailDark: std(0x560509, 0.18, 0.2),
    tailPrism: std(0xe52121, 0.19, 0.4),
    /** shut lines in the paint */
    seam: std(0x0a1624, 0.8, 0, THREE.DoubleSide),
    /** two-tone alloys: polished face, black flanks */
    wheelFace: std(0xbfc6ce, 0.29, 0.88),
    wheelBlack: std(0x2b2e35, 0.32, 0.67),
    tailRed,
    tailClear,
    reflector,
    amber: new THREE.MeshStandardMaterial({ color: 0xd98a1d, roughness: 0.25, metalness: 0.3 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xe7ecf2, roughness: 0.1, metalness: 0.9 }),
    /** shut lines, openings */
    gap: std(0x05070a, 0.95, 0, THREE.DoubleSide),
    blackGloss: std(0x0c0e11, 0.18, 0.1, THREE.DoubleSide),
    blackTrim: std(0x141619, 0.5, 0.05, THREE.DoubleSide),
    grille: std(0x101215, 0.42, 0.15, THREE.DoubleSide),
    chrome: shared.chrome,
    rubber: shared.rubber,
    tyre: tyreCompound(),
    alloy: std(0xc3c9d0, 0.3, 0.88),
    alloyDark: std(0x4a4f57, 0.45, 0.8),
    disc: std(0x8b9097, 0.42, 0.9),
    discHat: std(0x57514b, 0.6, 0.7),
    caliper: std(0x5c6067, 0.5, 0.75),
    /** underside, wheel wells */
    well: std(0x0f1012, 0.86, 0, THREE.DoubleSide),
    liner: std(0x1b1d20, 0.72, 0, THREE.DoubleSide),
    underfloor: std(0x23262b, 0.75, 0.25, THREE.DoubleSide),
    bayBlack: std(0x17191d, 0.62, 0.2, THREE.DoubleSide),
    interior: std(0x23262c, 0.85, 0),
    seat: std(0x2b2f37, 0.95, 0),
    whitePlate: std(0xe9ebec, 0.35, 0.05),
    tankPlastic: new THREE.MeshPhysicalMaterial({
      color: 0xf0eee0,
      roughness: 0.28,
      metalness: 0,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      clearcoat: 0.6,
    }),
    batteryCase: std(0x1d1f24, 0.45, 0.05),
    batteryTop: std(0x3a3e46, 0.5, 0.05),
    redPlastic: std(0xb3241f, 0.45, 0),
    bluePlastic: std(0x1c57b8, 0.4, 0),
    yellowPlastic: std(0xd9ad1c, 0.45, 0),
    greenPlastic: std(0x2f7d4a, 0.45, 0),
    aluminium: shared.castAluminium,
    machined: shared.machinedAluminium,
    steel: shared.steel,
    darkSteel: shared.darkSteel,
    zinc: shared.zinc,
    brass: shared.brass,
    hose: shared.hose,
    blackPlastic: shared.blackPlastic,
    greyPlastic: shared.greyPlastic,
    whiteish: shared.whitePlastic,
    coolant: shared.coolant,
  };
  // The paint shop edits only materials belonging to this car. Some meshes
  // (notably the lamps) are batched by material, not by their panel names.
  for (const key of [
    'wheelFace', 'wheelBlack', 'tyre', 'caliper', 'seat', 'lightGuide',
    'tailPrism', 'tailClear', 'amber', 'bulb',
  ] as const) m[key].name = `car.${key}`;
  return m;
}

export type CarMaterials = ReturnType<typeof createCarMaterials>;
