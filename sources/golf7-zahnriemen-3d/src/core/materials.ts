import * as THREE from 'three';

/**
 * Shared PBR palette so all modules look like one world. Treat the returned objects as shared:
 * clone() before changing anything on them.
 */
function std(color: number, roughness: number, metalness: number, roughnessMap: THREE.Texture | null = null) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, roughnessMap });
}

/** Vary the width of reflections rather than painting noise into the base colour.
 * Two shared, mipmapped 64 px tiles: a cast/moulded grain and finer machining marks.
 */
function finish(turned: boolean): THREE.DataTexture {
  const size = 64;
  const pixels = new Uint8Array(size * size * 2);
  let seed = 288;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < size; y++) {
    const line = random();
    for (let x = 0; x < size; x++) {
      const grain = turned ? 0.75 * line + 0.25 * random() : random();
      // Three.js reads roughness from the green channel.
      pixels[2 * (y * size + x) + 1] = Math.round(182 + 73 * grain);
    }
  }
  const t = new THREE.DataTexture(pixels, size, size, THREE.RGFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(turned ? 3 : 6, 6);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createMaterials() {
  const grain = finish(false);
  const turned = finish(true);
  return {
    castAluminium: std(0xaeb3ba, 0.62, 0.85, grain),
    machinedAluminium: std(0xcbd1d7, 0.3, 0.96, turned),
    castIron: std(0x55595f, 0.72, 0.75, grain),
    steel: std(0xa5abb2, 0.38, 0.95, turned),
    darkSteel: std(0x44484f, 0.48, 0.9, grain),
    zinc: std(0xb9c0c4, 0.43, 0.9, grain),
    chrome: std(0xf1f3f5, 0.12, 1),
    blackPlastic: std(0x202327, 0.59, 0, grain),
    greyPlastic: std(0x53575e, 0.67, 0, grain),
    whitePlastic: std(0xdfe0da, 0.45, 0),
    rubber: std(0x16181a, 0.95, 0, grain),
    wornBelt: std(0x2a2723, 0.8, 0),
    newBelt: std(0x14161a, 0.55, 0),
    toolRed: std(0xb62b22, 0.42, 0.12, grain),
    toolBlue: std(0x1e57b8, 0.42, 0.12, grain),
    brass: std(0xc9a44c, 0.3, 0.9),
    copper: std(0xb8734a, 0.35, 0.9),
    gasket: std(0x23262b, 0.7, 0.1),
    sealant: std(0x9c2f2a, 0.45, 0),
    grime: std(0x2b241a, 0.75, 0.2),
    hose: std(0x1c1f22, 0.76, 0, grain),
    concrete: std(0x6d7076, 0.85, 0),
    paintBlue: new THREE.MeshPhysicalMaterial({
      color: 0x2b5c8f,
      metalness: 0.65,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x8fa6b5,
      metalness: 0,
      roughness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    oil: new THREE.MeshPhysicalMaterial({
      color: 0x8a5a10,
      metalness: 0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.85,
      clearcoat: 1,
    }),
    coolant: new THREE.MeshPhysicalMaterial({
      color: 0xd0337f,
      metalness: 0,
      roughness: 0.1,
      transparent: true,
      opacity: 0.8,
    }),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
