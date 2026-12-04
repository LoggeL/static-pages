import * as THREE from 'three';

/**
 * Shared PBR palette so all modules look like one world. Treat the returned objects as shared:
 * clone() before changing anything on them.
 */
function std(color: number, roughness: number, metalness: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function createMaterials() {
  return {
    castAluminium: std(0xaeb3ba, 0.52, 0.85),
    machinedAluminium: std(0xd3d7dc, 0.28, 0.95),
    castIron: std(0x55595f, 0.62, 0.75),
    steel: std(0x9aa0a8, 0.34, 0.95),
    darkSteel: std(0x3c4047, 0.4, 0.9),
    zinc: std(0xb9c0c4, 0.38, 0.9),
    chrome: std(0xf1f3f5, 0.08, 1),
    blackPlastic: std(0x1a1c1f, 0.55, 0.05),
    greyPlastic: std(0x53575e, 0.6, 0.05),
    whitePlastic: std(0xdfe0da, 0.45, 0),
    rubber: std(0x121315, 0.88, 0),
    wornBelt: std(0x2a2723, 0.8, 0),
    newBelt: std(0x14161a, 0.55, 0.02),
    toolRed: std(0xc02a24, 0.35, 0.55),
    toolBlue: std(0x1f5fbf, 0.35, 0.55),
    brass: std(0xc9a44c, 0.3, 0.9),
    copper: std(0xb8734a, 0.35, 0.9),
    gasket: std(0x23262b, 0.7, 0.1),
    sealant: std(0x9c2f2a, 0.45, 0),
    grime: std(0x2b241a, 0.75, 0.2),
    hose: std(0x16171a, 0.72, 0),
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
